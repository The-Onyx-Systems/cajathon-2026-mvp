<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Bell, Check, CheckCheck, ChevronDown, ChevronLeft,
  CircleAlert, CircleHelp, Clock3, Command, Compass, Cpu, Database, Download, FileCheck2, FileSearch, Filter,
  FolderKanban, Fingerprint, GitBranch, LoaderCircle, Maximize2, Minimize2, MoreHorizontal, Network, Pause,
  Play, Plus, RotateCcw, Search, Settings2, Shield, ShieldAlert, ShieldCheck, SkipForward, SlidersHorizontal,
  Sparkles, Upload, UserRound, UsersRound, X, Zap,
} from '@lucide/vue'
import type { Component } from 'vue'
import GraphCanvas, { type CanvasCluster } from './components/GraphCanvas.vue'
import DetailPanel, { type EntityDetail, type PanelCaseChip, type RelationDetail } from './components/DetailPanel.vue'
import { entityIcons, entityTypeLabels } from './icons'
import {
  baselineScores, buildSimulationCase, createDemoCases, demoMetrics, demoValidationCounts, entities,
  formatDateTime, initialWeights, relations, simulationCaseId, simulationEntities, simulationRelations,
  simulationSteps,
  type AlertCase, type CaseStatus, type Entity, type Evidence, type Relation, type RiskLevel, type SimStep, type SimStepKind,
} from './data'

type ViewName = 'global' | 'cases' | 'case' | 'alerts' | 'live' | 'validation' | 'settings'
type SettingsSection = 'criterios' | 'reglas' | 'agentes' | 'gobernanza'
type WeightKey = keyof typeof initialWeights

interface AuditEntry {
  id: string
  text: string
  time: string
  type: 'decision' | 'system' | 'config'
}

interface SimLogEntry {
  id: number
  step: SimStep
}

const navItems: { id: Exclude<ViewName, 'case'>; label: string; short: string; icon: typeof FolderKanban }[] = [
  { id: 'global', label: 'Red global', short: 'Red', icon: Network },
  { id: 'cases', label: 'Casos', short: 'Casos', icon: FolderKanban },
  { id: 'alerts', label: 'Alertas', short: 'Alertas', icon: ShieldAlert },
  { id: 'live', label: 'En vivo', short: 'En vivo', icon: Zap },
  { id: 'validation', label: 'Validación', short: 'Validación', icon: Activity },
  { id: 'settings', label: 'Configuración', short: 'Ajustes', icon: SlidersHorizontal },
]

const agentIcons: Record<SimStepKind, Component> = {
  ingesta: Database,
  explorador: Compass,
  analista: Activity,
  verificador: CheckCheck,
  reglas: ShieldAlert,
  alerta: AlertTriangle,
  investigador: FileSearch,
  auditor: ShieldCheck,
  sistema: Cpu,
}

const agentLabels: Record<SimStepKind, string> = {
  ingesta: 'Ingesta y normalización',
  explorador: 'Agente explorador',
  analista: 'Agente analista',
  verificador: 'Agente verificador',
  reglas: 'Motor de reglas',
  alerta: 'Motor de alertas',
  investigador: 'Agente investigador',
  auditor: 'Agente auditor',
  sistema: 'Plataforma',
}

const weightLabels: Record<WeightKey, string> = {
  conectividad: 'Conectividad',
  estructura: 'Estructura de red',
  comportamiento: 'Comportamiento',
  evidencia: 'Consistencia de evidencia',
  reglas: 'Reglas de riesgo',
}

const detectionRules = [
  { id: 'R-04', name: 'Contacto compartido no declarado', detail: 'Se activa cuando 3 o más entidades comparten un contacto sin vínculo declarado entre ellas.', severity: 'Alta' as RiskLevel, version: '1.3' },
  { id: 'R-05', name: 'Secuencia temporal de solicitudes', detail: 'Solicitudes del mismo producto registradas en una ventana menor a 24 horas entre entidades conectadas.', severity: 'Media' as RiskLevel, version: '1.3' },
  { id: 'R-06', name: 'Similitud de montos', detail: 'Montos con variación menor al 3 % entre entidades conectadas dentro de una ventana de 5 días.', severity: 'Media' as RiskLevel, version: '1.2' },
]

const agentCatalog: { id: string; name: string; icon: Component; description: string; tools: string }[] = [
  { id: 'explorador', name: 'Agente explorador', icon: Compass, description: 'Consulta la red y localiza conexiones relevantes alrededor de solicitudes y entidades.', tools: 'Consultas de grafo y búsqueda de entidades' },
  { id: 'analista', name: 'Agente analista', icon: Activity, description: 'Interpreta patrones, consolida indicadores de riesgo y estima la prioridad de investigación.', tools: 'Métricas de red y series temporales' },
  { id: 'verificador', name: 'Agente verificador', icon: CheckCheck, description: 'Comprueba que cada afirmación tenga respaldo en registros y señala información faltante o contradictoria.', tools: 'Verificación de fuentes y confianza' },
  { id: 'investigador', name: 'Agente investigador', icon: FileSearch, description: 'Prepara el expediente preliminar del caso y propone preguntas para la revisión del especialista.', tools: 'Organización de evidencia' },
  { id: 'auditor', name: 'Agente auditor', icon: ShieldCheck, description: 'Verifica que el proceso respete permisos, parámetros vigentes y requisitos de trazabilidad.', tools: 'Registro de acciones y permisos' },
]

const governanceRoles = [
  { role: 'Analista de riesgo', permissions: ['Revisar casos', 'Registrar decisiones', 'Solicitar información'], session: 'AR-01 · sesión demo' },
  { role: 'Supervisor', permissions: ['Aprobar configuraciones', 'Cambiar umbrales', 'Escalar casos'], session: 'SP-01 · aprobación simulada' },
  { role: 'Auditor', permissions: ['Consultar auditoría', 'Exportar registros'], session: 'AU-01 · solo lectura' },
]

const severityRank: Record<RiskLevel, number> = { Alta: 3, Media: 2, Baja: 1 }

// ---------- Estado base ----------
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
const flashEvidenceId = ref('')
const visibleCaseCount = ref(24)
const visibleAlertCount = ref(40)
const caseCanvasExpanded = ref(false)
const globalExpanded = ref(false)

// Red combinada: dataset estático + entidades de la simulación en vivo
const simEntities = ref<Entity[]>([])
const simRelations = ref<Relation[]>([])
const networkEntities = computed(() => [...entities, ...simEntities.value])
const networkRelations = computed(() => [...relations, ...simRelations.value])
const entitiesById = computed(() => Object.fromEntries(networkEntities.value.map((entity) => [entity.id, entity])) as Record<string, Entity>)
const relationsById = computed(() => Object.fromEntries(networkRelations.value.map((relation) => [relation.id, relation])) as Record<string, Relation>)

const selectedCase = computed(() => cases.value.find((item) => item.id === selectedCaseId.value) ?? cases.value[0])
const openCases = computed(() => cases.value.filter((item) => !['Descartada', 'Relevante'].includes(item.status)))
const awaitingReviewCases = computed(() => cases.value.filter((item) => ['Pendiente', 'En revisión'].includes(item.status)))
const highPriorityCases = computed(() => cases.value.filter((item) => item.risk === 'Alta'))
const hasHighAlert = computed(() => cases.value.some((item) => item.risk === 'Alta' && item.status === 'Pendiente'))

const caseEntities = computed<Entity[]>(() => {
  const item = selectedCase.value
  return item.entityIds.map((id) => entitiesById.value[id]).filter((entity): entity is Entity => Boolean(entity))
})
const caseRelations = computed(() => {
  const item = selectedCase.value
  return networkRelations.value.filter((relation) => item.relationIds.includes(relation.id))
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

// Clusters: un cluster por caso + el portafolio general
const networkClusters = computed<CanvasCluster[]>(() => {
  const list: CanvasCluster[] = cases.value.map((item) => ({
    id: item.id,
    label: `${item.id} · ${item.pattern}`,
    entityIds: item.entityIds,
    tone: item.risk === 'Alta' ? 'alta' : item.risk === 'Media' ? 'media' : 'baja',
  }))
  const inCases = new Set(cases.value.flatMap((item) => item.entityIds))
  const background = networkEntities.value.filter((entity) => !inCases.has(entity.id)).map((entity) => entity.id)
  if (background.length) list.push({ id: 'general', label: 'Portafolio general', entityIds: background, tone: 'neutral' })
  return list
})
const clusterOfEntity = computed(() => {
  const map: Record<string, string> = {}
  networkClusters.value.forEach((cluster) => cluster.entityIds.forEach((id) => {
    if (!map[id]) map[id] = cluster.id
  }))
  return map
})
const crossGroupEdges = computed(() => networkRelations.value.filter((relation) => {
  const from = clusterOfEntity.value[relation.from]
  const to = clusterOfEntity.value[relation.to]
  return Boolean(from && to && from !== to)
}))

// Severidad de alertas por entidad y relación (para insignias en el grafo)
const entityAlertSeverity = computed(() => {
  const map: Record<string, RiskLevel> = {}
  cases.value.forEach((item) => item.alerts.forEach((alert) => alert.relationIds.forEach((relationId) => {
    const relation = relationsById.value[relationId]
    if (!relation) return
    ;[relation.from, relation.to].forEach((id) => {
      if (!map[id] || severityRank[alert.severity] > severityRank[map[id]]) map[id] = alert.severity
    })
  })))
  return map
})
const relationAlertSeverity = computed(() => {
  const map: Record<string, RiskLevel> = {}
  cases.value.forEach((item) => item.alerts.forEach((alert) => alert.relationIds.forEach((relationId) => {
    if (!map[relationId] || severityRank[alert.severity] > severityRank[map[relationId]]) map[relationId] = alert.severity
  })))
  return map
})

const caseEntitySeverities = computed(() => {
  const map: Record<string, RiskLevel> = {}
  selectedCase.value?.alerts.forEach((alert) => alert.relationIds.forEach((relationId) => {
    const relation = relationsById.value[relationId]
    if (!relation) return
    ;[relation.from, relation.to].forEach((id) => {
      if (!map[id] || severityRank[alert.severity] > severityRank[map[id]]) map[id] = alert.severity
    })
  }))
  return map
})

const caseRelationSeverities = computed(() => {
  const map: Record<string, RiskLevel> = {}
  selectedCase.value?.alerts.forEach((alert) => alert.relationIds.forEach((relationId) => {
    if (!map[relationId] || severityRank[alert.severity] > severityRank[map[relationId]]) map[relationId] = alert.severity
  }))
  return map
})
const alertsBySeverity = computed(() => ({
  Alta: allAlerts.value.filter((alert) => alert.severity === 'Alta').length,
  Media: allAlerts.value.filter((alert) => alert.severity === 'Media').length,
  Baja: allAlerts.value.filter((alert) => alert.severity === 'Baja').length,
}))

const filteredCases = computed(() => {
  const needle = searchTerm.value.trim().toLocaleLowerCase('es')
  return cases.value.filter((item) => {
    const clientNames = caseClients(item).map((client) => client.label).join(' ')
    const district = caseDistrict(item)
    const haystack = `${item.id} ${clientNames} ${district} ${item.pattern}`.toLocaleLowerCase('es')
    const matchesText = !needle || haystack.includes(needle)
    const matchesRisk = riskFilter.value === 'Todas' || item.risk === riskFilter.value
    const matchesStatus = statusFilter.value === 'Todos' || item.status === statusFilter.value
    return matchesText && matchesRisk && matchesStatus
  })
})
const pagedCases = computed(() => filteredCases.value.slice(0, visibleCaseCount.value))

const allAlerts = computed(() => cases.value
  .flatMap((item) => item.alerts.map((alert) => ({ ...alert, caseId: item.id, casePattern: item.pattern, caseStatus: item.status })))
  .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt)))
const pagedAlerts = computed(() => allAlerts.value.slice(0, visibleAlertCount.value))

const entitySearchResults = computed(() => {
  const needle = entityQuery.value.trim().toLocaleLowerCase('es')
  if (!needle) return []
  return networkEntities.value
    .filter((entity) => entity.label.toLocaleLowerCase('es').includes(needle))
    .slice(0, 7)
})

function caseChip(item: AlertCase): PanelCaseChip {
  return { id: item.id, pattern: item.pattern, status: item.status, risk: item.risk }
}

const detail = computed<{ mode: 'entity'; data: EntityDetail } | { mode: 'relation'; data: RelationDetail } | null>(() => {
  if (panelRelationId.value) {
    const relation = relationsById.value[panelRelationId.value]
    if (!relation) return null
    const from = entitiesById.value[relation.from]
    const to = entitiesById.value[relation.to]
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
    return { mode: 'relation', data: { relation, from, to, cases: containingCases.map(caseChip), evidence: deduplicatedEvidence } }
  }
  if (panelEntityId.value) {
    const entity = entitiesById.value[panelEntityId.value]
    if (!entity) return null
    const rows = networkRelations.value
      .filter((relation) => relation.from === entity.id || relation.to === entity.id)
      .map((relation) => {
        const outgoing = relation.from === entity.id
        const otherId = outgoing ? relation.to : relation.from
        const other = entitiesById.value[otherId]
        return { relation, otherId, otherLabel: other?.label ?? otherId, otherType: other?.type ?? 'persona', outgoing }
      })
    const linkedCases = cases.value.filter((item) => item.entityIds.includes(entity.id))
    return { mode: 'entity', data: { entity, relations: rows, cases: linkedCases.map(caseChip) } }
  }
  return null
})

// ---------- Configuración ----------
const weights = ref({ ...initialWeights })
const savedWeights = ref({ ...initialWeights })
const riskThreshold = ref(80)
const savedThreshold = ref(80)
const ruleEnabled = ref(true)
const r5Enabled = ref(true)
const r6Enabled = ref(true)
const agentStates = ref<Record<string, boolean>>({ explorador: true, analista: true, verificador: true, investigador: true, auditor: true })
const configVersion = ref(1)
const configJustification = ref('')
const supervisorApproval = ref(false)
const settingsSection = ref<SettingsSection>('criterios')
const importInput = ref<HTMLInputElement>()
const showImport = ref(false)
const importMessage = ref('')
const auditLog = ref<AuditEntry[]>([
  { id: 'a1', text: 'Se generaron 8 alertas sobre la red global sintética', time: 'Hoy, 10:05', type: 'system' },
  { id: 'a2', text: 'R-2836 marcada como relevante tras revisión', time: 'Hoy, 09:18', type: 'decision' },
  { id: 'a3', text: 'Reglas de riesgo v1.3 ejecutadas', time: 'Hoy, 08:55', type: 'config' },
])

const totalWeight = computed(() => Object.values(weights.value).reduce((sum, item) => sum + item, 0))
const configurationChanged = computed(() =>
  JSON.stringify(weights.value) !== JSON.stringify(savedWeights.value)
  || riskThreshold.value !== savedThreshold.value,
)
const thresholdValid = computed(() => riskThreshold.value >= 40 && riskThreshold.value <= 95)
const configurationPreview = computed(() => cases.value.map((item) => {
  const score = calculateScore(item, weights.value, ruleEnabled.value)
  return { id: item.id, score, risk: (score >= riskThreshold.value ? 'Alta' : score >= 45 ? 'Media' : 'Baja') as RiskLevel }
}))
const previewHighCount = computed(() => configurationPreview.value.filter((item) => item.risk === 'Alta').length)
const changedScoreCount = computed(() => configurationPreview.value.filter((preview) => preview.score !== cases.value.find((item) => item.id === preview.id)?.score).length)

// ---------- Simulación en vivo ----------
const simStatus = ref<'idle' | 'running' | 'paused' | 'done'>('idle')
const simStepIndex = ref(0)
const simSpeed = ref(1)
const simLog = ref<SimLogEntry[]>([])
let simTimer = 0
const simulationCaseExists = computed(() => cases.value.some((item) => item.id === simulationCaseId))

// ---------- Validación ----------
const validationThreshold = ref(80)
const baselineVersionMetrics = { precision: 0.78, recall: 0.72, f1: 0.75, falsePositiveRate: 0.18 }
const calibration = computed(() => {
  const threshold = validationThreshold.value
  return {
    alta: cases.value.filter((item) => item.score >= threshold).length,
    media: cases.value.filter((item) => item.score >= 45 && item.score < threshold).length,
    baja: cases.value.filter((item) => item.score < 45).length,
  }
})

// ---------- Utilidades ----------
function caseClients(item: AlertCase): Entity[] {
  return item.clientIds.map((id) => entitiesById.value[id]).filter((entity): entity is Entity => Boolean(entity))
}

function caseDistrict(item: AlertCase) {
  return caseClients(item)[0]?.attributes.find((attribute) => attribute.label === 'Distrito')?.value ?? '—'
}

function caseClientsLabel(item: AlertCase) {
  const clients = caseClients(item)
  if (!clients.length) return '—'
  return clients.length > 1 ? `${clients[0].label} +${clients.length - 1}` : clients[0].label
}

function caseDetectedAt(item: AlertCase) {
  return item.alerts.map((alert) => alert.detectedAt).sort((a, b) => b.localeCompare(a))[0] ?? ''
}

function clientEvidenceCount(item: AlertCase, clientId: string) {
  const clientRelations = new Set(item.relationIds.filter((relationId) => {
    const relation = relationsById.value[relationId]
    return relation?.from === clientId || relation?.to === clientId
  }))
  return item.evidence.filter((entry) => entry.relationIds.some((relationId) => clientRelations.has(relationId))).length
}

function clientRelationCount(item: AlertCase, clientId: string) {
  return item.relationIds.filter((relationId) => {
    const relation = relationsById.value[relationId]
    return relation?.from === clientId || relation?.to === clientId
  }).length
}

function relationChip(relationId: string) {
  const relation = relationsById.value[relationId]
  if (!relation) return relationId
  const from = entitiesById.value[relation.from]?.label ?? relation.from
  const to = entitiesById.value[relation.to]?.label ?? relation.to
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

function scrollToEvidence(id: string) {
  document.getElementById(`ev-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  flashEvidenceId.value = id
  window.setTimeout(() => (flashEvidenceId.value = ''), 1600)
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
  aiSummary.value = `El caso ${item.id} involucra a ${caseClients(item).map((client) => client.label).join(', ')} y presenta ${item.relationIds.length} relaciones relevantes con prioridad de revisión de ${item.score}/100. La evidencia disponible registra ${facts}. Estos hallazgos son señales para revisión y no confirman fraude. Se recomienda validar el contexto de los vínculos antes de determinar los siguientes pasos.`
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

function persistOperationalConfig() {
  localStorage.setItem('trama-config', JSON.stringify({
    weights: savedWeights.value,
    threshold: savedThreshold.value,
    ruleEnabled: ruleEnabled.value,
    r5Enabled: r5Enabled.value,
    r6Enabled: r6Enabled.value,
    agents: agentStates.value,
    version: configVersion.value,
  }))
}

function saveConfiguration() {
  if (totalWeight.value !== 100) {
    showToast('Las ponderaciones deben sumar 100 %')
    return
  }
  if (!thresholdValid.value || configJustification.value.trim().length < 8 || !supervisorApproval.value) return
  savedWeights.value = { ...weights.value }
  savedThreshold.value = riskThreshold.value
  cases.value.forEach((item) => {
    item.score = calculateScore(item, savedWeights.value, ruleEnabled.value)
    item.risk = item.score >= savedThreshold.value ? 'Alta' : item.score >= 45 ? 'Media' : 'Baja'
  })
  configVersion.value += 1
  persistOperationalConfig()
  addAudit(`Configuración v${configVersion.value} guardada: ${configJustification.value.trim()}`, 'config')
  configJustification.value = ''
  supervisorApproval.value = false
  showToast(`Configuración v${configVersion.value} guardada`)
}

function resetConfiguration() {
  weights.value = { ...savedWeights.value }
  riskThreshold.value = savedThreshold.value
  configJustification.value = ''
  supervisorApproval.value = false
  showToast('Se descartaron los cambios sin guardar')
}

function toggleRule(ruleId: string, next: boolean) {
  if (ruleId === 'R-04') ruleEnabled.value = next
  else if (ruleId === 'R-05') r5Enabled.value = next
  else if (ruleId === 'R-06') r6Enabled.value = next
  addAudit(`Regla ${ruleId} ${next ? 'activada' : 'desactivada'} (control operativo)`, 'config')
  showToast(`Regla ${ruleId} ${next ? 'activada' : 'desactivada'}`)
  persistOperationalConfig()
}

function ruleState(ruleId: string) {
  if (ruleId === 'R-04') return ruleEnabled.value
  if (ruleId === 'R-05') return r5Enabled.value
  return r6Enabled.value
}

function toggleAgent(agentId: string, next: boolean) {
  agentStates.value = { ...agentStates.value, [agentId]: next }
  addAudit(`Agente ${agentId} ${next ? 'activado' : 'desactivado'} (permisos de solo lectura mantenidos)`, 'config')
  showToast(`Agente ${agentId} ${next ? 'activado' : 'desactivado'}`)
  persistOperationalConfig()
}

function downloadReport() {
  const item = selectedCase.value
  const report = [
    `Caso ${item.id} — Plataforma demostrativa Trama`,
    `Clientes sintéticos: ${caseClients(item).map((client) => client.label).join(', ')}`,
    `Zona: ${caseDistrict(item)} · Producto: ${item.product}`,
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

function downloadAudit() {
  const report = auditLog.value.map((entry) => `[${entry.time}] ${entry.type} · ${entry.text}`).join('\n')
  const url = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'auditoria-trama.txt'
  link.click()
  URL.revokeObjectURL(url)
  showToast('Registro de auditoría descargado')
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
  resetSimulation(true)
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

// ---------- Simulación ----------
function runSimStep(index: number) {
  const step = simulationSteps[index]
  if (!step) {
    simStatus.value = 'done'
    return
  }
  step.entityIds?.forEach((id) => {
    const entity = simulationEntities.find((item) => item.id === id)
    if (entity && !simEntities.value.some((item) => item.id === id)) simEntities.value.push(entity)
  })
  step.relationIds?.forEach((id) => {
    const relation = simulationRelations.find((item) => item.id === id)
    if (relation && !simRelations.value.some((item) => item.id === id)) simRelations.value.push(relation)
  })
  simLog.value.unshift({ id: index, step })
  if (step.kind === 'alerta' && !simulationCaseExists.value) {
    cases.value.push(buildSimulationCase())
    addAudit(`${simulationCaseId}: caso generado por la simulación en vivo`, 'system')
  }
  simStepIndex.value = index + 1
  if (simStepIndex.value >= simulationSteps.length) {
    simStatus.value = 'done'
    return
  }
  if (simStatus.value === 'running') {
    simTimer = window.setTimeout(() => runSimStep(simStepIndex.value), 2100 / simSpeed.value)
  }
}

function startSimulation() {
  if (simStatus.value === 'done') resetSimulation(true)
  if (simStepIndex.value >= simulationSteps.length) return
  simStatus.value = 'running'
  simTimer = window.setTimeout(() => runSimStep(simStepIndex.value), 400)
}

function pauseSimulation() {
  window.clearTimeout(simTimer)
  if (simStatus.value === 'running') simStatus.value = 'paused'
}

function stepOnceSimulation() {
  if (simStatus.value === 'running' || simStatus.value === 'done') return
  runSimStep(simStepIndex.value)
}

function resetSimulation(silent = false) {
  window.clearTimeout(simTimer)
  simStatus.value = 'idle'
  simStepIndex.value = 0
  simLog.value = []
  simEntities.value = []
  simRelations.value = []
  const index = cases.value.findIndex((item) => item.id === simulationCaseId)
  if (index !== -1) cases.value.splice(index, 1)
  if (!silent) showToast('Simulación reiniciada')
}

function completeSimulationReview() {
  const item = cases.value.find((entry) => entry.id === simulationCaseId)
  if (!item) return
  item.status = 'En revisión'
  addAudit(`${simulationCaseId}: supervisor toma el caso para revisión humana`)
  showToast(`${simulationCaseId} asignado a revisión humana`)
}

function runValidation() {
  addAudit('Validación re-ejecutada sobre 60 escenarios sintéticos', 'system')
  showToast('Validación re-ejecutada sobre 60 escenarios')
}

watch(searchTerm, (value) => {
  if (value.trim()) currentView.value = 'cases'
})

watch(currentView, (view) => {
  if (view === 'validation') validationThreshold.value = savedThreshold.value
})

onMounted(() => {
  window.addEventListener('keydown', globalSearchKey)
  const saved = localStorage.getItem('trama-cases-v3')
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as AlertCase[]
      if (Array.isArray(parsed) && parsed.every((item) => item && typeof item.id === 'string' && Array.isArray(item.clientIds) && Array.isArray(item.alerts))) {
        cases.value = parsed
      } else {
        localStorage.removeItem('trama-cases-v3')
      }
    } catch {
      localStorage.removeItem('trama-cases-v3')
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
        r5Enabled?: boolean
        r6Enabled?: boolean
        agents?: Record<string, boolean>
        version: number
      }
      weights.value = { ...initialWeights, ...config.weights }
      savedWeights.value = { ...weights.value }
      riskThreshold.value = config.threshold
      savedThreshold.value = config.threshold
      validationThreshold.value = config.threshold
      ruleEnabled.value = config.ruleEnabled
      r5Enabled.value = config.r5Enabled ?? true
      r6Enabled.value = config.r6Enabled ?? true
      if (config.agents) agentStates.value = { ...agentStates.value, ...config.agents }
      configVersion.value = config.version
    } catch {
      localStorage.removeItem('trama-config')
    }
  }
})

onBeforeUnmount(() => {
  window.clearTimeout(simTimer)
})

watch(cases, (value) => localStorage.setItem('trama-cases-v3', JSON.stringify(value.filter((item) => item.id !== simulationCaseId))), { deep: true })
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
            <p>{{ networkEntities.length }} entidades, {{ networkRelations.length }} relaciones y {{ cases.length }} casos en una red compartida, organizada en {{ networkClusters.length }} grupos. Los casos son subconjuntos de esta red.</p>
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
            <button class="icon-button" :aria-label="globalExpanded ? 'Reducir lienzo' : 'Ampliar lienzo'" @click="globalExpanded = !globalExpanded">
              <Minimize2 v-if="globalExpanded" :size="16" /><Maximize2 v-else :size="16" />
            </button>
          </div>
        </div>

        <div class="alert-legend-row">
          <span class="alert-legend-title">ALERTAS EN LA RED</span>
          <span class="alert-legend-chip chip-alta"><ShieldAlert :size="13" /> {{ alertsBySeverity.Alta }} alta</span>
          <span class="alert-legend-chip chip-media"><AlertTriangle :size="13" /> {{ alertsBySeverity.Media }} media</span>
          <span class="alert-legend-chip chip-baja"><CircleAlert :size="13" /> {{ alertsBySeverity.Baja }} baja</span>
          <span class="alert-legend-note">{{ crossGroupEdges.length }} conexiones entre grupos · las insignias sobre entidades y relaciones indican la severidad de la alerta activa</span>
        </div>

        <div v-if="filterCase" class="filter-banner">
          <component :is="severityIcon(filterCase.risk)" :size="15" />
          <span>Mostrando el subconjunto del caso <strong>{{ filterCase.id }}</strong> · {{ filterCase.pattern }} · {{ filterCase.entityIds.length }} entidades · {{ filterCase.relationIds.length }} relaciones</span>
          <button class="text-button" @click="globalCaseFilter = 'all'">Ver toda la red <ArrowRight :size="13" /></button>
        </div>

        <div class="global-canvas-wrap" :class="{ 'canvas-expanded': globalExpanded }">
          <GraphCanvas
            :entities="networkEntities"
            :relations="networkRelations"
            :selected-entity-id="panelEntityId || null"
            :selected-relation-id="panelRelationId || null"
            :highlight-entity-ids="highlightEntityIds"
            :highlight-relation-ids="highlightRelationIds"
            :clusters="networkClusters"
            :entity-severities="entityAlertSeverity"
            :relation-severities="relationAlertSeverity"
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
            <p>Cada caso agrupa a varios clientes y entidades relacionadas de la red. Abre un caso para revisar su grafo, alertas, evidencia y decisiones en una sola pantalla.</p>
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
            <thead><tr><th>Caso</th><th>Clientes</th><th>Patrón detectado</th><th>Detectada</th><th>Prioridad</th><th>Estado</th><th aria-label="Abrir caso"></th></tr></thead>
            <tbody>
              <tr v-for="item in pagedCases" :key="item.id" @click="openCaseDetail(item, item.alerts[0]?.id ?? '')">
                <td><span class="case-id">{{ item.id }}</span></td>
                <td><span class="table-person"><span class="person-dot" :class="riskClass(item.risk)"><component :is="entityIcons.persona" :size="16" /></span><span><strong>{{ caseClientsLabel(item) }}</strong><small>{{ caseClients(item).length }} {{ caseClients(item).length === 1 ? 'cliente' : 'clientes' }} · {{ caseDistrict(item) }}</small></span></span></td>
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
        <button v-if="filteredCases.length > visibleCaseCount" class="show-more" @click="visibleCaseCount += 24">
          Mostrar más casos ({{ visibleCaseCount }} de {{ filteredCases.length }})
        </button>
        <p class="page-footnote"><Shield :size="13" /> Una prioridad alta indica atención prioritaria, no fraude confirmado.</p>
      </section>

      <section v-else-if="currentView === 'case'" class="view view-case">
        <div class="case-topbar">
          <button class="back-link" @click="navigate('cases')"><ChevronLeft :size="15" /> Casos</button>
          <div class="case-topbar-clients">
            <span v-for="client in caseClients(selectedCase)" :key="client.id" class="client-chip" :class="riskClass(selectedCase?.risk ?? 'Baja')">
              <component :is="entityIcons.persona" :size="14" />
              <span>{{ client.label }}</span>
            </span>
            <span class="client-extra mono-tag">{{ selectedCase?.entityIds.length }} entidades · {{ selectedCase?.relationIds.length }} relaciones</span>
          </div>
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
                <div><h2>Red del caso</h2><p>{{ caseEntities.length }} entidades · {{ caseRelations.length }} relaciones · los clientes se muestran con borde reforzado</p></div>
                <button class="icon-button" :aria-label="caseCanvasExpanded ? 'Reducir lienzo' : 'Ampliar lienzo'" @click="caseCanvasExpanded = !caseCanvasExpanded">
                  <Minimize2 v-if="caseCanvasExpanded" :size="16" /><Maximize2 v-else :size="16" />
                </button>
              </div>
              <GraphCanvas
                class="case-canvas"
                :class="{ 'case-canvas-expanded': caseCanvasExpanded }"
                :entities="caseEntities"
                :relations="caseRelations"
                :selected-entity-id="panelEntityId || null"
                :selected-relation-id="panelRelationId || null"
                :client-ids="selectedCase?.clientIds ?? []"
                :entity-severities="caseEntitySeverities"
                :relation-severities="caseRelationSeverities"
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
              <div class="panel-head"><div><h2>Clientes vinculados</h2><p>Se distinguen del resto de entidades del caso</p></div><span class="mono-tag">{{ caseClients(selectedCase).length }}</span></div>
              <div class="client-rows">
                <button v-for="client in caseClients(selectedCase)" :key="client.id" class="client-row" @click="openEntity(client.id)">
                  <span class="client-row-icon"><UserRound :size="17" /></span>
                  <span class="client-row-body">
                    <strong>{{ client.label }}</strong>
                    <small>{{ client.attributes.find((attribute) => attribute.label === 'Distrito')?.value ?? '—' }} · {{ clientRelationCount(selectedCase, client.id) }} relaciones en el caso</small>
                  </span>
                  <span class="mono-tag">{{ clientEvidenceCount(selectedCase, client.id) }} evidencias</span>
                </button>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Alertas que motivaron el caso</h2><p>Cada alerta indica eventos, relaciones y evidencias que la generaron</p></div><span class="mono-tag">{{ selectedCase?.alerts.length }}</span></div>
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
                    <button v-for="evidenceId in alert.evidenceIds" :key="evidenceId" class="evidence-chip" @click="scrollToEvidence(evidenceId)">{{ evidenceId }}</button>
                  </div>
                </article>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Evidencia del caso</h2><p>Datos trazables con fuente, confianza y relaciones implicadas</p></div><span class="mono-tag">{{ selectedCase?.evidence.length }}</span></div>
              <div class="evidence-list">
                <article v-for="entry in selectedCase?.evidence" :id="`ev-${entry.id}`" :key="entry.id" class="evidence-item" :class="{ 'evidence-flash': flashEvidenceId === entry.id }">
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
          <article v-for="alert in pagedAlerts" :key="alert.id" class="alert-row" @click="openCaseById(alert.caseId, alert.id)">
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
        <button v-if="allAlerts.length > visibleAlertCount" class="show-more" @click="visibleAlertCount += 40">
          Mostrar más alertas ({{ visibleAlertCount }} de {{ allAlerts.length }})
        </button>
        <p class="page-footnote"><Shield :size="13" /> Una alerta orienta la prevención y la investigación; nunca aprueba, rechaza ni determina culpabilidad.</p>
      </section>

      <section v-else-if="currentView === 'live'" class="view view-live">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> PIPELINE AUTOMATIZADO · SIMULACIÓN INTERACTIVA</div>
            <h1>Sistema en vivo</h1>
            <p>Observa cómo crece la red, cómo los agentes incorporan y relacionan información, verifican, buscan indicadores de riesgo y generan alertas para el supervisor.</p>
          </div>
          <div class="live-progress">
            <span class="mono-tag">PASO {{ Math.min(simStepIndex, simulationSteps.length) }} DE {{ simulationSteps.length }}</span>
            <span class="status-pill" :class="simStatus === 'running' ? 'status-review' : simStatus === 'done' ? 'status-relevant' : 'status-pending'"><span></span>{{ simStatus === 'running' ? 'Ejecutando' : simStatus === 'paused' ? 'En pausa' : simStatus === 'done' ? 'Completado' : 'En espera' }}</span>
          </div>
        </div>

        <div class="live-layout">
          <div class="live-canvas-wrap">
            <GraphCanvas
              :entities="networkEntities"
              :relations="networkRelations"
              :selected-entity-id="panelEntityId || null"
              :selected-relation-id="panelRelationId || null"
              :clusters="networkClusters"
              :entity-severities="entityAlertSeverity"
              :relation-severities="relationAlertSeverity"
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

          <aside class="live-console">
            <div class="live-console-head">
              <h2>Consola de agentes</h2>
              <span class="mono-tag">{{ simLog.length }} eventos · {{ simEntities.length }} entidades nuevas</span>
            </div>
            <div class="live-log" aria-live="polite">
              <div v-for="entry in simLog" :key="entry.id" class="live-log-entry" :class="`live-${entry.step.kind}`">
                <span class="live-log-icon"><component :is="agentIcons[entry.step.kind]" :size="13" /></span>
                <span class="live-log-body">
                  <strong>{{ agentLabels[entry.step.kind] }} <small>{{ entry.step.at }}</small></strong>
                  <span>{{ entry.step.text }}</span>
                </span>
              </div>
              <div v-if="!simLog.length" class="live-empty">
                <Zap :size="20" />
                <strong>Simulación lista para iniciar</strong>
                <span>Pulsa iniciar para ver cómo los agentes incorporan datos, verifican y generan alertas sobre la red.</span>
              </div>
            </div>
            <div class="live-controls">
              <button v-if="simStatus !== 'running'" class="button button-primary" @click="startSimulation"><Play :size="14" /> {{ simStatus === 'paused' ? 'Continuar' : simStatus === 'done' ? 'Volver a ejecutar' : 'Iniciar simulación' }}</button>
              <button v-else class="button button-secondary" @click="pauseSimulation"><Pause :size="14" /> Pausar</button>
              <button class="button button-tertiary" :disabled="simStatus === 'running' || simStatus === 'done'" @click="stepOnceSimulation"><SkipForward :size="14" /> Paso</button>
              <button class="button button-quiet" @click="resetSimulation()"><RotateCcw :size="14" /> Reiniciar</button>
              <label class="select-control live-speed">
                <span>Velocidad</span>
                <select v-model.number="simSpeed" aria-label="Velocidad de la simulación">
                  <option :value="1">1×</option>
                  <option :value="2">2×</option>
                  <option :value="4">4×</option>
                </select>
              </label>
            </div>
            <div v-if="simulationCaseExists" class="live-handoff">
              <strong>Caso {{ simulationCaseId }} listo para revisión humana</strong>
              <small>El flujo automatizado terminó. La decisión final corresponde al supervisor.</small>
              <div class="live-handoff-actions">
                <button class="button button-primary" @click="openCaseById(simulationCaseId)"><FolderKanban :size="14" /> Abrir caso</button>
                <button class="button button-secondary" @click="completeSimulationReview"><UserRound :size="14" /> Tomar para revisión</button>
              </div>
            </div>
          </aside>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Los agentes no modifican datos fuente, no cambian reglas y no toman decisiones: organizan la evidencia para revisión humana.</p>
      </section>

      <section v-else-if="currentView === 'validation'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> CALIDAD DEL MODELO · ESCENARIOS SINTÉTICOS</div>
            <h1>Validación</h1>
            <p>Métricas sobre 60 escenarios sintéticos etiquetados, calibración de umbrales y comparación entre versiones de configuración.</p>
          </div>
          <button class="button button-secondary" @click="runValidation"><RotateCcw :size="14" /> Volver a ejecutar</button>
        </div>

        <div class="metric-strip">
          <div class="strip-item"><span>Precisión</span><strong>{{ Math.round(demoMetrics.precision * 100) }}<small>%</small></strong><small>alertas con señal relevante</small></div>
          <div class="strip-item"><span>Recall</span><strong>{{ Math.round(demoMetrics.recall * 100) }}<small>%</small></strong><small>escenarios identificados</small></div>
          <div class="strip-item"><span>F1</span><strong>{{ Math.round(demoMetrics.f1 * 100) }}<small>%</small></strong><small>balance del modelo</small></div>
          <div class="strip-item"><span>Falsos positivos</span><strong>{{ Math.round(demoMetrics.falsePositiveRate * 100) }}<small>%</small></strong><small>coincidencias legítimas</small></div>
        </div>

        <div class="validation-columns">
          <div class="validation-col">
            <section class="panel">
              <div class="panel-head"><div><h2>Calibración de umbrales</h2><p>Distribución de casos según el umbral de prioridad alta</p></div><span class="mono-tag">DEMO</span></div>
              <div class="calibration">
                <div class="calibration-scale">
                  <span>40</span>
                  <input v-model.number="validationThreshold" type="range" min="40" max="95" aria-label="Umbral de prioridad alta en validación" />
                  <span>95</span>
                </div>
                <div class="calibration-rows">
                  <div class="calibration-row"><span class="risk-pill risk-alta">Alta</span><span class="calibration-desc">score ≥ {{ validationThreshold }}</span><strong>{{ calibration.alta }} casos</strong></div>
                  <div class="calibration-row"><span class="risk-pill risk-media">Media</span><span class="calibration-desc">45 a {{ validationThreshold - 1 }}</span><strong>{{ calibration.media }} casos</strong></div>
                  <div class="calibration-row"><span class="risk-pill risk-baja">Baja</span><span class="calibration-desc">score &lt; 45</span><strong>{{ calibration.baja }} casos</strong></div>
                </div>
                <div class="calibration-note"><CircleHelp :size="13" /> Ajuste exploratorio: aplica el umbral en Configuración con justificación y aprobación para activar una nueva versión.</div>
                <button class="text-button" @click="navigate('settings')">Ir a Configuración <ArrowRight :size="13" /></button>
              </div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Matriz de escenarios</h2><p>Clasificación en esta demostración</p></div></div>
              <div class="confusion-rows">
                <div class="confusion-row confusion-header"><span>Resultado</span><span>Casos</span><span>Lectura</span></div>
                <div class="confusion-row"><span><i class="matrix-dot matrix-tp"></i>Señal relevante identificada</span><strong>{{ demoValidationCounts.truePositive }}</strong><small>Positivo correctamente priorizado</small></div>
                <div class="confusion-row"><span><i class="matrix-dot matrix-tn"></i>Vínculo legítimo contextualizado</span><strong>{{ demoValidationCounts.trueNegative }}</strong><small>Sin escalamiento automático</small></div>
                <div class="confusion-row"><span><i class="matrix-dot matrix-fp"></i>Casos por revisar</span><strong>{{ demoValidationCounts.falsePositive + demoValidationCounts.falseNegative }}</strong><small>Falsas alertas y señales omitidas</small></div>
              </div>
            </section>
          </div>

          <div class="validation-col">
            <section class="panel">
              <div class="panel-head"><div><h2>Comparación entre versiones</h2><p>Configuración v1 frente a la versión vigente v{{ configVersion }}</p></div><Activity :size="16" class="muted-icon" /></div>
              <div class="comparison-rows">
                <div class="comparison-row comparison-header"><span>Métrica</span><span>v1 base</span><span>v{{ configVersion }}</span><span>Tendencia</span></div>
                <div class="comparison-row"><span>Precisión</span><strong>{{ Math.round(baselineVersionMetrics.precision * 100) }}%</strong><strong>{{ Math.round(demoMetrics.precision * 100) }}%</strong><span class="trend-up"><ArrowUpRight :size="13" /> +{{ Math.round((demoMetrics.precision - baselineVersionMetrics.precision) * 100) }} pp</span></div>
                <div class="comparison-row"><span>Recall</span><strong>{{ Math.round(baselineVersionMetrics.recall * 100) }}%</strong><strong>{{ Math.round(demoMetrics.recall * 100) }}%</strong><span class="trend-up"><ArrowUpRight :size="13" /> +{{ Math.round((demoMetrics.recall - baselineVersionMetrics.recall) * 100) }} pp</span></div>
                <div class="comparison-row"><span>F1</span><strong>{{ Math.round(baselineVersionMetrics.f1 * 100) }}%</strong><strong>{{ Math.round(demoMetrics.f1 * 100) }}%</strong><span class="trend-up"><ArrowUpRight :size="13" /> +{{ Math.round((demoMetrics.f1 - baselineVersionMetrics.f1) * 100) }} pp</span></div>
                <div class="comparison-row"><span>Falsos positivos</span><strong>{{ Math.round(baselineVersionMetrics.falsePositiveRate * 100) }}%</strong><strong>{{ Math.round(demoMetrics.falsePositiveRate * 100) }}%</strong><span class="trend-down"><ArrowUpRight :size="13" /> −{{ Math.round((baselineVersionMetrics.falsePositiveRate - demoMetrics.falsePositiveRate) * 100) }} pp</span></div>
              </div>
              <div class="calibration-note"><CircleHelp :size="13" /> Resultados sobre escenarios etiquetados; no representan desempeño con datos reales de la entidad.</div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Registro de validaciones</h2><p>Últimas ejecuciones sobre el dataset sintético</p></div></div>
              <div class="case-history-list">
                <div v-for="entry in auditLog.slice(0, 5)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
              </div>
            </section>
          </div>
        </div>

        <section class="panel contrast-panel">
          <div class="panel-head"><div><h2>Casos parecidos, decisiones distintas</h2><p>El contexto ayuda a reducir alertas basadas solo en coincidencias.</p></div><span class="mono-tag">PRUEBA CONTRASTIVA</span></div>
          <div class="contrast-cases">
            <article class="contrast-case contrast-alert">
              <div class="contrast-top"><span class="contrast-icon"><ShieldAlert :size="17" /></span><span class="status-pill status-pending"><span></span>Revisar</span></div>
              <h3>Dispositivo compartido, alta recurrencia</h3>
              <p>Tres clientes usan el mismo dispositivo en 22 horas y comparten un contacto no declarado.</p>
              <div class="contrast-tags"><span>3 clientes</span><span>22 h</span><span>contacto no declarado</span></div>
              <button class="contrast-open" @click="openCaseById('R-2841')">Ver el caso y su red <ArrowRight :size="14" /></button>
            </article>
            <div class="contrast-divider"><span>VS</span></div>
            <article class="contrast-case contrast-legitimate">
              <div class="contrast-top"><span class="contrast-icon contrast-icon-green"><UsersRound :size="17" /></span><span class="status-pill status-relevant"><span></span>Vínculo contextualizado</span></div>
              <h3>Dirección compartida, vínculo declarado</h3>
              <p>Dos clientes comparten domicilio, declaran parentesco y usan dispositivos distintos.</p>
              <div class="contrast-tags"><span>Vínculo declarado</span><span>Dispositivos distintos</span><span>30 h de separación</span></div>
              <button class="contrast-open" @click="openCaseById('R-2836')">Ver el caso y su red <ArrowRight :size="14" /></button>
            </article>
          </div>
        </section>
        <p class="page-footnote"><Shield :size="13" /> Muestra pequeña de datos sintéticos. No usar estas métricas para decisiones operativas.</p>
      </section>

      <section v-else-if="currentView === 'settings'" class="view">
        <div class="view-head">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span> GOBIERNO, AGENTES Y PARÁMETROS</div>
            <h1>Configuración</h1>
            <p>Panel de control del sistema: criterios de priorización, reglas de detección, agentes de IA, permisos y auditoría.</p>
          </div>
          <span class="version-badge"><GitBranch :size="14" /> Versión activa <strong>v{{ configVersion }}</strong></span>
        </div>

        <div class="settings-sections" role="tablist" aria-label="Secciones de configuración">
          <button v-for="section in ([
            { id: 'criterios', label: 'Criterios y umbrales' },
            { id: 'reglas', label: 'Reglas de detección' },
            { id: 'agentes', label: 'Agentes IA' },
            { id: 'gobernanza', label: 'Gobernanza y auditoría' },
          ] as { id: SettingsSection; label: string }[])" :key="section.id" class="settings-pill" :class="{ 'settings-pill-active': settingsSection === section.id }" role="tab" :aria-selected="settingsSection === section.id" @click="settingsSection = section.id">
            {{ section.label }}
          </button>
        </div>

        <div v-if="settingsSection === 'criterios'" class="settings-grid">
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
              <div class="panel-head settings-head"><div><h2>Umbral de prioridad alta</h2><p>Casos por encima de este puntaje se destacan para revisión.</p></div></div>
              <div class="threshold-setting">
                <div><strong>Umbral vigente</strong><small>Requiere versión, justificación y aprobación para cambiar.</small></div>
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
              <p>Los criterios de puntaje solo se guardan tras confirmar una justificación. Las reglas y agentes se controlan de forma operativa y quedan auditados.</p>
              <div class="context-list"><span><Check :size="13" /> Valores versionados</span><span><Check :size="13" /> Auditoría local</span><span><Check :size="13" /> Comparación de escenarios</span></div>
              <button class="button button-tertiary" @click="navigate('validation')"><Activity :size="14" /> Ver validación sintética</button>
            </section>
            <section class="panel">
              <div class="panel-head"><div><h2>Historial de versiones</h2><p>Cambios guardados</p></div></div>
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

        <div v-else-if="settingsSection === 'reglas'" class="panel rules-panel-table">
          <div class="panel-head"><div><h2>Reglas de detección</h2><p>Definidas por especialistas; su activación es un control operativo auditado</p></div><span class="mono-tag">MOTOR v1.3</span></div>
          <div class="rules-rows">
            <div v-for="rule in detectionRules" :key="rule.id" class="rule-row">
              <span class="rule-id">{{ rule.id }}</span>
              <span class="rule-body">
                <strong>{{ rule.name }}</strong>
                <small>{{ rule.detail }}</small>
                <span class="rule-meta"><span class="mono-tag">VERSIÓN {{ rule.version }}</span><span class="risk-pill" :class="riskClass(rule.severity)">{{ rule.severity }}</span></span>
              </span>
              <button class="toggle-control" :class="{ 'toggle-on': ruleState(rule.id) }" role="switch" :aria-checked="ruleState(rule.id)" :aria-label="`Activar regla ${rule.id}`" @click="toggleRule(rule.id, !ruleState(rule.id))"><span></span></button>
            </div>
          </div>
          <div class="calibration-note"><Shield :size="13" /> Las reglas no bloquean clientes ni aprueban solicitudes: solo generan señales para investigación.</div>
        </div>

        <div v-else-if="settingsSection === 'agentes'" class="agents-grid">
          <section v-for="agent in agentCatalog" :key="agent.id" class="panel agent-card">
            <div class="agent-card-head">
              <span class="agent-icon"><component :is="agent.icon" :size="17" /></span>
              <div><h2>{{ agent.name }}</h2><span class="mono-tag">SOLO LECTURA · SIN ACCIONES IRREVERSIBLES</span></div>
              <button class="toggle-control" :class="{ 'toggle-on': agentStates[agent.id] }" role="switch" :aria-checked="agentStates[agent.id]" :aria-label="`Activar ${agent.name}`" @click="toggleAgent(agent.id, !agentStates[agent.id])"><span></span></button>
            </div>
            <p>{{ agent.description }}</p>
            <div class="agent-tools"><span>HERRAMIENTAS</span><small>{{ agent.tools }}</small></div>
          </section>
          <div class="calibration-note agents-note"><Shield :size="13" /> Los agentes no modifican datos fuente, no cambian reglas, no fusionan entidades y no generan conclusiones sin evidencia.</div>
        </div>

        <div v-else-if="settingsSection === 'gobernanza'" class="governance-grid">
          <section class="panel">
            <div class="panel-head"><div><h2>Roles y permisos</h2><p>Acceso basado en roles con privilegios mínimos</p></div><Shield :size="16" class="muted-icon" /></div>
            <div class="roles-rows">
              <div v-for="role in governanceRoles" :key="role.role" class="role-row">
                <strong>{{ role.role }}</strong>
                <div class="role-permissions"><span v-for="permission in role.permissions" :key="permission"><Check :size="12" /> {{ permission }}</span></div>
                <small class="mono-tag">{{ role.session }}</small>
              </div>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><div><h2>Registro de auditoría</h2><p>Todas las acciones de la demostración</p></div><button class="button button-secondary button-compact" @click="downloadAudit"><Download :size="14" /> Exportar</button></div>
            <div class="case-history-list audit-full">
              <div v-for="entry in auditLog.slice(0, 12)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
            </div>
          </section>

          <div class="local-data-actions governance-note">
            <span><Database :size="14" /> Datos sintéticos · sin información real de clientes.</span>
            <button class="text-button" @click="resetDemoData">Restaurar datos de demostración</button>
          </div>
        </div>
      </section>
    </main>

    <nav class="mobile-tabs" aria-label="Navegación móvil">
      <button
        v-for="item in navItems.filter((entry) => entry.id !== 'settings').slice(0, 5)"
        :key="item.id"
        :class="{ 'mobile-tab-active': currentView === item.id || (currentView === 'case' && item.id === 'cases') }"
        @click="navigate(item.id)"
      >
        <component :is="item.icon" :size="19" :stroke-width="1.9" /><span>{{ item.short }}</span>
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
