<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Bell, Check, ChevronDown, ChevronLeft,
  CircleAlert, CircleHelp, Clock3, Command, Database, Download, FileCheck2, FileSearch, Filter,
  FolderKanban, Fingerprint, GitBranch, LoaderCircle, MoreHorizontal, Network, Plus, Search, Settings2, Shield,
  ShieldAlert, SlidersHorizontal, Sparkles, Upload, UsersRound, X,
} from '@lucide/vue'
import GraphCanvas from './components/GraphCanvas.vue'
import DetailPanel, { type EntityDetail, type PanelCaseChip, type RelationDetail } from './components/DetailPanel.vue'
import { entityIcons, entityTypeLabels } from './icons'
import {
  baselineScores, createDemoCases, demoMetrics, demoValidationCounts, entities, formatDateTime,
  initialWeights, relations,
  type AlertCase, type CaseStatus, type Entity, type Evidence, type RiskLevel,
} from './data'

type ViewName = 'global' | 'cases' | 'case' | 'alerts' | 'validation' | 'settings'
type WeightKey = keyof typeof initialWeights

interface AuditEntry {
  id: string
  text: string
  time: string
  type: 'decision' | 'system' | 'config'
}

const navItems: { id: Exclude<ViewName, 'case'>; label: string; icon: typeof FolderKanban }[] = [
  { id: 'global', label: 'Red global', icon: Network },
  { id: 'cases', label: 'Casos', icon: FolderKanban },
  { id: 'alerts', label: 'Alertas', icon: ShieldAlert },
  { id: 'validation', label: 'Validación', icon: Activity },
  { id: 'settings', label: 'Configuración', icon: SlidersHorizontal },
]

const weightLabels: Record<WeightKey, string> = {
  conectividad: 'Conectividad',
  estructura: 'Estructura de red',
  comportamiento: 'Comportamiento',
  evidencia: 'Consistencia de evidencia',
  reglas: 'Reglas de riesgo',
}

const entitiesById = Object.fromEntries(entities.map((entity) => [entity.id, entity])) as Record<string, Entity>
const relationsById = Object.fromEntries(relations.map((relation) => [relation.id, relation]))

const cases = ref<AlertCase[]>(createDemoCases())
const currentView = ref<ViewName>('global')
const selectedCaseId = ref('R-2841')
const activeAlertId = ref('')
const panelEntityId = ref('')
const panelRelationId = ref('')
const globalCaseFilter = ref('all')
const entityQuery = ref('')
const searchTerm = ref('')
const riskFilter = ref<'Todas' | RiskLevel>('Todas')
const statusFilter = ref<'Todos' | CaseStatus>('Todos')
const toastMessage = ref('')
const toastTimer = ref<number>()
const isSearchFocused = ref(false)
const showNotifications = ref(false)
const aiSummary = ref('')
const aiState = ref<'idle' | 'loading' | 'ready' | 'fallback'>('idle')
const aiModel = ref('')
const weights = ref({ ...initialWeights })
const savedWeights = ref({ ...initialWeights })
const riskThreshold = ref(80)
const savedThreshold = ref(80)
const ruleEnabled = ref(true)
const savedRuleEnabled = ref(true)
const configVersion = ref(1)
const configJustification = ref('')
const supervisorApproval = ref(false)
const importInput = ref<HTMLInputElement>()
const showImport = ref(false)
const importMessage = ref('')
const auditLog = ref<AuditEntry[]>([
  { id: 'a1', text: 'Se generaron 8 alertas sobre la red global sintética', time: 'Hoy, 10:05', type: 'system' },
  { id: 'a2', text: 'R-2836 marcada como relevante tras revisión', time: 'Hoy, 09:18', type: 'decision' },
  { id: 'a3', text: 'Reglas de riesgo v1.3 ejecutadas', time: 'Hoy, 08:55', type: 'config' },
])

const selectedCase = computed(() => cases.value.find((item) => item.id === selectedCaseId.value) ?? cases.value[0])
const openCases = computed(() => cases.value.filter((item) => !['Descartada', 'Relevante'].includes(item.status)))
const awaitingReviewCases = computed(() => cases.value.filter((item) => ['Pendiente', 'En revisión'].includes(item.status)))
const highPriorityCases = computed(() => cases.value.filter((item) => item.risk === 'Alta'))
const hasHighAlert = computed(() => cases.value.some((item) => item.risk === 'Alta' && item.status === 'Pendiente'))

const caseEntities = computed<Entity[]>(() => {
  const item = selectedCase.value
  return item.entityIds.map((id) => entitiesById[id]).filter((entity): entity is Entity => Boolean(entity))
})
const caseRelations = computed(() => {
  const item = selectedCase.value
  return relations.filter((relation) => item.relationIds.includes(relation.id))
})

const highlightEntityIds = computed(() => {
  if (globalCaseFilter.value === 'all') return null
  const item = cases.value.find((entry) => entry.id === globalCaseFilter.value)
  return item?.entityIds ?? null
})
const highlightRelationIds = computed(() => {
  if (globalCaseFilter.value === 'all') return null
  const item = cases.value.find((entry) => entry.id === globalCaseFilter.value)
  return item?.relationIds ?? null
})
const filterCase = computed(() => (globalCaseFilter.value === 'all' ? null : cases.value.find((entry) => entry.id === globalCaseFilter.value) ?? null))

const filteredCases = computed(() => {
  const needle = searchTerm.value.trim().toLocaleLowerCase('es')
  return cases.value.filter((item) => {
    const person = entitiesById[item.personId]
    const haystack = `${item.id} ${person?.label ?? ''} ${person?.attributes.find((attribute) => attribute.label === 'Distrito')?.value ?? ''} ${item.pattern}`.toLocaleLowerCase('es')
    const matchesText = !needle || haystack.includes(needle)
    const matchesRisk = riskFilter.value === 'Todas' || item.risk === riskFilter.value
    const matchesStatus = statusFilter.value === 'Todos' || item.status === statusFilter.value
    return matchesText && matchesRisk && matchesStatus
  })
})

const allAlerts = computed(() => cases.value
  .flatMap((item) => item.alerts.map((alert) => ({ ...alert, caseId: item.id, casePattern: item.pattern, caseStatus: item.status })))
  .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt)))

const entitySearchResults = computed(() => {
  const needle = entityQuery.value.trim().toLocaleLowerCase('es')
  if (!needle) return []
  return entities
    .filter((entity) => entity.label.toLocaleLowerCase('es').includes(needle))
    .slice(0, 7)
})

function caseChip(item: AlertCase): PanelCaseChip {
  return { id: item.id, pattern: item.pattern, status: item.status, risk: item.risk }
}

const detail = computed<{ mode: 'entity'; data: EntityDetail } | { mode: 'relation'; data: RelationDetail } | null>(() => {
  if (panelRelationId.value) {
    const relation = relationsById[panelRelationId.value]
    if (!relation) return null
    const from = entitiesById[relation.from]
    const to = entitiesById[relation.to]
    if (!from || !to) return null
    const containingCases = cases.value.filter((item) => item.relationIds.includes(relation.id))
    const evidenceChips = cases.value.flatMap((item) => item.evidence
      .filter((entry) => entry.relationIds.includes(relation.id))
      .map((entry) => ({ id: entry.id, title: entry.title, caseId: item.id })))
    const seenEvidence = new Set<string>()
    const deduplicatedEvidence = evidenceChips.filter((chip) => {
      if (seenEvidence.has(chip.id)) return false
      seenEvidence.add(chip.id)
      return true
    })
    return {
      mode: 'relation',
      data: {
        relation,
        from,
        to,
        cases: containingCases.map(caseChip),
        evidence: deduplicatedEvidence,
      },
    }
  }
  if (panelEntityId.value) {
    const entity = entitiesById[panelEntityId.value]
    if (!entity) return null
    const rows = relations
      .filter((relation) => relation.from === entity.id || relation.to === entity.id)
      .map((relation) => {
        const outgoing = relation.from === entity.id
        const otherId = outgoing ? relation.to : relation.from
        const other = entitiesById[otherId]
        return {
          relation,
          otherId,
          otherLabel: other?.label ?? otherId,
          otherType: other?.type ?? 'persona',
          outgoing,
        }
      })
    const linkedCases = cases.value.filter((item) => item.entityIds.includes(entity.id))
    return { mode: 'entity', data: { entity, relations: rows, cases: linkedCases.map(caseChip) } }
  }
  return null
})

const totalWeight = computed(() => Object.values(weights.value).reduce((sum, item) => sum + item, 0))
const configurationChanged = computed(() =>
  JSON.stringify(weights.value) !== JSON.stringify(savedWeights.value)
  || riskThreshold.value !== savedThreshold.value
  || ruleEnabled.value !== savedRuleEnabled.value,
)
const thresholdValid = computed(() => riskThreshold.value >= 40 && riskThreshold.value <= 95)
const configurationPreview = computed(() => cases.value.map((item) => {
  const score = calculateScore(item, weights.value, ruleEnabled.value)
  return { id: item.id, score, risk: (score >= riskThreshold.value ? 'Alta' : score >= 45 ? 'Media' : 'Baja') as RiskLevel }
}))
const previewHighCount = computed(() => configurationPreview.value.filter((item) => item.risk === 'Alta').length)
const changedScoreCount = computed(() => configurationPreview.value.filter((preview) => preview.score !== cases.value.find((item) => item.id === preview.id)?.score).length)

function caseDistrict(item: AlertCase) {
  return entitiesById[item.personId]?.attributes.find((attribute) => attribute.label === 'Distrito')?.value ?? '—'
}

function casePersonLabel(item: AlertCase) {
  return entitiesById[item.personId]?.label ?? item.personId
}

function caseDetectedAt(item: AlertCase) {
  return item.alerts.map((alert) => alert.detectedAt).sort((a, b) => b.localeCompare(a))[0] ?? ''
}

function relationChip(relationId: string) {
  const relation = relationsById[relationId]
  if (!relation) return relationId
  const from = entitiesById[relation.from]?.label ?? relation.from
  const to = entitiesById[relation.to]?.label ?? relation.to
  return relation.direction === 'bidireccional' ? `${from} ↔ ${to}` : `${from} → ${to}`
}

function severityIcon(severity: RiskLevel) {
  return severity === 'Alta' ? ShieldAlert : severity === 'Media' ? AlertTriangle : CircleAlert
}

function evidenceIcon(kind: Evidence['kind']) {
  return kind === 'network' ? Network : kind === 'behavior' ? Activity : kind === 'rule' ? ShieldAlert : UsersRound
}

function showToast(message: string) {
  toastMessage.value = message
  window.clearTimeout(toastTimer.value)
  toastTimer.value = window.setTimeout(() => (toastMessage.value = ''), 3200)
}

function closePanel() {
  panelEntityId.value = ''
  panelRelationId.value = ''
}

function navigate(view: ViewName) {
  currentView.value = view
  showNotifications.value = false
  isSearchFocused.value = false
  closePanel()
  activeAlertId.value = ''
  if (view !== 'case') aiState.value = 'idle'
}

function openEntity(id: string) {
  panelRelationId.value = ''
  panelEntityId.value = id
}

function openRelation(id: string) {
  panelEntityId.value = ''
  panelRelationId.value = id
}

function onCanvasEntity(id: string) {
  if (panelEntityId.value === id && !panelRelationId.value) closePanel()
  else openEntity(id)
}

function onCanvasRelation(id: string) {
  if (panelRelationId.value === id && !panelEntityId.value) closePanel()
  else openRelation(id)
}

function openCaseDetail(item: AlertCase, alertId = '') {
  selectedCaseId.value = item.id
  activeAlertId.value = alertId
  currentView.value = 'case'
  aiSummary.value = ''
  aiState.value = 'idle'
  isSearchFocused.value = false
  showNotifications.value = false
  closePanel()
}

function openCaseById(id: string, alertId = '') {
  const item = cases.value.find((entry) => entry.id === id)
  if (item) openCaseDetail(item, alertId)
}

function viewCaseInGlobal(item: AlertCase) {
  globalCaseFilter.value = item.id
  currentView.value = 'global'
  closePanel()
  activeAlertId.value = ''
}

function startNextReview() {
  const next = [...openCases.value].filter((item) => item.status === 'Pendiente').sort((a, b) => b.score - a.score)[0]
  if (!next) {
    showToast('No hay casos pendientes de revisión')
    return
  }
  openCaseDetail(next, next.alerts[0]?.id ?? '')
}

function addAudit(text: string, type: AuditEntry['type'] = 'decision') {
  auditLog.value.unshift({
    id: crypto.randomUUID(),
    text,
    time: new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
    type,
  })
}

function decide(status: CaseStatus, label: string) {
  const item = selectedCase.value
  if (!item) return
  item.status = status
  addAudit(`${item.id}: ${label}`)
  showToast(`${item.id} · ${label}`)
}

function useDemoSummary() {
  const item = selectedCase.value
  if (!item) return
  const facts = item.evidence.map((entry) => `${entry.title} [${entry.id}]`).join('; ')
  aiSummary.value = `El caso ${item.id} presenta ${item.relationIds.length} relaciones relevantes y una prioridad de revisión de ${item.score}/100. La evidencia disponible registra ${facts}. Estos hallazgos son señales para revisión y no confirman fraude. Se recomienda validar el contexto de los vínculos antes de determinar los siguientes pasos.`
  aiState.value = 'fallback'
}

async function analyzeCase() {
  const item = selectedCase.value
  if (!item || aiState.value === 'loading') return
  aiState.value = 'loading'
  aiSummary.value = ''
  const evidence = item.evidence
    .map((entry) => `${entry.id} | ${entry.title} | ${entry.detail} | fuente: ${entry.source} | confianza: ${entry.confidence}%`)
    .join('\n')
  try {
    const response = await fetch('/api/investigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: item.id, evidence }),
    })
    if (!response.ok) throw new Error('Servicio no disponible')
    const result = await response.json() as { summary?: string; model?: string }
    if (!result.summary?.trim()) throw new Error('Respuesta vacía')
    const availableEvidence = new Set(item.evidence.map((entry) => entry.id))
    const citations = [...result.summary.matchAll(/\[(EV-\d+)\]/g)].map((match) => match[1])
    if (!citations.length || citations.some((citation) => !availableEvidence.has(citation))) {
      throw new Error('La respuesta no contiene referencias verificables')
    }
    aiSummary.value = result.summary.trim()
    aiModel.value = result.model ?? 'OpenRouter'
    aiState.value = 'ready'
    addAudit(`${item.id}: análisis asistido generado`, 'system')
  } catch {
    useDemoSummary()
    showToast('La respuesta no pudo verificarse; se usó un resumen local con evidencia')
  }
}

function riskClass(risk: RiskLevel) {
  return `risk-${risk.toLocaleLowerCase('es')}`
}

function statusClass(status: CaseStatus) {
  if (status === 'Pendiente') return 'status-pending'
  if (status === 'En revisión') return 'status-review'
  if (status === 'Escalada') return 'status-escalated'
  if (status === 'Descartada') return 'status-dismissed'
  return 'status-relevant'
}

function calculateScore(item: AlertCase, nextWeights: typeof initialWeights, nextRuleEnabled: boolean) {
  const baseline = baselineScores[item.id]?.score ?? item.score
  const baselineRisk = baselineScores[item.id]?.risk ?? item.risk
  const connections = item.relationIds.length
  const averageEvidence = item.evidence.reduce((sum, entry) => sum + entry.confidence, 0) / Math.max(1, item.evidence.length)
  const dimensions: Record<WeightKey, number> = {
    conectividad: Math.min(100, connections * 8 + 12),
    estructura: Math.min(100, connections * 6 + (baselineRisk === 'Alta' ? 24 : 0)),
    comportamiento: item.evidence.some((entry) => entry.kind === 'behavior') ? 75 : baselineRisk === 'Baja' ? 25 : 56,
    evidencia: averageEvidence,
    reglas: item.evidence.some((entry) => entry.kind === 'rule') ? 91 : baselineRisk === 'Baja' ? 29 : 62,
  }
  const delta = (Object.keys(dimensions) as WeightKey[]).reduce(
    (sum, key) => sum + ((nextWeights[key] - initialWeights[key]) * (dimensions[key] - baseline)) / 100,
    0,
  )
  const ruleAdjustment = !nextRuleEnabled && item.evidence.some((entry) => entry.kind === 'rule') ? 8 : 0
  return Math.max(0, Math.min(100, Math.round(baseline + delta - ruleAdjustment)))
}

function saveConfiguration() {
  if (totalWeight.value !== 100) {
    showToast('Las ponderaciones deben sumar 100 %')
    return
  }
  if (!thresholdValid.value || configJustification.value.trim().length < 8 || !supervisorApproval.value) return
  savedWeights.value = { ...weights.value }
  savedThreshold.value = riskThreshold.value
  savedRuleEnabled.value = ruleEnabled.value
  cases.value.forEach((item) => {
    item.score = calculateScore(item, savedWeights.value, savedRuleEnabled.value)
    item.risk = item.score >= savedThreshold.value ? 'Alta' : item.score >= 45 ? 'Media' : 'Baja'
  })
  configVersion.value += 1
  localStorage.setItem('trama-config', JSON.stringify({
    weights: savedWeights.value,
    threshold: savedThreshold.value,
    ruleEnabled: savedRuleEnabled.value,
    version: configVersion.value,
  }))
  addAudit(`Configuración v${configVersion.value} guardada: ${configJustification.value.trim()}`, 'config')
  configJustification.value = ''
  supervisorApproval.value = false
  showToast(`Configuración v${configVersion.value} guardada`)
}

function resetConfiguration() {
  weights.value = { ...savedWeights.value }
  riskThreshold.value = savedThreshold.value
  ruleEnabled.value = savedRuleEnabled.value
  configJustification.value = ''
  supervisorApproval.value = false
  showToast('Se descartaron los cambios sin guardar')
}

function downloadReport() {
  const item = selectedCase.value
  const report = [
    `Caso ${item.id} — Plataforma demostrativa Trama`,
    `Solicitante sintético: ${casePersonLabel(item)} · ${caseDistrict(item)}`,
    `Prioridad de investigación: ${item.score}/100 (${item.risk}) · Estado: ${item.status}`,
    `Detectada: ${formatDateTime(caseDetectedAt(item))}`,
    '',
    'Alertas que motivaron el caso:',
    ...item.alerts.map((alert) => `- ${alert.id} (${alert.severity}): ${alert.title}. ${alert.trigger} Relaciones: ${alert.relationIds.map(relationChip).join(' | ')}.`),
    '',
    'Evidencia registrada:',
    ...item.evidence.map((entry) => `- ${entry.id}: ${entry.title}. ${entry.detail} Fuente: ${entry.source}. Confianza: ${entry.confidence}%. Relaciones: ${entry.relationIds.map(relationChip).join(' | ')}.`),
    '',
    'Nota: Una alerta orienta la revisión y no constituye una conclusión de fraude.',
  ].join('\n')
  const url = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `caso-${item.id.toLowerCase()}.txt`
  link.click()
  URL.revokeObjectURL(url)
  showToast(`Caso ${item.id} descargado`)
}

function triggerImport() {
  importInput.value?.click()
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"' && quoted && line[index + 1] === '"') {
      value += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      fields.push(value.trim())
      value = ''
    } else {
      value += character
    }
  }
  if (quoted) throw new Error('Hay un campo CSV con comillas sin cerrar.')
  fields.push(value.trim())
  return fields
}

async function handleImport(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!/\.(csv|json)$/i.test(file.name)) {
    importMessage.value = 'Formato no compatible. Selecciona un archivo CSV o JSON.'
    return
  }
  const content = await file.text()
  try {
    if (/\.json$/i.test(file.name)) {
      const parsed: unknown = JSON.parse(content)
      if (!Array.isArray(parsed)) throw new Error('El JSON debe contener una lista de registros.')
      if (parsed.some((row) => !row || typeof row !== 'object' || !String(row.id ?? '').trim() || !String(row.tipo ?? '').trim())) {
        throw new Error('Cada registro JSON debe incluir identificador y tipo no vacíos.')
      }
      const identifiers = parsed.map((row) => String(row.id))
      if (new Set(identifiers).size !== identifiers.length) throw new Error('Se encontraron identificadores duplicados.')
      importMessage.value = `${parsed.length} registros JSON y sus identificadores validados localmente. La carga no modifica la red de demostración.`
    } else {
      const [header, ...rows] = content.split(/\r?\n/).filter(Boolean)
      const columns = parseCsvLine(header).map((item) => item.toLowerCase())
      const required = ['id', 'tipo']
      const missing = required.filter((column) => !columns.includes(column))
      if (missing.length) throw new Error(`Faltan columnas requeridas: ${missing.join(', ')}.`)
      const idColumn = columns.indexOf('id')
      const typeColumn = columns.indexOf('tipo')
      const parsedRows = rows.map(parseCsvLine)
      const malformed = parsedRows.findIndex((row) => row.length !== columns.length || !row[idColumn]?.trim() || !row[typeColumn]?.trim())
      if (malformed !== -1) throw new Error(`La fila ${malformed + 2} tiene columnas incompletas o datos requeridos vacíos.`)
      const identifiers = parsedRows.map((row) => row[idColumn].trim())
      if (new Set(identifiers).size !== identifiers.length) throw new Error('Se encontraron identificadores duplicados.')
      importMessage.value = `${rows.length} filas CSV, campos requeridos e identificadores validados localmente. La carga no modifica la red de demostración.`
    }
    addAudit(`Archivo ${file.name} validado localmente`, 'system')
  } catch (error) {
    importMessage.value = error instanceof Error ? error.message : 'No se pudo validar el archivo.'
  }
}

function resetDemoData() {
  cases.value = createDemoCases()
  selectedCaseId.value = 'R-2841'
  currentView.value = 'global'
  globalCaseFilter.value = 'all'
  closePanel()
  activeAlertId.value = ''
  addAudit('Dataset sintético de demostración restaurado', 'system')
  showToast('Datos de demostración restaurados')
}

function deferSearchBlur() {
  window.setTimeout(() => (isSearchFocused.value = false), 140)
}

function globalSearchKey(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    document.querySelector<HTMLInputElement>('#global-search')?.focus()
  }
  if (event.key === 'Escape') {
    isSearchFocused.value = false
    showNotifications.value = false
  }
}

watch(searchTerm, (value) => {
  if (value.trim()) currentView.value = 'cases'
})

onMounted(() => {
  window.addEventListener('keydown', globalSearchKey)
  const saved = localStorage.getItem('trama-cases-v2')
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as AlertCase[]
      if (Array.isArray(parsed) && parsed.every((item) => item && typeof item.id === 'string' && Array.isArray(item.alerts))) {
        cases.value = parsed
      } else {
        localStorage.removeItem('trama-cases-v2')
      }
    } catch {
      localStorage.removeItem('trama-cases-v2')
    }
  }
  const storedLog = localStorage.getItem('trama-audit')
  if (storedLog) {
    try {
      auditLog.value = JSON.parse(storedLog) as AuditEntry[]
    } catch {
      localStorage.removeItem('trama-audit')
    }
  }
  const storedConfig = localStorage.getItem('trama-config')
  if (storedConfig) {
    try {
      const config = JSON.parse(storedConfig) as {
        weights: typeof initialWeights
        threshold: number
        ruleEnabled: boolean
        version: number
      }
      weights.value = { ...initialWeights, ...config.weights }
      savedWeights.value = { ...weights.value }
      riskThreshold.value = config.threshold
      savedThreshold.value = config.threshold
      ruleEnabled.value = config.ruleEnabled
      savedRuleEnabled.value = config.ruleEnabled
      configVersion.value = config.version
    } catch {
      localStorage.removeItem('trama-config')
    }
  }
})

watch(cases, (value) => localStorage.setItem('trama-cases-v2', JSON.stringify(value)), { deep: true })
watch(auditLog, (value) => localStorage.setItem('trama-audit', JSON.stringify(value)), { deep: true })
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark"><GitBranch :size="18" :stroke-width="2" /></div>
        <strong>trama<span>.</span></strong>
      </div>

      <nav class="top-tabs" aria-label="Navegación principal">
        <button
          v-for="item in navItems"
          :key="item.id"
          class="top-tab"
          :class="{ 'top-tab-active': currentView === item.id || (currentView === 'case' && item.id === 'cases') }"
          @click="navigate(item.id)"
        >
          <component :is="item.icon" :size="16" :stroke-width="2" />
          <span>{{ item.label }}</span>
          <span v-if="item.id === 'alerts' && allAlerts.length" class="tab-count">{{ allAlerts.length }}</span>
        </button>
      </nav>

      <div class="topbar-actions">
        <div class="global-search" :class="{ 'search-focused': isSearchFocused }">
          <Search :size="15" />
          <input
            id="global-search"
            v-model="searchTerm"
            placeholder="Buscar casos o personas"
            aria-label="Buscar casos o personas"
            @focus="isSearchFocused = true"
            @blur="deferSearchBlur"
          />
          <kbd><Command :size="10" /> K</kbd>
        </div>
        <div class="notification-wrap">
          <button class="icon-button" aria-label="Actividad reciente" @click="showNotifications = !showNotifications">
            <Bell :size="17" />
            <span v-if="hasHighAlert" class="notification-dot"></span>
          </button>
          <div v-if="showNotifications" class="notification-popover">
            <div class="popover-heading"><strong>Actividad reciente</strong><button class="icon-button small" aria-label="Cerrar" @click="showNotifications = false"><X :size="14" /></button></div>
            <button v-for="entry in auditLog.slice(0, 4)" :key="entry.id" class="notification-item" @click="showNotifications = false; navigate('cases')">
              <span class="notification-mark" :class="`log-${entry.type}`"><Activity :size="13" /></span>
              <span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></span>
            </button>
          </div>
        </div>
        <button class="icon-button mobile-settings" aria-label="Configuración" @click="navigate('settings')"><Settings2 :size="17" /></button>
        <button class="button button-primary" @click="startNextReview"><Plus :size="15" /> Iniciar revisión</button>
      </div>
    </header>

    <main class="stage">
      <section v-if="currentView === 'global'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> VISTA GENERAL · DATOS SINTÉTICOS</div>
            <h1>Red global de Caja Trujillo</h1>
            <p>{{ entities.length }} entidades y {{ relations.length }} relaciones en una sola red compartida. Los {{ cases.length }} casos activos son subconjuntos de esta red: filtra, explora y selecciona cualquier entidad o relación.</p>
          </div>
          <div class="global-controls">
            <label class="select-control">
              <FolderKanban :size="14" />
              <select v-model="globalCaseFilter" aria-label="Filtrar por caso">
                <option value="all">Toda la red</option>
                <option v-for="item in cases" :key="item.id" :value="item.id">{{ item.id }} · {{ item.pattern }}</option>
              </select>
              <ChevronDown :size="13" />
            </label>
            <div class="entity-search">
              <Search :size="14" />
              <input v-model="entityQuery" placeholder="Buscar entidad" aria-label="Buscar entidad en la red" />
              <div v-if="entitySearchResults.length" class="entity-results">
                <button v-for="entity in entitySearchResults" :key="entity.id" @click="openEntity(entity.id); entityQuery = ''">
                  <component :is="entityIcons[entity.type]" :size="14" />
                  <span>{{ entity.label }}</span>
                  <small>{{ entityTypeLabels[entity.type] }}</small>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="filterCase" class="filter-banner">
          <component :is="severityIcon(filterCase.risk)" :size="15" />
          <span>Mostrando el subconjunto del caso <strong>{{ filterCase.id }}</strong> · {{ filterCase.pattern }} · {{ filterCase.entityIds.length }} entidades · {{ filterCase.relationIds.length }} relaciones</span>
          <button class="text-button" @click="globalCaseFilter = 'all'">Ver toda la red <ArrowRight :size="13" /></button>
        </div>

        <div class="global-canvas-wrap">
          <GraphCanvas
            :entities="entities"
            :relations="relations"
            :selected-entity-id="panelEntityId || null"
            :selected-relation-id="panelRelationId || null"
            :highlight-entity-ids="highlightEntityIds"
            :highlight-relation-ids="highlightRelationIds"
            @select-entity="onCanvasEntity"
            @select-relation="onCanvasRelation"
          />
          <DetailPanel
            v-if="detail"
            class="global-detail"
            :mode="detail.mode"
            :entity-detail="detail.mode === 'entity' ? detail.data : null"
            :relation-detail="detail.mode === 'relation' ? detail.data : null"
            @close="closePanel"
            @open-entity="openEntity"
            @open-case="openCaseById"
            @select-relation="openRelation"
          />
        </div>
        <p class="page-footnote"><Shield :size="13" /> Arrastra el lienzo para desplazarte, usa la rueda para acercar y arrastra los nodos para reorganizar. Una relación es una señal para investigar, no una prueba de fraude.</p>
      </section>

      <section v-else-if="currentView === 'cases'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> COLA DE INVESTIGACIÓN</div>
            <h1>Casos</h1>
            <p>Cada caso es un subconjunto de la red global con alertas priorizadas. Abre un caso para revisar su grafo, evidencia y decisiones en una sola pantalla.</p>
          </div>
          <button class="button button-secondary" @click="showImport = true"><Upload :size="15" /> Cargar datos</button>
        </div>

        <div class="alert-toolbar">
          <div class="alert-count"><strong>{{ filteredCases.length }}</strong> casos <span>·</span> {{ awaitingReviewCases.length }} pendientes de revisión</div>
          <div class="filter-controls">
            <label class="select-control"><Filter :size="14" /><select v-model="riskFilter" aria-label="Filtrar por prioridad"><option>Todas</option><option>Alta</option><option>Media</option><option>Baja</option></select><ChevronDown :size="13" /></label>
            <label class="select-control"><SlidersHorizontal :size="14" /><select v-model="statusFilter" aria-label="Filtrar por estado"><option>Todos</option><option>Pendiente</option><option>En revisión</option><option>Escalada</option><option>Relevante</option><option>Descartada</option></select><ChevronDown :size="13" /></label>
          </div>
        </div>

        <div class="case-table-wrap">
          <table class="case-table">
            <thead><tr><th>Caso</th><th>Solicitante</th><th>Patrón detectado</th><th>Detectada</th><th>Prioridad</th><th>Estado</th><th aria-label="Abrir caso"></th></tr></thead>
            <tbody>
              <tr v-for="item in filteredCases" :key="item.id" @click="openCaseDetail(item, item.alerts[0]?.id ?? '')">
                <td><span class="case-id">{{ item.id }}</span></td>
                <td><span class="table-person"><span class="person-dot" :class="riskClass(item.risk)"><component :is="entityIcons.persona" :size="16" /></span><span><strong>{{ casePersonLabel(item) }}</strong><small>{{ caseDistrict(item) }}</small></span></span></td>
                <td><span class="pattern-title">{{ item.pattern }}</span><small class="pattern-sub">{{ item.alerts.length }} alertas · {{ item.relationIds.length }} relaciones</small></td>
                <td><span class="cell-time"><Clock3 :size="13" /> {{ formatDateTime(caseDetectedAt(item)) }}</span></td>
                <td><span class="risk-score"><strong>{{ item.score }}</strong><span class="risk-pill" :class="riskClass(item.risk)">{{ item.risk }}</span></span></td>
                <td><span class="status-pill" :class="statusClass(item.status)"><span></span>{{ item.status }}</span></td>
                <td><ChevronDown :size="16" class="row-chevron" /></td>
              </tr>
              <tr v-if="filteredCases.length === 0"><td colspan="7" class="empty-table"><FileSearch :size="22" /><strong>No hay casos que coincidan</strong><span>Prueba con otro nombre o cambia los filtros.</span></td></tr>
            </tbody>
          </table>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Una prioridad alta indica atención prioritaria, no fraude confirmado.</p>
      </section>

      <section v-else-if="currentView === 'case'" class="view view-case">
        <div class="case-topbar">
          <button class="back-link" @click="navigate('cases')"><ChevronLeft :size="15" /> Casos</button>
          <span class="case-topbar-person">
            <span class="person-dot" :class="riskClass(selectedCase?.risk ?? 'Baja')"><component :is="entityIcons.persona" :size="18" /></span>
            <span class="case-topbar-copy">
              <strong>{{ casePersonLabel(selectedCase) }}</strong>
              <small><span class="mono">{{ selectedCase?.id }}</span> · {{ selectedCase?.product }} · {{ caseDistrict(selectedCase) }} · <Clock3 :size="12" /> detectada {{ formatDateTime(caseDetectedAt(selectedCase)) }}</small>
            </span>
          </span>
          <span class="status-pill" :class="statusClass(selectedCase?.status ?? 'Pendiente')"><span></span>{{ selectedCase?.status }}</span>
          <div class="head-actions">
            <button class="button button-secondary" @click="viewCaseInGlobal(selectedCase)"><Network :size="15" /> Ver en red global</button>
            <button class="button button-secondary" @click="downloadReport"><Download :size="15" /> Exportar</button>
            <button class="icon-button" aria-label="Más acciones" @click="showToast('Caso sintético · las acciones quedan registradas en el historial')"><MoreHorizontal :size="17" /></button>
          </div>
        </div>

        <div class="case-score-strip">
          <div class="score-main">
            <span class="score-gauge" :class="riskClass(selectedCase?.risk ?? 'Baja')"><strong>{{ selectedCase?.score }}</strong><small>/100</small></span>
            <span class="score-copy"><strong>Prioridad de investigación</strong><small>Señal para revisión humana, no probabilidad de fraude.</small></span>
          </div>
          <div class="score-side">
            <span class="risk-pill" :class="riskClass(selectedCase?.risk ?? 'Baja')">{{ selectedCase?.risk }} prioridad</span>
            <span class="mono-tag">{{ selectedCase?.alerts.length }} alertas · {{ selectedCase?.evidence.length }} evidencias</span>
          </div>
        </div>

        <div class="case-layout">
          <div class="case-graph">
            <div class="panel graph-panel">
              <div class="panel-head">
                <div><h2>Red del caso</h2><p>{{ caseEntities.length }} entidades · {{ caseRelations.length }} relaciones · {{ casePersonLabel(selectedCase) }} como entidad central</p></div>
              </div>
              <GraphCanvas
                class="case-canvas"
                :entities="caseEntities"
                :relations="caseRelations"
                :selected-entity-id="panelEntityId || null"
                :selected-relation-id="panelRelationId || null"
                @select-entity="onCanvasEntity"
                @select-relation="onCanvasRelation"
              />
              <div class="graph-caption"><Fingerprint :size="14" /> Arrastra los nodos para reorganizar, rueda para zoom y clic en una entidad o relación para ver su detalle en el panel lateral.</div>
            </div>
          </div>

          <div class="case-info">
            <DetailPanel
              v-if="detail"
              class="case-detail-panel"
              :mode="detail.mode"
              :entity-detail="detail.mode === 'entity' ? detail.data : null"
              :relation-detail="detail.mode === 'relation' ? detail.data : null"
              @close="closePanel"
              @open-entity="openEntity"
              @open-case="openCaseById"
              @select-relation="openRelation"
            />

            <section class="panel">
              <div class="panel-head"><div><h2>Alertas que motivaron el caso</h2><p>Cada alerta indica las relaciones y evidencias que la generaron</p></div><span class="mono-tag">{{ selectedCase?.alerts.length }}</span></div>
              <div class="case-alerts">
                <article
                  v-for="alert in selectedCase?.alerts"
                  :key="alert.id"
                  class="case-alert"
                  :class="{ 'case-alert-active': alert.id === activeAlertId }"
                >
                  <div class="case-alert-top">
                    <span class="alert-severity" :class="riskClass(alert.severity)"><component :is="severityIcon(alert.severity)" :size="15" /></span>
                    <strong>{{ alert.title }}</strong>
                    <span class="risk-pill" :class="riskClass(alert.severity)">{{ alert.severity }}</span>
                  </div>
                  <p class="case-alert-trigger">{{ alert.trigger }}</p>
                  <div class="case-alert-meta">
                    <span><Clock3 :size="13" /> {{ formatDateTime(alert.detectedAt) }}</span>
                    <span class="mono-tag">{{ alert.id }}</span>
                  </div>
                  <div class="chip-row">
                    <span class="chip-row-label">GENERADA POR</span>
                    <button v-for="relationId in alert.relationIds" :key="relationId" class="relation-chip" @click="openRelation(relationId)">
                      <component :is="evidenceIcon('network')" :size="12" /> {{ relationChip(relationId) }}
                    </button>
                  </div>
                  <div class="chip-row">
                    <span class="chip-row-label">EVIDENCIA</span>
                    <span v-for="evidenceId in alert.evidenceIds" :key="evidenceId" class="evidence-chip">{{ evidenceId }}</span>
                  </div>
                </article>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Evidencia del caso</h2><p>Datos trazables con fuente, confianza y relaciones implicadas</p></div><span class="mono-tag">{{ selectedCase?.evidence.length }}</span></div>
              <div class="evidence-list">
                <article v-for="entry in selectedCase?.evidence" :key="entry.id" class="evidence-item">
                  <div class="evidence-marker" :class="`evidence-${entry.kind}`"><component :is="evidenceIcon(entry.kind)" :size="16" /></div>
                  <div class="evidence-content">
                    <div class="evidence-title-line"><strong>{{ entry.title }}</strong><span class="evidence-id">{{ entry.id }}</span></div>
                    <p>{{ entry.detail }}</p>
                    <div class="evidence-meta">
                      <span><Database :size="13" /> {{ entry.source }}</span>
                      <span><Clock3 :size="13" /> {{ formatDateTime(entry.at) }}</span>
                    </div>
                    <div v-if="entry.relationIds.length" class="chip-row">
                      <span class="chip-row-label">RELACIONES</span>
                      <button v-for="relationId in entry.relationIds" :key="relationId" class="relation-chip" @click="openRelation(relationId)">
                        <component :is="evidenceIcon('network')" :size="12" /> {{ relationChip(relationId) }}
                      </button>
                    </div>
                  </div>
                  <div class="confidence"><strong>{{ entry.confidence }}<small>%</small></strong><span>confianza</span></div>
                </article>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Línea de tiempo del caso</h2><p>Secuencia de eventos en orden descendente</p></div></div>
              <div class="case-timeline">
                <div v-for="(eventItem, index) in [...(selectedCase?.timeline ?? [])].sort((a, b) => b.at.localeCompare(a.at))" :key="index" class="timeline-event">
                  <span class="timeline-time"><Clock3 :size="13" /> {{ formatDateTime(eventItem.at) }}</span>
                  <strong>{{ eventItem.label }}</strong>
                </div>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Factores de prioridad</h2><p>Configuración demostrativa v{{ configVersion }}</p></div><button class="icon-button small" aria-label="Información de factores" @click="showToast('Puntaje de priorización configurable; no equivale a probabilidad de culpabilidad.')"><CircleHelp :size="15" /></button></div>
              <div class="factor-list">
                <div v-for="factor in [
                  { label: 'Conectividad', value: Math.min(100, (selectedCase?.score ?? 0) + 2), weight: `${weights.conectividad}%`, color: 'red' },
                  { label: 'Estructura de red', value: Math.max(20, (selectedCase?.score ?? 0) - 9), weight: `${weights.estructura}%`, color: 'amber' },
                  { label: 'Comportamiento', value: Math.max(18, (selectedCase?.score ?? 0) - 4), weight: `${weights.comportamiento}%`, color: 'purple' },
                  { label: 'Consistencia de evidencia', value: selectedCase?.evidence[0]?.confidence ?? 60, weight: `${weights.evidencia}%`, color: 'green' },
                  { label: 'Reglas de riesgo', value: selectedCase?.evidence.some((entry) => entry.kind === 'rule') ? 88 : Math.max(16, (selectedCase?.score ?? 0) - 16), weight: `${weights.reglas}%`, color: 'blue' },
                ]" :key="factor.label" class="factor-row">
                  <div class="factor-label"><span>{{ factor.label }}</span><span class="mono-tag">{{ factor.weight }}</span></div>
                  <div class="factor-meter"><span :class="`meter-${factor.color}`" :style="{ width: `${factor.value}%` }"></span></div>
                </div>
              </div>
              <button class="factor-config-link" @click="navigate('settings')"><SlidersHorizontal :size="14" /> Ajustar ponderaciones</button>
            </section>

            <section class="panel">
              <div class="panel-head">
                <div class="assistant-heading"><Sparkles :size="16" /><span><h2>Resumen asistido</h2><p>El modelo organiza la evidencia para revisión</p></span></div>
                <span class="ai-badge"><span></span>{{ aiState === 'ready' ? 'OPENROUTER' : 'LOCAL' }}</span>
              </div>
              <div v-if="aiSummary" class="ai-summary">
                <p>{{ aiSummary }}</p>
                <div class="citation-note"><FileCheck2 :size="13" /> Contrasta las referencias con las evidencias del caso antes de actuar.</div>
                <small v-if="aiModel" class="ai-model">Modelo: {{ aiModel }}</small>
              </div>
              <div v-else class="assistant-empty"><p>Prepara un resumen breve a partir de la evidencia registrada y sus fuentes.</p><span>Sin acceso al modelo, se usa una explicación local determinista.</span></div>
              <button class="button button-ai" :disabled="aiState === 'loading'" @click="analyzeCase">
                <LoaderCircle v-if="aiState === 'loading'" :size="15" class="spin" /><Sparkles v-else :size="15" />
                {{ aiState === 'loading' ? 'Preparando análisis…' : aiSummary ? 'Generar de nuevo' : 'Preparar resumen de investigación' }}
              </button>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Revisión del especialista</h2><p>La decisión final siempre es humana</p></div></div>
              <div class="decision-callout"><Shield :size="15" /><span>Las relaciones son señales para investigar, no conclusiones de fraude.</span></div>
              <div class="decision-actions">
                <button class="button button-secondary" @click="decide('Relevante', 'marcado como relevante')"><Check :size="15" /> Marcar relevante</button>
                <button class="button button-secondary" @click="decide('En revisión', 'información adicional solicitada')"><FileSearch :size="15" /> Solicitar información</button>
                <button class="button button-secondary" @click="decide('Escalada', 'escalado para revisión')"><ArrowUpRight :size="15" /> Escalar</button>
                <button class="button button-quiet" @click="decide('Descartada', 'descartado por el especialista')"><X :size="15" /> Descartar</button>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Historial de revisión</h2><p>Acciones registradas en esta demostración</p></div><span class="mono-tag">{{ auditLog.filter((entry) => entry.text.includes(selectedCase?.id ?? '')).length }} eventos</span></div>
              <div class="case-history-list">
                <div v-for="entry in auditLog.filter((item) => item.text.includes(selectedCase?.id ?? '')).slice(0, 5)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
                <div v-if="!auditLog.some((entry) => entry.text.includes(selectedCase?.id ?? ''))" class="history-empty">Aún no hay decisiones registradas para este caso.</div>
              </div>
            </section>
          </div>
        </div>
      </section>

      <section v-else-if="currentView === 'alerts'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> DETECCIÓN AUTOMÁTICA SOBRE LA RED</div>
            <h1>Alertas</h1>
            <p>Se generan cuando el motor detecta relaciones, patrones o comportamientos sospechosos entre entidades. Cada alerta muestra las conexiones que la motivaron.</p>
          </div>
          <span class="version-badge"><ShieldAlert :size="14" /> {{ allAlerts.length }} alertas activas</span>
        </div>

        <div class="alert-feed">
          <article v-for="alert in allAlerts" :key="alert.id" class="alert-row" @click="openCaseById(alert.caseId, alert.id)">
            <span class="alert-severity" :class="riskClass(alert.severity)"><component :is="severityIcon(alert.severity)" :size="17" /></span>
            <div class="alert-row-body">
              <div class="alert-row-top">
                <strong>{{ alert.title }}</strong>
                <span class="risk-pill" :class="riskClass(alert.severity)">{{ alert.severity }}</span>
                <span class="status-pill" :class="statusClass(alert.caseStatus)"><span></span>{{ alert.caseStatus }}</span>
              </div>
              <p>{{ alert.trigger }}</p>
              <div class="alert-row-meta">
                <span class="alert-case-chip">{{ alert.caseId }} · {{ alert.casePattern }}</span>
                <span class="cell-time"><Clock3 :size="13" /> {{ formatDateTime(alert.detectedAt) }}</span>
                <span class="mono-tag">{{ alert.id }} · {{ alert.evidenceIds.length }} {{ alert.evidenceIds.length === 1 ? 'evidencia' : 'evidencias' }}</span>
              </div>
              <div class="chip-row">
                <span class="chip-row-label">GENERADA POR</span>
                <button v-for="relationId in alert.relationIds.slice(0, 3)" :key="relationId" class="relation-chip" @click.stop="openRelation(relationId)">
                  <component :is="evidenceIcon('network')" :size="12" /> {{ relationChip(relationId) }}
                </button>
                <span v-if="alert.relationIds.length > 3" class="mono-tag">+{{ alert.relationIds.length - 3 }}</span>
              </div>
            </div>
            <ChevronDown :size="16" class="row-chevron" />
          </article>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Una alerta orienta la prevención y la investigación; nunca aprueba, rechaza ni determina culpabilidad.</p>
      </section>

      <section v-else-if="currentView === 'validation'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> EVALUACIÓN CON ESCENARIOS SINTÉTICOS</div>
            <h1>Validación del modelo</h1>
            <p>Contrasta señales y contexto en 60 escenarios sintéticos etiquetados.</p>
          </div>
          <span class="version-badge"><Activity :size="14" /> Dataset sintético</span>
        </div>

        <div class="metric-strip">
          <div class="strip-item"><span>Precisión</span><strong>{{ Math.round(demoMetrics.precision * 100) }}<small>%</small></strong><small>alertas con señal relevante</small></div>
          <div class="strip-item"><span>Recall</span><strong>{{ Math.round(demoMetrics.recall * 100) }}<small>%</small></strong><small>escenarios identificados</small></div>
          <div class="strip-item"><span>F1</span><strong>{{ Math.round(demoMetrics.f1 * 100) }}<small>%</small></strong><small>balance del modelo</small></div>
          <div class="strip-item"><span>Falsos positivos</span><strong>{{ Math.round(demoMetrics.falsePositiveRate * 100) }}<small>%</small></strong><small>coincidencias legítimas</small></div>
        </div>

        <section class="panel contrast-panel">
          <div class="panel-head"><div><h2>Casos parecidos, decisiones distintas</h2><p>El contexto ayuda a reducir alertas basadas solo en coincidencias.</p></div><span class="mono-tag">PRUEBA CONTRASTIVA</span></div>
          <div class="contrast-cases">
            <article class="contrast-case contrast-alert">
              <div class="contrast-top"><span class="contrast-icon"><ShieldAlert :size="17" /></span><span class="status-pill status-pending"><span></span>Revisar</span></div>
              <h3>Dispositivo compartido, alta recurrencia</h3>
              <p>Tres solicitudes usan el mismo dispositivo en 22 horas y comparten un contacto no declarado.</p>
              <div class="contrast-tags"><span>3 solicitudes</span><span>22 h</span><span>contacto no declarado</span></div>
              <button class="contrast-open" @click="openCaseById('R-2841')">Ver el caso y su red <ArrowRight :size="14" /></button>
            </article>
            <div class="contrast-divider"><span>VS</span></div>
            <article class="contrast-case contrast-legitimate">
              <div class="contrast-top"><span class="contrast-icon contrast-icon-green"><UsersRound :size="17" /></span><span class="status-pill status-relevant"><span></span>Vínculo contextualizado</span></div>
              <h3>Dirección compartida, vínculo declarado</h3>
              <p>Dos solicitudes comparten domicilio, declaran parentesco y usan dispositivos distintos.</p>
              <div class="contrast-tags"><span>Vínculo declarado</span><span>Dispositivos distintos</span><span>30 h de separación</span></div>
              <button class="contrast-open" @click="openCaseById('R-2836')">Ver el caso y su red <ArrowRight :size="14" /></button>
            </article>
          </div>
        </section>

        <div class="validation-grid">
          <section class="panel">
            <div class="panel-head"><div><h2>Lectura de escenarios</h2><p>Clasificación en esta demostración</p></div></div>
            <div class="confusion-rows">
              <div class="confusion-row confusion-header"><span>Resultado</span><span>Casos</span><span>Lectura</span></div>
              <div class="confusion-row"><span><i class="matrix-dot matrix-tp"></i>Señal relevante identificada</span><strong>{{ demoValidationCounts.truePositive }}</strong><small>Positivo correctamente priorizado</small></div>
              <div class="confusion-row"><span><i class="matrix-dot matrix-tn"></i>Vínculo legítimo contextualizado</span><strong>{{ demoValidationCounts.trueNegative }}</strong><small>Sin escalamiento automático</small></div>
              <div class="confusion-row"><span><i class="matrix-dot matrix-fp"></i>Casos por revisar</span><strong>{{ demoValidationCounts.falsePositive + demoValidationCounts.falseNegative }}</strong><small>Falsas alertas y señales omitidas</small></div>
            </div>
          </section>
          <section class="panel">
            <div class="panel-head"><div><h2>Cómo interpretar estas métricas</h2><p>Alcance de la validación</p></div><CircleHelp :size="16" class="muted-icon" /></div>
            <div class="note-list">
              <div><Check :size="14" /><span>Resultados calculados sobre escenarios etiquetados para la demo.</span></div>
              <div><Check :size="14" /><span>Los umbrales son parámetros ilustrativos, no criterios institucionales.</span></div>
              <div><AlertTriangle :size="14" /><span>No representan desempeño con datos reales de Caja Trujillo.</span></div>
            </div>
            <button class="text-button note-link" @click="navigate('settings')">Revisar parámetros <ArrowRight :size="14" /></button>
          </section>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Muestra pequeña de datos sintéticos. No usar estas métricas para decisiones operativas.</p>
      </section>

      <section v-else-if="currentView === 'settings'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> GOBIERNO Y TRAZABILIDAD</div>
            <h1>Configuración</h1>
            <p>Ajusta parámetros demostrativos con cambios versionados y justificados.</p>
          </div>
          <span class="version-badge"><GitBranch :size="14" /> Versión activa <strong>v{{ configVersion }}</strong></span>
        </div>

        <div class="settings-grid">
          <div class="settings-main">
            <section class="panel">
              <div class="panel-head settings-head"><div><h2>Ponderación del puntaje</h2><p>La suma de pesos debe ser exactamente 100 %.</p></div><span class="weight-total" :class="{ 'weight-invalid': totalWeight !== 100 }">{{ totalWeight }}<small>%</small></span></div>
              <div class="weight-editor">
                <label v-for="key in Object.keys(weightLabels) as WeightKey[]" :key="key" class="weight-row">
                  <span class="weight-name">{{ weightLabels[key] }}</span>
                  <input v-model.number="weights[key]" type="range" min="0" max="50" :aria-label="`Peso para ${weightLabels[key]}`" />
                  <span class="weight-value">{{ weights[key] }}<small>%</small></span>
                </label>
              </div>
              <div v-if="totalWeight !== 100" class="inline-note inline-warning"><AlertTriangle :size="14" /> Ajusta las ponderaciones para que sumen 100 %.</div>
              <div class="inline-note"><CircleHelp :size="14" /><span>Valores iniciales de la propuesta: conectividad 25 %, estructura 20 %, comportamiento 20 %, evidencia 15 % y reglas 20 %.</span></div>
            </section>

            <section class="panel">
              <div class="panel-head settings-head"><div><h2>Reglas y umbrales</h2><p>Parámetros locales para priorizar investigaciones.</p></div><Shield :size="17" class="muted-icon" /></div>
              <div class="rule-setting">
                <span class="rule-icon"><AlertTriangle :size="16" /></span>
                <span class="rule-copy"><strong>Contacto compartido no declarado</strong><small>Activa una señal cuando 3 o más entidades comparten un contacto.</small><span class="mono-tag">REGLA R-04 · VERSIÓN 1.3</span></span>
                <button class="toggle-control" :class="{ 'toggle-on': ruleEnabled }" role="switch" :aria-checked="ruleEnabled" aria-label="Activar regla de contacto compartido" @click="ruleEnabled = !ruleEnabled"><span></span></button>
              </div>
              <div class="threshold-setting">
                <div><strong>Umbral de prioridad alta</strong><small>Casos por encima de este puntaje se destacan para revisión.</small></div>
                <label class="threshold-input"><input v-model.number="riskThreshold" type="number" min="40" max="95" aria-label="Umbral de prioridad alta" /><span>/ 100</span></label>
              </div>
              <div class="threshold-scale"><span>40</span><input v-model.number="riskThreshold" type="range" min="40" max="95" aria-label="Ajustar umbral de prioridad alta" /><span>95</span></div>
            </section>

            <section class="panel">
              <div class="panel-head settings-head"><div><h2>Impacto antes de activar</h2><p>Comparación con la configuración vigente</p></div><Activity :size="16" class="muted-icon" /></div>
              <div class="impact-stats">
                <div><span>Prioridad alta</span><strong>{{ highPriorityCases.length }} <small>actual</small><ArrowUpRight :size="13" /><b>{{ previewHighCount }} <small>propuesta</small></b></strong></div>
                <div><span>Casos con puntaje distinto</span><strong>{{ changedScoreCount }}<small> de {{ cases.length }}</small></strong></div>
              </div>
              <label class="justification-field"><span>Justificación del cambio</span><textarea v-model="configJustification" rows="2" maxlength="180" placeholder="Ej.: reducir el peso de coincidencias débiles para bajar falsos positivos"></textarea></label>
              <label class="approval-check"><input v-model="supervisorApproval" type="checkbox" /><span><strong>Aprobación de supervisor</strong><small>Simulada para esta demostración; se registrará junto con la versión.</small></span></label>
            </section>

            <div class="settings-actions">
              <button class="button button-secondary" :disabled="!configurationChanged" @click="resetConfiguration">Descartar cambios</button>
              <button class="button button-primary" :disabled="!configurationChanged || totalWeight !== 100 || !thresholdValid || configJustification.trim().length < 8 || !supervisorApproval" @click="saveConfiguration"><Check :size="15" /> Guardar versión</button>
            </div>
          </div>

          <aside class="settings-aside">
            <section class="panel config-context">
              <div class="config-stamp"><Settings2 :size="17" /></div>
              <h2>Antes de activar cambios</h2>
              <p>Los parámetros solo se guardan tras confirmar una justificación. En este prototipo, la aprobación y el historial se simulan localmente.</p>
              <div class="context-list"><span><Check :size="13" /> Valores versionados</span><span><Check :size="13" /> Auditoría local</span><span><Check :size="13" /> Comparación de escenarios</span></div>
              <button class="button button-tertiary" @click="navigate('validation')"><Activity :size="14" /> Ver validación sintética</button>
            </section>
            <section class="panel">
              <div class="panel-head"><div><h2>Historial de cambios</h2><p>Actividad reciente</p></div></div>
              <div class="version-rows">
                <div class="version-row"><span class="version-dot"></span><span><strong>v{{ configVersion }} · configuración actual</strong><small>{{ configurationChanged ? 'Cambios sin guardar' : 'Activa · demostración' }}</small></span></div>
                <div v-for="entry in auditLog.filter((item) => item.type === 'config').slice(0, 3)" :key="entry.id" class="version-row">
                  <span class="version-dot version-dot-old"></span><span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></span>
                </div>
              </div>
            </section>
            <div class="local-data-actions">
              <span><Database :size="14" /> Los cambios y decisiones se guardan solo en este navegador.</span>
              <button class="text-button" @click="resetDemoData">Restaurar datos de demostración</button>
            </div>
          </aside>
        </div>
      </section>
    </main>

    <nav class="mobile-tabs" aria-label="Navegación móvil">
      <button
        v-for="item in navItems.filter((entry) => entry.id !== 'settings').slice(0, 4)"
        :key="item.id"
        :class="{ 'mobile-tab-active': currentView === item.id || (currentView === 'case' && item.id === 'cases') }"
        @click="navigate(item.id)"
      >
        <component :is="item.icon" :size="20" :stroke-width="1.9" /><span>{{ item.label }}</span>
      </button>
    </nav>

    <input ref="importInput" type="file" accept=".csv,.json,text/csv,application/json" class="visually-hidden" @change="handleImport" />
    <div v-if="showImport" class="modal-backdrop" @click.self="showImport = false">
      <section class="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div class="modal-heading"><div class="modal-icon"><Upload :size="18" /></div><button class="icon-button" aria-label="Cerrar ventana" @click="showImport = false"><X :size="17" /></button></div>
        <h2 id="import-title">Validar datos locales</h2>
        <p>Selecciona un CSV o JSON para revisar su estructura. El archivo no se envía a ningún servicio externo ni cambia la red de demostración.</p>
        <div class="import-dropzone"><Database :size="22" /><strong>CSV o JSON</strong><span>Se procesa únicamente en este navegador</span><button class="button button-secondary" @click="triggerImport"><Upload :size="14" /> Seleccionar archivo</button></div>
        <div v-if="importMessage" class="import-result" :class="{ 'import-error': /faltan|no compatible|error|debe|duplicad|comillas|vacíos/i.test(importMessage) }"><Check v-if="!/faltan|no compatible|error|debe|duplicad|comillas|vacíos/i.test(importMessage)" :size="14" /><AlertTriangle v-else :size="14" />{{ importMessage }}</div>
        <div class="modal-footer"><span><Shield :size="13" /> No se utilizan datos reales de clientes</span><button class="button button-primary" @click="showImport = false">Listo</button></div>
      </section>
    </div>

    <div v-if="toastMessage" class="toast-message" role="status"><Check :size="15" /> {{ toastMessage }}</div>
  </div>
</template>
