<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Bell, Check, ChevronDown,
  ChevronLeft, CircleHelp, Clock3, Command, Database, Download, Fingerprint, FileCheck2,
  FileSearch, Filter, GitBranch, LayoutGrid, LoaderCircle, MoreHorizontal, Network,
  PanelRight, Plus, Search, Settings2, Shield, ShieldAlert, SlidersHorizontal, Sparkles,
  Upload, UserRound, UsersRound, X,
} from '@lucide/vue'
import {
  createDemoCases, demoMetrics, demoValidationCounts, initialWeights, seedCases, seedGraph,
  type AlertCase, type CaseStatus, type GraphNode, type RiskLevel,
} from './data'

type ViewName = 'scenarios' | 'explorer' | 'alerts' | 'case' | 'validation' | 'settings'
type WeightKey = keyof typeof initialWeights
type ScenarioKind = 'risk' | 'ambiguous' | 'legitimate'

interface AuditEntry {
  id: string
  text: string
  time: string
  type: 'decision' | 'system' | 'config'
}

interface Scenario {
  id: string
  caseId: string
  kind: ScenarioKind
  title: string
  story: string
  tags: string[]
}

const navItems: { id: Exclude<ViewName, 'case'>; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'scenarios', label: 'Escenarios', icon: LayoutGrid },
  { id: 'explorer', label: 'Explorador', icon: Network },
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

const scenarios: Scenario[] = [
  {
    id: 's1',
    caseId: 'R-2841',
    kind: 'risk',
    title: 'Dispositivo compartido y solicitudes en cascada',
    story: 'Cuatro solicitudes de capital de trabajo comparten el dispositivo DEV-7K2 y un contacto no declarado en menos de 36 horas.',
    tags: ['4 solicitudes', '36 horas', '2 teléfonos'],
  },
  {
    id: 's2',
    caseId: 'R-2831',
    kind: 'risk',
    title: 'Red de negocios con un mismo contacto',
    story: 'Tres negocios sin relación declarada comparten el teléfono de contacto y repiten montos con variación menor al 3 %.',
    tags: ['3 negocios', '1 contacto', 'regla R-04'],
  },
  {
    id: 's3',
    caseId: 'R-2839',
    kind: 'ambiguous',
    title: 'Dirección probable entre dos negocios',
    story: 'Dos domicilios con 82 % de similitud textual; falta confirmar el interior para distinguir un vínculo legítimo.',
    tags: ['82 % de similitud', 'pendiente de confirmar'],
  },
  {
    id: 's4',
    caseId: 'R-2836',
    kind: 'legitimate',
    title: 'Vínculo familiar declarado',
    story: 'Dos solicitudes comparten domicilio, declaran parentesco y se originan en dispositivos distintos con meses de diferencia.',
    tags: ['parentesco declarado', 'dispositivos distintos'],
  },
]

const cases = ref<AlertCase[]>(createDemoCases())
const currentView = ref<ViewName>('scenarios')
const selectedCaseId = ref('R-2841')
const searchTerm = ref('')
const riskFilter = ref<'Todas' | RiskLevel>('Todas')
const statusFilter = ref<'Todos' | CaseStatus>('Todos')
const toastMessage = ref('')
const toastTimer = ref<number>()
const explorerPanelOpen = ref(true)
const isSearchFocused = ref(false)
const activeGraphNode = ref('')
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
const showNotifications = ref(false)
const auditLog = ref<AuditEntry[]>([
  { id: 'a1', text: 'Se generaron 6 alertas de demostración', time: 'Hoy, 09:42', type: 'system' },
  { id: 'a2', text: 'R-2836 marcada como relevante', time: 'Hoy, 09:18', type: 'decision' },
  { id: 'a3', text: 'Reglas de riesgo v1.3 ejecutadas', time: 'Hoy, 08:55', type: 'config' },
])

const selectedCase = computed(() => cases.value.find((item) => item.id === selectedCaseId.value) ?? cases.value[0])
const openCases = computed(() => cases.value.filter((item) => !['Descartada', 'Relevante'].includes(item.status)))
const awaitingReviewCases = computed(() => cases.value.filter((item) => ['Pendiente', 'En revisión'].includes(item.status)))
const highPriorityCases = computed(() => cases.value.filter((item) => item.risk === 'Alta'))
const totalWeight = computed(() => Object.values(weights.value).reduce((sum, item) => sum + item, 0))
const hasHighAlert = computed(() => cases.value.some((item) => item.risk === 'Alta' && item.status === 'Pendiente'))
const todayLabel = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: '2-digit', month: 'long' })
  .format(new Date())
  .toLocaleUpperCase('es')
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

const filteredCases = computed(() => {
  const needle = searchTerm.value.trim().toLocaleLowerCase('es')
  return cases.value.filter((item) => {
    const matchesText = !needle || `${item.id} ${item.applicant} ${item.district} ${item.type}`.toLocaleLowerCase('es').includes(needle)
    const matchesRisk = riskFilter.value === 'Todas' || item.risk === riskFilter.value
    const matchesStatus = statusFilter.value === 'Todos' || item.status === statusFilter.value
    return matchesText && matchesRisk && matchesStatus
  })
})

const graph = computed(() => seedGraph[selectedCaseId.value] ?? seedGraph['R-2841'])
const graphNode = computed(() => graph.value.nodes.find((node) => node.id === activeGraphNode.value))
const selectedScenario = computed(() => scenarios.find((item) => item.caseId === selectedCaseId.value))

function showToast(message: string) {
  toastMessage.value = message
  window.clearTimeout(toastTimer.value)
  toastTimer.value = window.setTimeout(() => (toastMessage.value = ''), 3200)
}

function navigate(view: ViewName) {
  currentView.value = view
  showNotifications.value = false
  isSearchFocused.value = false
  if (view !== 'case') aiState.value = 'idle'
}

function openCase(item: AlertCase) {
  selectedCaseId.value = item.id
  activeGraphNode.value = ''
  currentView.value = 'case'
  aiSummary.value = ''
  aiState.value = 'idle'
  isSearchFocused.value = false
}

function openScenario(caseId: string) {
  selectedCaseId.value = caseId
  activeGraphNode.value = ''
  currentView.value = 'explorer'
  isSearchFocused.value = false
}

function openCaseById(id: string) {
  const item = cases.value.find((entry) => entry.id === id)
  if (item) openCase(item)
}

function startNextReview() {
  const next = [...openCases.value].filter((item) => item.status === 'Pendiente').sort((a, b) => b.score - a.score)[0]
  if (!next) {
    showToast('No hay alertas pendientes de revisión')
    return
  }
  openCase(next)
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
  if (!selectedCase.value) return
  const facts = selectedCase.value.evidence.map((entry) => `${entry.title} [${entry.id}]`).join('; ')
  aiSummary.value = `El expediente ${selectedCase.value.id} presenta ${selectedCase.value.connections} conexiones relevantes y una prioridad de revisión de ${selectedCase.value.score}/100. La evidencia disponible registra ${facts}. Estos hallazgos son señales para revisión y no confirman fraude. Se recomienda validar el contexto de los vínculos antes de determinar los siguientes pasos.`
  aiState.value = 'fallback'
}

async function analyzeCase() {
  if (!selectedCase.value || aiState.value === 'loading') return
  aiState.value = 'loading'
  aiSummary.value = ''
  const evidence = selectedCase.value.evidence
    .map((item) => `${item.id} | ${item.title} | ${item.detail} | fuente: ${item.source} | confianza: ${item.confidence}%`)
    .join('\n')
  try {
    const response = await fetch('/api/investigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: selectedCase.value.id, evidence }),
    })
    if (!response.ok) throw new Error('Servicio no disponible')
    const result = await response.json() as { summary?: string; model?: string }
    if (!result.summary?.trim()) throw new Error('Respuesta vacía')
    const availableEvidence = new Set(selectedCase.value.evidence.map((entry) => entry.id))
    const citations = [...result.summary.matchAll(/\[(EV-\d+)\]/g)].map((match) => match[1])
    if (!citations.length || citations.some((citation) => !availableEvidence.has(citation))) {
      throw new Error('La respuesta no contiene referencias verificables')
    }
    aiSummary.value = result.summary.trim()
    aiModel.value = result.model ?? 'OpenRouter'
    aiState.value = 'ready'
    addAudit(`${selectedCase.value.id}: análisis asistido generado`, 'system')
  } catch {
    useDemoSummary()
    showToast('La respuesta no pudo verificarse; se usó un resumen local con evidencia')
  }
}

function nodeColor(node: GraphNode) {
  if (node.id === activeGraphNode.value) return '#E1251B'
  if (node.type === 'person') return '#E1251B'
  if (node.type === 'application') return '#D97706'
  if (node.type === 'device' || node.type === 'phone') return '#5B5B66'
  if (node.type === 'address') return '#0E9F6E'
  return '#6D4AE0'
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
  const baselineCase = seedCases.find((seed) => seed.id === item.id)
  if (!baselineCase) return item.score
  const baseline = baselineCase.score
  const averageEvidence = item.evidence.reduce((sum, entry) => sum + entry.confidence, 0) / Math.max(1, item.evidence.length)
  const dimensions: Record<WeightKey, number> = {
    conectividad: Math.min(100, item.connections * 9 + 10),
    estructura: Math.min(100, item.connections * 7 + (baselineCase.risk === 'Alta' ? 22 : 0)),
    comportamiento: item.evidence.some((entry) => entry.type === 'behavior') ? 75 : baselineCase.risk === 'Baja' ? 25 : 56,
    evidencia: averageEvidence,
    reglas: item.evidence.some((entry) => entry.type === 'rule') ? 91 : baselineCase.risk === 'Baja' ? 29 : 62,
  }
  const delta = (Object.keys(dimensions) as WeightKey[]).reduce(
    (sum, key) => sum + ((nextWeights[key] - initialWeights[key]) * (dimensions[key] - baseline)) / 100,
    0,
  )
  const ruleAdjustment = !nextRuleEnabled && item.evidence.some((entry) => entry.type === 'rule') ? 8 : 0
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
    `Expediente ${item.id} — Plataforma demostrativa Trama`,
    `Solicitante sintético: ${item.applicant}`,
    `Prioridad de investigación: ${item.score}/100 (${item.risk})`,
    `Estado: ${item.status}`,
    '',
    'Evidencias registradas:',
    ...item.evidence.map((entry) => `- ${entry.id}: ${entry.title}. ${entry.detail} Fuente: ${entry.source}. Confianza: ${entry.confidence}%.`),
    '',
    'Nota: Una alerta orienta la revisión y no constituye una conclusión de fraude.',
  ].join('\n')
  const url = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `expediente-${item.id.toLowerCase()}.txt`
  link.click()
  URL.revokeObjectURL(url)
  showToast(`Expediente ${item.id} descargado`)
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
      importMessage.value = `${parsed.length} registros JSON y sus identificadores validados localmente. La carga no modifica los casos de demostración.`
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
      importMessage.value = `${rows.length} filas CSV, campos requeridos e identificadores validados localmente. La carga no modifica los casos de demostración.`
    }
    addAudit(`Archivo ${file.name} validado localmente`, 'system')
  } catch (error) {
    importMessage.value = error instanceof Error ? error.message : 'No se pudo validar el archivo.'
  }
}

function resetDemoData() {
  cases.value = createDemoCases()
  selectedCaseId.value = 'R-2841'
  currentView.value = 'scenarios'
  activeGraphNode.value = ''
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
  if (value.trim()) currentView.value = 'alerts'
})

onMounted(() => {
  window.addEventListener('keydown', globalSearchKey)
  const saved = localStorage.getItem('trama-demo-cases')
  if (saved) {
    try {
      cases.value = JSON.parse(saved) as AlertCase[]
    } catch {
      localStorage.removeItem('trama-demo-cases')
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

watch(cases, (value) => localStorage.setItem('trama-demo-cases', JSON.stringify(value)), { deep: true })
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
          :class="{ 'top-tab-active': currentView === item.id || (currentView === 'case' && item.id === 'alerts') }"
          @click="navigate(item.id)"
        >
          <component :is="item.icon" :size="16" :stroke-width="2" />
          <span>{{ item.label }}</span>
          <span v-if="item.id === 'alerts' && awaitingReviewCases.length" class="tab-count">{{ awaitingReviewCases.length }}</span>
        </button>
      </nav>

      <div class="topbar-actions">
        <div class="global-search" :class="{ 'search-focused': isSearchFocused }">
          <Search :size="15" />
          <input
            id="global-search"
            v-model="searchTerm"
            placeholder="Buscar alertas o personas"
            aria-label="Buscar alertas o personas"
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
            <button v-for="entry in auditLog.slice(0, 4)" :key="entry.id" class="notification-item" @click="showNotifications = false; navigate('alerts')">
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
      <section v-if="currentView === 'scenarios'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> {{ todayLabel }}</div>
            <h1>Redes de riesgo sobre un lienzo abierto</h1>
            <p>Cada escenario abre directamente su red de relaciones. Los datos son sintéticos y las alertas orientan la revisión; no confirman fraude.</p>
          </div>
          <button class="button button-secondary" @click="showImport = true"><Upload :size="15" /> Cargar datos</button>
        </div>

        <div class="scenario-grid">
          <article
            v-for="scenario in scenarios"
            :key="scenario.id"
            class="scenario-card"
            :class="`scenario-${scenario.kind}`"
            tabindex="0"
            role="button"
            :aria-label="`Explorar relaciones del escenario ${scenario.title}`"
            @click="openScenario(scenario.caseId)"
            @keydown.enter="openScenario(scenario.caseId)"
          >
            <div class="scenario-kind">
              <span class="kind-icon"><ShieldAlert v-if="scenario.kind === 'risk'" :size="14" /><AlertTriangle v-else-if="scenario.kind === 'ambiguous'" :size="14" /><UsersRound v-else :size="14" /></span>
              <span>{{ scenario.kind === 'risk' ? 'SEÑAL DE RIESGO' : scenario.kind === 'ambiguous' ? 'CASO AMBIGUO' : 'VÍNCULO LEGÍTIMO' }}</span>
            </div>
            <h3>{{ scenario.title }}</h3>
            <p>{{ scenario.story }}</p>
            <div class="scenario-tags"><span v-for="tag in scenario.tags" :key="tag">{{ tag }}</span></div>
            <div class="scenario-foot">
              <span class="risk-pill" :class="riskClass(cases.find((item) => item.id === scenario.caseId)?.risk ?? 'Baja')">
                {{ cases.find((item) => item.id === scenario.caseId)?.risk }}
              </span>
              <span class="scenario-score">{{ cases.find((item) => item.id === scenario.caseId)?.score }}<small>/100</small></span>
              <span class="scenario-explore">Explorar red <ArrowRight :size="14" /></span>
            </div>
          </article>
        </div>

        <div class="metric-strip" aria-label="Indicadores de riesgo">
          <div class="strip-item"><span>Alertas abiertas</span><strong>{{ openCases.length }}</strong><small>de {{ cases.length }} casos</small></div>
          <div class="strip-item"><span>Prioridad alta</span><strong>{{ highPriorityCases.length }}</strong><small>atención prioritaria</small></div>
          <div class="strip-item"><span>Evidencia verificable</span><strong>{{ Math.round(demoMetrics.verifiedEvidence * 100) }}<small>%</small></strong><small>con fuente y confianza</small></div>
          <div class="strip-item"><span>Tiempo de investigación</span><strong>{{ demoMetrics.investigationMinutes }}<small> min</small></strong><small>estimado en demo</small></div>
        </div>

        <div class="home-lower">
          <section class="activity-block">
            <div class="block-head">
              <h2>Actividad reciente</h2>
              <button class="text-button" @click="navigate('alerts')">Abrir bandeja de alertas <ArrowRight :size="14" /></button>
            </div>
            <div class="activity-list">
              <div v-for="entry in auditLog.slice(0, 4)" :key="entry.id" class="activity-row">
                <span class="activity-icon" :class="`log-${entry.type}`"><Check v-if="entry.type === 'decision'" :size="14" /><Settings2 v-else-if="entry.type === 'config'" :size="14" /><Activity v-else :size="14" /></span>
                <strong>{{ entry.text }}</strong>
                <small>{{ entry.time }}</small>
              </div>
            </div>
          </section>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Prototipo demostrativo. Las métricas se miden sobre escenarios simulados y no representan resultados históricos de Caja Trujillo.</p>
      </section>

      <section v-else-if="currentView === 'explorer'" class="view view-explorer">
        <div class="explorer-head">
          <div class="explorer-title">
            <h1>{{ selectedScenario?.title ?? selectedCase?.applicant }}</h1>
            <p>Selecciona entidades para destacar vínculos; las coincidencias dudosas nunca se fusionan automáticamente.</p>
          </div>
          <div class="explorer-controls">
            <label class="select-control"><FileSearch :size="14" /><select v-model="selectedCaseId" aria-label="Seleccionar caso"><option v-for="item in cases" :key="item.id" :value="item.id">{{ item.id }} · {{ item.applicant }}</option></select><ChevronDown :size="13" /></label>
            <span class="risk-pill" :class="riskClass(selectedCase?.risk ?? 'Baja')">{{ selectedCase?.risk }} · {{ selectedCase?.score }}/100</span>
            <button class="button button-secondary" @click="openCase(selectedCase)"><FileSearch :size="14" /> Abrir expediente</button>
            <button class="icon-button" :class="{ 'panel-toggled': !explorerPanelOpen }" :aria-label="explorerPanelOpen ? 'Ocultar panel de entidades' : 'Mostrar panel de entidades'" @click="explorerPanelOpen = !explorerPanelOpen"><PanelRight :size="16" /></button>
          </div>
        </div>

        <div class="explorer-canvas">
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="`Grafo de relaciones del expediente ${selectedCase?.id}`">
            <g class="graph-edges">
              <line
                v-for="edge in graph.edges"
                :key="`${edge.from}-${edge.to}`"
                :x1="graph.nodes.find((node) => node.id === edge.from)?.x"
                :y1="graph.nodes.find((node) => node.id === edge.from)?.y"
                :x2="graph.nodes.find((node) => node.id === edge.to)?.x"
                :y2="graph.nodes.find((node) => node.id === edge.to)?.y"
                :class="{ 'edge-active': activeGraphNode === edge.from || activeGraphNode === edge.to }"
              />
            </g>
            <g
              v-for="node in graph.nodes"
              :key="node.id"
              class="graph-node"
              :class="{ 'graph-node-selected': activeGraphNode === node.id }"
              role="button"
              tabindex="0"
              :aria-label="`${node.label}, ${node.type}`"
              @click="activeGraphNode = activeGraphNode === node.id ? '' : node.id"
              @keydown.enter="activeGraphNode = activeGraphNode === node.id ? '' : node.id"
            >
              <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 4 : 3.4" :fill="nodeColor(node)" />
              <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 5.8 : 5.2" class="graph-node-ring" />
              <text :x="node.x" :y="node.y + (node.y < 45 ? -7 : 9)" text-anchor="middle">{{ node.label }}</text>
            </g>
          </svg>

          <div v-if="graphNode" class="graph-selection">
            <span class="selection-dot" :style="{ background: nodeColor(graphNode) }"></span>
            <strong>{{ graphNode.label }}</strong>
            <small>{{ graphNode.type }}</small>
            <button class="icon-button small" aria-label="Quitar selección" @click="activeGraphNode = ''"><X :size="13" /></button>
          </div>

          <div class="explorer-legend">
            <span><i class="legend-person"></i>Persona</span>
            <span><i class="legend-application"></i>Solicitud</span>
            <span><i class="legend-contact"></i>Contacto</span>
            <span><i class="legend-address"></i>Dirección</span>
          </div>

          <aside v-if="explorerPanelOpen" class="explorer-panel">
            <div class="panel-head">
              <h2>Entidades y evidencia</h2>
              <button class="icon-button small" aria-label="Ocultar panel" @click="explorerPanelOpen = false"><X :size="14" /></button>
            </div>
            <div class="entity-rows">
              <button
                v-for="node in graph.nodes"
                :key="node.id"
                class="entity-row"
                :class="{ 'entity-selected': activeGraphNode === node.id }"
                @click="activeGraphNode = activeGraphNode === node.id ? '' : node.id"
              >
                <span class="entity-dot" :style="{ background: nodeColor(node) }"></span>
                <span class="entity-name"><strong>{{ node.label }}</strong><small>{{ node.type }}</small></span>
              </button>
            </div>
            <div class="mini-evidence">
              <span class="mini-evidence-label">EVIDENCIA DEL CASO</span>
              <button v-for="entry in selectedCase?.evidence" :key="entry.id" class="mini-evidence-row" @click="openCase(selectedCase)">
                <span class="evidence-id">{{ entry.id }}</span>
                <strong>{{ entry.title }}</strong>
                <small>{{ entry.confidence }}%</small>
              </button>
            </div>
          </aside>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Grafo local con relaciones sintéticas y confianza explícita. Una coincidencia no demuestra una conducta indebida.</p>
      </section>

      <section v-else-if="currentView === 'alerts'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> COLA DE INVESTIGACIÓN</div>
            <h1>Alertas</h1>
            <p>Revisa las señales, contrasta el contexto y registra una decisión.</p>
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
            <thead><tr><th>Solicitante / expediente</th><th>Patrón detectado</th><th>Zona</th><th>Prioridad</th><th>Estado</th><th aria-label="Abrir caso"></th></tr></thead>
            <tbody>
              <tr v-for="item in filteredCases" :key="item.id" @click="openCase(item)">
                <td><span class="table-person"><span class="person-dot" :class="riskClass(item.risk)"><UserRound :size="16" /></span><span><strong>{{ item.applicant }}</strong><small>{{ item.id }} · {{ item.created }}</small></span></span></td>
                <td><span class="pattern-title">{{ item.type }}</span><small class="pattern-sub">{{ item.connections }} relaciones</small></td>
                <td>{{ item.district }}</td>
                <td><span class="risk-score"><strong>{{ item.score }}</strong><span class="risk-pill" :class="riskClass(item.risk)">{{ item.risk }}</span></span></td>
                <td><span class="status-pill" :class="statusClass(item.status)"><span></span>{{ item.status }}</span></td>
                <td><ChevronDown :size="16" class="row-chevron" /></td>
              </tr>
              <tr v-if="filteredCases.length === 0"><td colspan="6" class="empty-table"><FileSearch :size="22" /><strong>No hay alertas que coincidan</strong><span>Prueba con otro nombre o cambia los filtros.</span></td></tr>
            </tbody>
          </table>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Una prioridad alta indica atención prioritaria, no fraude confirmado.</p>
      </section>

      <section v-else-if="currentView === 'case'" class="view view-case">
        <div class="view-head case-head">
          <div>
            <button class="back-link" @click="navigate('alerts')"><ChevronLeft :size="15" /> Alertas</button>
            <div class="case-title-line">
              <h1>{{ selectedCase?.applicant }}</h1>
              <span class="status-pill" :class="statusClass(selectedCase?.status ?? 'Pendiente')"><span></span>{{ selectedCase?.status }}</span>
            </div>
            <p class="case-sub">{{ selectedCase?.id }} · {{ selectedCase?.product }} · {{ selectedCase?.district }} · detectada {{ selectedCase?.created }}</p>
          </div>
          <div class="head-actions">
            <button class="button button-secondary" @click="downloadReport"><Download :size="15" /> Exportar</button>
            <button class="icon-button" aria-label="Más acciones" @click="showToast('Expediente sintético · las acciones quedan registradas en el historial')"><MoreHorizontal :size="17" /></button>
          </div>
        </div>

        <div class="case-score-strip">
          <div class="score-main">
            <span class="score-gauge" :class="riskClass(selectedCase?.risk ?? 'Baja')"><strong>{{ selectedCase?.score }}</strong><small>/100</small></span>
            <span class="score-copy"><strong>Prioridad de investigación</strong><small>Señal para revisión humana, no probabilidad de fraude.</small></span>
          </div>
          <span class="risk-pill" :class="riskClass(selectedCase?.risk ?? 'Baja')">{{ selectedCase?.risk }} prioridad</span>
        </div>

        <div class="case-grid">
          <div class="case-main">
            <section class="panel">
              <div class="panel-head">
                <div><h2>Conexiones del expediente</h2><p>{{ graph.nodes.length }} entidades · {{ graph.edges.length }} relaciones</p></div>
                <button class="button button-tertiary" @click="openScenario(selectedCase?.id ?? 'R-2841')"><Network :size="14" /> Lienzo completo</button>
              </div>
              <div class="graph-canvas-compact">
                <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="`Grafo del expediente ${selectedCase?.id}`">
                  <g class="graph-edges">
                    <line
                      v-for="edge in graph.edges"
                      :key="`${edge.from}-${edge.to}`"
                      :x1="graph.nodes.find((node) => node.id === edge.from)?.x"
                      :y1="graph.nodes.find((node) => node.id === edge.from)?.y"
                      :x2="graph.nodes.find((node) => node.id === edge.to)?.x"
                      :y2="graph.nodes.find((node) => node.id === edge.to)?.y"
                      :class="{ 'edge-active': activeGraphNode === edge.from || activeGraphNode === edge.to }"
                    />
                  </g>
                  <g
                    v-for="node in graph.nodes"
                    :key="node.id"
                    class="graph-node"
                    :class="{ 'graph-node-selected': activeGraphNode === node.id }"
                    role="button"
                    tabindex="0"
                    :aria-label="`${node.label}, ${node.type}`"
                    @click="activeGraphNode = activeGraphNode === node.id ? '' : node.id"
                    @keydown.enter="activeGraphNode = activeGraphNode === node.id ? '' : node.id"
                  >
                    <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 4 : 3.4" :fill="nodeColor(node)" />
                    <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 5.8 : 5.2" class="graph-node-ring" />
                    <text :x="node.x" :y="node.y + (node.y < 45 ? -7 : 9)" text-anchor="middle">{{ node.label }}</text>
                  </g>
                </svg>
                <div v-if="graphNode" class="graph-selection"><span class="selection-dot" :style="{ background: nodeColor(graphNode) }"></span><strong>{{ graphNode.label }}</strong><small>{{ graphNode.type }}</small><button class="icon-button small" aria-label="Quitar selección" @click="activeGraphNode = ''"><X :size="13" /></button></div>
                <div class="explorer-legend"><span><i class="legend-person"></i>Persona</span><span><i class="legend-application"></i>Solicitud</span><span><i class="legend-contact"></i>Contacto</span><span><i class="legend-address"></i>Dirección</span></div>
              </div>
              <div class="graph-caption"><Fingerprint :size="14" /><span>Selecciona un nodo para revisar la entidad. El nivel de confianza indica la calidad del vínculo.</span></div>
            </section>

            <section class="panel">
              <div class="panel-head evidence-head">
                <div><h2>Evidencia que explica la alerta</h2><p>Datos trazables, fuentes y confianza del vínculo</p></div>
                <span class="mono-tag">{{ selectedCase?.evidence.length }} evidencias</span>
              </div>
              <div class="evidence-list">
                <article v-for="entry in selectedCase?.evidence" :key="entry.id" class="evidence-item">
                  <div class="evidence-marker" :class="`evidence-${entry.type}`">
                    <Network v-if="entry.type === 'network'" :size="16" /><Activity v-else-if="entry.type === 'behavior'" :size="16" /><ShieldAlert v-else-if="entry.type === 'rule'" :size="16" /><UsersRound v-else :size="16" />
                  </div>
                  <div class="evidence-content">
                    <div class="evidence-title-line"><strong>{{ entry.title }}</strong><span class="evidence-id">{{ entry.id }}</span></div>
                    <p>{{ entry.detail }}</p>
                    <div class="evidence-meta"><span><Database :size="13" /> {{ entry.source }}</span><span><Clock3 :size="13" /> {{ entry.age }}</span></div>
                  </div>
                  <div class="confidence"><strong>{{ entry.confidence }}<small>%</small></strong><span>confianza</span></div>
                </article>
              </div>
            </section>
          </div>

          <div class="case-aside">
            <section class="panel">
              <div class="panel-head"><div><h2>Factores de prioridad</h2><p>Configuración demostrativa v{{ configVersion }}</p></div><button class="icon-button small" aria-label="Información de factores" @click="showToast('Puntaje de priorización configurable; no equivale a probabilidad de culpabilidad.')"><CircleHelp :size="15" /></button></div>
              <div class="factor-list">
                <div v-for="factor in [
                  { label: 'Conectividad', value: Math.min(100, (selectedCase?.score ?? 0) + 2), weight: `${weights.conectividad}%`, color: 'red' },
                  { label: 'Estructura de red', value: Math.max(20, (selectedCase?.score ?? 0) - 9), weight: `${weights.estructura}%`, color: 'amber' },
                  { label: 'Comportamiento', value: Math.max(18, (selectedCase?.score ?? 0) - 4), weight: `${weights.comportamiento}%`, color: 'purple' },
                  { label: 'Consistencia de evidencia', value: selectedCase?.evidence[0]?.confidence ?? 60, weight: `${weights.evidencia}%`, color: 'green' },
                  { label: 'Reglas de riesgo', value: selectedCase?.evidence.some((entry) => entry.type === 'rule') ? 88 : Math.max(16, (selectedCase?.score ?? 0) - 16), weight: `${weights.reglas}%`, color: 'blue' },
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
                <div class="citation-note"><FileCheck2 :size="13" /> Contrasta las referencias con las evidencias del expediente antes de actuar.</div>
                <small v-if="aiModel" class="ai-model">Modelo: {{ aiModel }}</small>
              </div>
              <div v-else class="assistant-empty"><p>Prepara un resumen breve a partir de la evidencia registrada y sus fuentes.</p><span>Sin acceso al modelo, se usa una explicación local determinista.</span></div>
              <button class="button button-ai" :disabled="aiState === 'loading'" @click="analyzeCase">
                <LoaderCircle v-if="aiState === 'loading'" :size="15" class="spin" /><Sparkles v-else :size="15" />
                {{ aiState === 'loading' ? 'Preparando análisis…' : aiSummary ? 'Generar de nuevo' : 'Preparar resumen de investigación' }}
              </button>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Revisión del especialista</h2><p>La decisión final siempre es humana</p></div><UserRound :size="17" class="muted-icon" /></div>
              <div class="decision-callout"><Shield :size="15" /><span>Las relaciones son señales para investigar, no conclusiones de fraude.</span></div>
              <div class="decision-actions">
                <button class="button button-secondary" @click="decide('Relevante', 'marcada como relevante')"><Check :size="15" /> Marcar relevante</button>
                <button class="button button-secondary" @click="decide('En revisión', 'información adicional solicitada')"><FileSearch :size="15" /> Solicitar información</button>
                <button class="button button-secondary" @click="decide('Escalada', 'escalada para revisión')"><ArrowUpRight :size="15" /> Escalar</button>
                <button class="button button-quiet" @click="decide('Descartada', 'descartada por el especialista')"><X :size="15" /> Descartar alerta</button>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Historial de revisión</h2><p>Acciones registradas en esta demostración</p></div><span class="mono-tag">{{ auditLog.filter((entry) => entry.text.includes(selectedCase?.id ?? '')).length }} eventos</span></div>
              <div class="case-history-list">
                <div v-for="entry in auditLog.filter((item) => item.text.includes(selectedCase?.id ?? '')).slice(0, 4)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
                <div v-if="!auditLog.some((entry) => entry.text.includes(selectedCase?.id ?? ''))" class="history-empty">Aún no hay decisiones registradas para este expediente.</div>
              </div>
            </section>
          </div>
        </div>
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
          <div class="panel-head"><div><h2>Casos parecidos, decisiones distintas</h2><p>El contexto ayuda a reducir alertas basadas solo en coincidencias.</p></div><span class="mono-tag"><Fingerprint :size="13" /> PRUEBA CONTRASTIVA</span></div>
          <div class="contrast-cases">
            <article class="contrast-case contrast-alert">
              <div class="contrast-top"><span class="contrast-icon"><ShieldAlert :size="17" /></span><span class="status-pill status-pending"><span></span>Revisar</span></div>
              <h3>Dispositivo compartido, alta recurrencia</h3>
              <p>Cuatro solicitudes usan el mismo dispositivo en 36 horas y comparten un contacto no declarado.</p>
              <div class="contrast-tags"><span>4 solicitudes</span><span>36 h</span><span>2 señales adicionales</span></div>
              <button class="contrast-open" @click="openCaseById('R-2841')">Ver evidencia del caso <ArrowRight :size="14" /></button>
            </article>
            <div class="contrast-divider"><span>VS</span></div>
            <article class="contrast-case contrast-legitimate">
              <div class="contrast-top"><span class="contrast-icon contrast-icon-green"><UsersRound :size="17" /></span><span class="status-pill status-relevant"><span></span>Vínculo contextualizado</span></div>
              <h3>Dirección compartida, vínculo declarado</h3>
              <p>Dos solicitudes comparten domicilio, declaran parentesco y usan dispositivos distintos.</p>
              <div class="contrast-tags"><span>Vínculo declarado</span><span>Dispositivos distintos</span><span>4 meses</span></div>
              <button class="contrast-open" @click="openCaseById('R-2836')">Ver evidencia del caso <ArrowRight :size="14" /></button>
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
        :class="{ 'mobile-tab-active': currentView === item.id || (currentView === 'case' && item.id === 'alerts') }"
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
        <p>Selecciona un CSV o JSON para revisar su estructura. El archivo no se envía a ningún servicio externo ni cambia el dataset de demostración.</p>
        <div class="import-dropzone"><Database :size="22" /><strong>CSV o JSON</strong><span>Se procesa únicamente en este navegador</span><button class="button button-secondary" @click="triggerImport"><Upload :size="14" /> Seleccionar archivo</button></div>
        <div v-if="importMessage" class="import-result" :class="{ 'import-error': /faltan|no compatible|error|debe|duplicad|comillas|vacíos/i.test(importMessage) }"><Check v-if="!/faltan|no compatible|error|debe|duplicad|comillas|vacíos/i.test(importMessage)" :size="14" /><AlertTriangle v-else :size="14" />{{ importMessage }}</div>
        <div class="modal-footer"><span><Shield :size="13" /> No se utilizan datos reales de clientes</span><button class="button button-primary" @click="showImport = false">Listo</button></div>
      </section>
    </div>

    <div v-if="toastMessage" class="toast-message" role="status"><Check :size="15" /> {{ toastMessage }}</div>
  </div>
</template>
