<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Bell, Check, CheckCheck, ChevronDown, ChevronLeft,
  CircleAlert, CircleHelp, Clock3, Command, Compass, Cpu, Database, Download, Eye, FileCheck2, FileSearch,
  Filter, FolderKanban, Fingerprint, GitBranch, LoaderCircle, Maximize2, Minimize2, MoreHorizontal, Network,
  Pause, Play, Plus, RotateCcw, Search, Settings2, Shield, ShieldAlert, ShieldCheck, SlidersHorizontal,
  Sparkles, Upload, UserRound, UsersRound, X, Zap,
} from '@lucide/vue'
import type { Component } from 'vue'
import GraphCanvas, { type CanvasCluster } from './components/GraphCanvas.vue'
import DetailPanel, { type EntityDetail, type PanelCaseChip, type RelationDetail } from './components/DetailPanel.vue'
import { entityIcons, entityTypeLabels } from './icons'
import {
  baselineScores, buildSimulationCase, createDemoCases, demoMetrics, demoValidationCounts, entities,
  formatDate, formatDateTime, formatTime, generatedNamePool, initialWeights, relations, seedCases,
  simulationCaseId, simulationEntities, simulationRelations, simulationSteps,
  type AlertCase, type CaseStatus, type Entity, type Evidence, type Relation, type RiskLevel,
  type SimStepKind,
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

interface EngineLogEntry {
  id: number
  kind: SimStepKind
  at: string
  text: string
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
  { role: 'Analista de riesgo', permissions: ['Revisar casos', 'Registrar decisiones', 'Solicitar información'], session: 'AR-01 · sesión activa' },
  { role: 'Supervisor', permissions: ['Aprobar configuraciones', 'Cambiar umbrales', 'Escalar casos'], session: 'SP-01 · aprobación registrada' },
  { role: 'Auditor', permissions: ['Consultar auditoría', 'Exportar registros'], session: 'AU-01 · solo lectura' },
]

const severityRank: Record<RiskLevel, number> = { Alta: 3, Media: 2, Baja: 1 }
const seedCaseIds = new Set(seedCases.map((item) => item.id))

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
const globalExpanded = ref(false)
const railCollapsed = ref<Record<string, boolean>>({ factores: true, historial: true, resumen: true })

// Red combinada: dataset base + entidades y relaciones incorporadas en tiempo real
const liveEntities = ref<Entity[]>([])
const liveRelations = ref<Relation[]>([])
const networkEntities = computed(() => [...entities, ...liveEntities.value])
const networkRelations = computed(() => [...relations, ...liveRelations.value])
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

// Clusters: un área por caso + la cartera general
const networkClusters = computed<CanvasCluster[]>(() => {
  const list: CanvasCluster[] = cases.value.map((item) => ({
    id: item.id,
    label: `${item.id} · ${item.pattern}`,
    entityIds: item.entityIds,
    tone: item.risk === 'Alta' ? 'alta' : item.risk === 'Media' ? 'media' : 'baja',
  }))
  const inCases = new Set(cases.value.flatMap((item) => item.entityIds))
  const background = networkEntities.value.filter((entity) => !inCases.has(entity.id)).map((entity) => entity.id)
  if (background.length) list.push({ id: 'general', label: 'Cartera general', entityIds: background, tone: 'neutral' })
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

// Severidad de alertas por entidad y relación (insignias en el grafo)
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
  { id: 'a1', text: 'Motor de detección ejecutado sobre la red global', time: 'Hoy, 10:05', type: 'system' },
  { id: 'a2', text: 'R-2836 marcada como relevante tras revisión', time: 'Hoy, 09:18', type: 'decision' },
  { id: 'a3', text: 'Reglas de riesgo v1.3 en ejecución', time: 'Hoy, 08:55', type: 'config' },
])

const totalWeight = computed(() => Object.values(weights.value).reduce((sum, item) => sum + item, 0))
const configurationChanged = computed(() =>
  JSON.stringify(weights.value) !== JSON.stringify(savedWeights.value)
  || riskThreshold.value !== savedThreshold.value,
)
const thresholdValid = computed(() => riskThreshold.value >= 40 && riskThreshold.value <= 95)
const configurationPreview = computed(() => cases.value.filter((item) => seedCaseIds.has(item.id)).map((item) => {
  const score = calculateScore(item, weights.value, ruleEnabled.value)
  return { id: item.id, score, risk: (score >= riskThreshold.value ? 'Alta' : score >= 45 ? 'Media' : 'Baja') as RiskLevel }
}))
const previewHighCount = computed(() => configurationPreview.value.filter((item) => item.risk === 'Alta').length)
const changedScoreCount = computed(() => configurationPreview.value.filter((preview) => preview.score !== cases.value.find((item) => item.id === preview.id)?.score).length)

// ---------- Motor de actividad de la red ----------
const ENGINE_ENTITY_CAP = 90
const ENGINE_BASE_TIME = new Date('2026-11-27T20:00:00').getTime()
const enginePhase = ref<'inicial' | 'continuo'>('inicial')
const engineStepIndex = ref(0)
const engineCycle = ref(0)
const engineClockMinutes = ref(0)
const enginePaused = ref(false)
const engineSpeed = ref(1)
const engineLog = ref<EngineLogEntry[]>([])
let engineTimer = 0
let engineLogSeq = 0
const generatedCaseCount = ref(0)
const sharedContacts: { phoneId: string; ownerId: string; ownerLabel: string }[] = []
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
const alertHealth = computed(() => {
  const total = cases.value.length || 1
  return {
    pendientes: awaitingReviewCases.value.length,
    descartadas: cases.value.filter((item) => item.status === 'Descartada').length,
    relevantes: cases.value.filter((item) => item.status === 'Relevante').length,
    dismissalRate: Math.round((cases.value.filter((item) => item.status === 'Descartada').length / total) * 100),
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

function pick<T>(pool: T[]): T {
  return pool[Math.floor(Math.random() * pool.length)]
}

function engineTime(offsetMinutes: number) {
  return new Date(ENGINE_BASE_TIME + offsetMinutes * 60000).toISOString().slice(0, 16)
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

function toggleRail(id: string) {
  railCollapsed.value = { ...railCollapsed.value, [id]: !railCollapsed.value[id] }
}

function railOpen(id: string) {
  return !railCollapsed.value[id]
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
    if (!seedCaseIds.has(item.id)) return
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
    `Caso ${item.id} — Plataforma Argus`,
    `Clientes: ${caseClients(item).map((client) => client.label).join(', ')}`,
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
  link.download = 'auditoria-argus.txt'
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
      importMessage.value = `${parsed.length} registros JSON y sus identificadores validados localmente. La carga no modifica la red vigente.`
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
      importMessage.value = `${rows.length} filas CSV, campos requeridos e identificadores validados localmente. La carga no modifica la red vigente.`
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
  resetEngine()
  addAudit('Red restaurada a su estado inicial', 'system')
  showToast('Red restaurada')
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

// ---------- Motor de actividad ----------
function pushLog(kind: SimStepKind, at: string, text: string) {
  engineLog.value.unshift({ id: engineLogSeq += 1, kind, at, text })
  if (engineLog.value.length > 80) engineLog.value.length = 80
}

function addLiveEntity(entity: Entity) {
  if (!liveEntities.value.some((item) => item.id === entity.id)) liveEntities.value.push(entity)
}

function addLiveRelation(relation: Relation) {
  if (!liveRelations.value.some((item) => item.id === relation.id)) liveRelations.value.push(relation)
}

function scheduleEngine(delay: number) {
  window.clearTimeout(engineTimer)
  if (enginePaused.value) return
  engineTimer = window.setTimeout(engineTick, delay)
}

function engineTick() {
  if (enginePhase.value === 'inicial') runInitialStep()
  else runContinuousBatch()
}

function runInitialStep() {
  const step = simulationSteps[engineStepIndex.value]
  if (!step) {
    enginePhase.value = 'continuo'
    scheduleEngine(2600 / engineSpeed.value)
    return
  }
  step.entityIds?.forEach((id) => {
    const entity = simulationEntities.find((item) => item.id === id)
    if (entity) addLiveEntity(entity)
  })
  step.relationIds?.forEach((id) => {
    const relation = simulationRelations.find((item) => item.id === id)
    if (relation) addLiveRelation(relation)
  })
  pushLog(step.kind, step.at, step.text)
  if (step.kind === 'alerta' && !simulationCaseExists.value) {
    cases.value.push(buildSimulationCase())
    addAudit(`${simulationCaseId}: alerta AL-910 registrada por el motor de detección`, 'system')
  }
  engineStepIndex.value += 1
  if (engineStepIndex.value >= simulationSteps.length) {
    enginePhase.value = 'continuo'
    scheduleEngine(2600 / engineSpeed.value)
    return
  }
  scheduleEngine(1700 / engineSpeed.value)
}

function generatedPosition(cycle: number) {
  const column = (cycle - 1) % 6
  const row = Math.floor((cycle - 1) / 6)
  return {
    x: 130 + column * 215 + ((cycle * 37) % 60) - 30,
    y: 1170 + row * 205 + ((cycle * 53) % 60) - 30,
  }
}

function newPersonEntity(cycle: number, at: string): Entity {
  const position = generatedPosition(cycle)
  const district = pick(generatedNamePool.districts)
  const name = `${pick(generatedNamePool.first)} ${pick(generatedNamePool.first)[0]}. ${pick(generatedNamePool.last)}`
  return {
    id: `g-p-${cycle}`,
    type: 'persona',
    label: name,
    x: position.x,
    y: position.y,
    attributes: [
      { label: 'Documento', value: `DNI 4${String(100000 + (cycle * 761) % 899999).slice(0, 1)}••••${String(cycle % 100).padStart(2, '0')}` },
      { label: 'Distrito', value: district },
      { label: 'Ocupación', value: pick(generatedNamePool.occupations) },
      { label: 'Registrado', value: `${formatDate(at)} · ${formatTime(at)}` },
    ],
    activity: [{ at, label: 'Solicitud registrada', detail: 'Canal digital' }],
  }
}

function newRequestEntity(cycle: number, at: string, product: string, amount: number): Entity {
  const personPosition = generatedPosition(cycle)
  return {
    id: `g-s-${cycle}`,
    type: 'solicitud',
    label: `S-${2860 + cycle}`,
    x: personPosition.x - 85,
    y: personPosition.y + 65,
    attributes: [
      { label: 'Producto', value: product },
      { label: 'Monto', value: `S/ ${amount.toLocaleString('es-PE')}` },
      { label: 'Estado', value: 'En evaluación' },
      { label: 'Registrada', value: `${formatDate(at)} · ${formatTime(at)}` },
    ],
    activity: [{ at, label: 'Solicitud creada' }],
  }
}

function newContactEntity(cycle: number, at: string, anchor: Entity): Entity {
  return {
    id: `g-t-${cycle}`,
    type: 'telefono',
    label: `9${String(5500000 + (cycle * 7919) % 999999).slice(0, 6)}`.replace(/^(\d{3})/, '$1 •• '),
    x: anchor.x + 95,
    y: anchor.y + 55,
    attributes: [
      { label: 'Operador', value: 'registro interno' },
      { label: 'Visto por primera vez', value: `${formatDate(at)}` },
    ],
    activity: [{ at, label: 'Declarado en la solicitud', detail: 'Datos de contacto normalizados' }],
  }
}

function createGeneratedCase(cycle: number, at: string, person: Entity, request: Entity, sharedPhone: { phoneId: string; ownerId: string; ownerLabel: string }, product: string) {
  generatedCaseCount.value += 1
  const index = generatedCaseCount.value
  const caseId = `R-${2870 + index}`
  const alertId = `AL-${930 + index}`
  const score = Math.random() < 0.5 ? 76 + Math.floor(Math.random() * 19) : 48 + Math.floor(Math.random() * 24)
  const relationIds = [`rel-g-a-${cycle}`, `rel-g-b-${cycle}`, `rel-g-c-${cycle}`]
  const entityIds = [person.id, request.id, sharedPhone.ownerId, sharedPhone.phoneId]
  const evidence: Evidence[] = [
    {
      id: `EV-${210 + index}`, kind: 'network', title: 'Contacto compartido sin vínculo declarado',
      detail: `El teléfono asociado a ${sharedPhone.ownerLabel} aparece en la solicitud de ${person.label} sin haber sido declarado.`,
      source: 'Datos de contacto normalizados', confidence: 86, at,
      relationIds: [`rel-g-b-${cycle}`, `rel-g-c-${cycle}`],
    },
    {
      id: `EV-${240 + index}`, kind: 'behavior', title: 'Secuencia temporal cercana',
      detail: `Solicitudes del mismo producto registradas en una ventana menor a 24 horas entre entidades conectadas.`,
      source: 'Eventos de originación', confidence: 90, at,
      relationIds: [`rel-g-a-${cycle}`],
    },
  ]
  const alertCase: AlertCase = {
    id: caseId,
    clientIds: [person.id, sharedPhone.ownerId],
    product,
    score,
    risk: score >= savedThreshold.value ? 'Alta' : score >= 45 ? 'Media' : 'Baja',
    status: 'Pendiente',
    pattern: 'Contacto compartido',
    summary: `El motor detectó un contacto compartido sin vínculo declarado entre ${person.label} y ${sharedPhone.ownerLabel}.`,
    entityIds,
    relationIds,
    evidence,
    alerts: [{
      id: alertId,
      title: 'Contacto compartido sin vínculo declarado',
      severity: alertCase2Severity(score),
      detectedAt: at,
      trigger: `El contacto asociado a ${sharedPhone.ownerLabel} fue registrado por ${person.label} sin declarar el vínculo.`,
      relationIds,
      evidenceIds: evidence.map((entry) => entry.id),
    }],
    timeline: [
      { at, label: `Solicitud ${request.label} registrada por ${person.label}` },
      { at, label: `Vínculo de contacto detectado con ${sharedPhone.ownerLabel}` },
      { at, label: `Alerta ${alertId} generada por el motor de detección` },
    ],
  }
  cases.value.push(alertCase)
  sharedContacts.push({ phoneId: sharedPhone.phoneId, ownerId: person.id, ownerLabel: person.label })
  addAudit(`${caseId}: alerta ${alertId} registrada por el motor de detección`, 'system')
  return alertCase
}

function alertCase2Severity(score: number): RiskLevel {
  return score >= savedThreshold.value ? 'Alta' : 'Media'
}

function runContinuousBatch() {
  const cycle = engineCycle.value + 1
  engineCycle.value = cycle
  engineClockMinutes.value += 4 + (cycle % 3) * 2
  const at = engineTime(engineClockMinutes.value)
  const clockLabel = formatTime(at)

  if (liveEntities.value.length >= ENGINE_ENTITY_CAP) {
    const kinds: SimStepKind[] = ['verificador', 'auditor', 'analista']
    const kind = kinds[cycle % kinds.length]
    pushLog(kind, clockLabel, kind === 'verificador'
      ? 'El agente verificador recorre la red y confirma la vigencia de las fuentes y niveles de confianza.'
      : kind === 'auditor'
        ? 'El agente auditor revisa permisos, parámetros vigentes y trazabilidad de las acciones registradas.'
        : 'El agente analista recalcula los indicadores de recurrencia sobre las conexiones de la red.')
    scheduleEngine((4200 + (cycle % 4) * 900) / engineSpeed.value)
    return
  }

  const person = newPersonEntity(cycle, at)
  const product = pick(generatedNamePool.products)
  const amount = 3000 + Math.floor(Math.random() * 20) * 500
  const request = newRequestEntity(cycle, at, product, amount)
  addLiveEntity(person)
  addLiveEntity(request)
  addLiveRelation({
    id: `rel-g-a-${cycle}`, from: person.id, to: request.id, type: 'solicita', direction: 'saliente',
    confidence: 99, context: 'Solicitud registrada por canal digital.', since: at,
  })

  const roll = Math.random()
  const shared = sharedContacts.length ? sharedContacts[sharedContacts.length - 1] : null

  if (roll < 0.5 || !shared) {
    const phone = newContactEntity(cycle, at, person)
    addLiveEntity(phone)
    addLiveRelation({
      id: `rel-g-b-${cycle}`, from: person.id, to: phone.id, type: 'contacto', direction: 'saliente',
      confidence: 97, context: 'Número declarado en la solicitud.', since: at,
    })
    sharedContacts.push({ phoneId: phone.id, ownerId: person.id, ownerLabel: person.label })
    pushLog('ingesta', clockLabel, `Nueva solicitud ${request.label} de ${person.label} registrada y normalizada; se incorporan sus datos de contacto.`)
    pushLog('explorador', clockLabel, `El agente explorador consulta la red alrededor de ${request.label} y actualiza sus conexiones.`)
  } else if (roll < 0.78) {
    addLiveRelation({
      id: `rel-g-c-${cycle}`, from: person.id, to: shared.phoneId, type: 'contacto', direction: 'saliente',
      confidence: 93, context: 'Contacto compartido con vínculo declarado y verificado.', since: at,
    })
    pushLog('ingesta', clockLabel, `Nueva solicitud ${request.label} de ${person.label} registrada y normalizada.`)
    pushLog('verificador', clockLabel, `El agente verificador confirma el contacto compartido con ${shared.ownerLabel}: el vínculo está declarado y es legítimo.`)
  } else {
    addLiveRelation({
      id: `rel-g-c-${cycle}`, from: person.id, to: shared.phoneId, type: 'contacto', direction: 'saliente',
      confidence: 84, context: 'Número no declarado en la solicitud.', since: at,
    })
    addLiveRelation({
      id: `rel-g-b-${cycle}`, from: person.id, to: shared.phoneId, type: 'contacto', direction: 'saliente',
      confidence: 84, context: 'Contacto registrado sin vínculo declarado.', since: at,
    })
    createGeneratedCase(cycle, at, person, request, shared, product)
    pushLog('analista', clockLabel, `El agente analista detecta un contacto compartido sin vínculo declarado entre ${person.label} y ${shared.ownerLabel}.`)
    pushLog('alerta', clockLabel, `Alerta registrada: la regla R-04 se cumple sobre las nuevas conexiones. El caso queda disponible para el supervisor.`)
    pushLog('investigador', clockLabel, 'El agente investigador organiza la evidencia del caso y propone preguntas de revisión.')
  }

  scheduleEngine((3600 + (cycle % 5) * 700) / engineSpeed.value)
}

function startEngine() {
  enginePhase.value = 'inicial'
  engineStepIndex.value = 0
  engineCycle.value = 0
  engineClockMinutes.value = 0
  enginePaused.value = false
  window.clearTimeout(engineTimer)
  engineTimer = window.setTimeout(engineTick, 1200)
}

function toggleEnginePause() {
  if (enginePaused.value) {
    enginePaused.value = false
    scheduleEngine(600 / engineSpeed.value)
  } else {
    enginePaused.value = true
    window.clearTimeout(engineTimer)
  }
}

function resetEngine() {
  window.clearTimeout(engineTimer)
  enginePhase.value = 'inicial'
  engineStepIndex.value = 0
  engineCycle.value = 0
  engineClockMinutes.value = 0
  engineLog.value = []
  engineLogSeq = 0
  liveEntities.value = []
  liveRelations.value = []
  generatedCaseCount.value = 0
  sharedContacts.length = 0
  cases.value = cases.value.filter((item) => seedCaseIds.has(item.id))
  startEngine()
}

function completeSimulationReview() {
  const item = cases.value.find((entry) => entry.id === simulationCaseId)
  if (!item) return
  item.status = 'En revisión'
  addAudit(`${simulationCaseId}: supervisor toma el caso para revisión humana`)
  showToast(`${simulationCaseId} asignado a revisión humana`)
}

function runValidation() {
  addAudit('Validación re-ejecutada sobre la base de escenarios etiquetados', 'system')
  showToast('Validación re-ejecutada')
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
  startEngine()
})

onBeforeUnmount(() => {
  window.clearTimeout(engineTimer)
})

watch(cases, (value) => localStorage.setItem('trama-cases-v3', JSON.stringify(value.filter((item) => seedCaseIds.has(item.id)))), { deep: true })
watch(auditLog, (value) => localStorage.setItem('trama-audit', JSON.stringify(value)), { deep: true })
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark"><Eye :size="18" :stroke-width="2.2" /></div>
        <strong>argus<span>.</span></strong>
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
            <div class="eyebrow"><span class="eyebrow-dot"></span> VISTA GENERAL · CARTERA DE CRÉDITOS</div>
            <h1>Red global de Caja Trujillo</h1>
            <p>{{ networkEntities.length }} entidades, {{ networkRelations.length }} relaciones y {{ cases.length }} casos en una red compartida, organizada en {{ networkClusters.length }} grupos. Solo algunas conexiones presentan alertas activas.</p>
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
          <span class="alert-legend-note">{{ crossGroupEdges.length }} conexiones entre grupos · las insignias indican la severidad de la alerta activa</span>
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
        <p class="page-footnote"><Shield :size="13" /> Arrastra el lienzo para desplazarte, usa la rueda para acercar y arrastra los nodos para reorganizar. Una relación es una señal para investigar, no una conclusión de fraude.</p>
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
              <tr v-if="filteredCases.length === 0"><td colspan="7" class="empty-table"><FileSearch :size="22" /><strong>No hay casos que coincidan</strong><span>Usa otro nombre o cambia los filtros.</span></td></tr>
            </tbody>
          </table>
        </div>
        <button v-if="filteredCases.length > visibleCaseCount" class="show-more" @click="visibleCaseCount += 24">
          Mostrar más casos ({{ visibleCaseCount }} de {{ filteredCases.length }})
        </button>
        <p class="page-footnote"><Shield :size="13" /> Una prioridad alta indica atención prioritaria, no fraude confirmado.</p>
      </section>

      <section v-else-if="currentView === 'case'" class="view view-case">
        <div class="case-strip">
          <button class="back-link" @click="navigate('cases')"><ChevronLeft :size="15" /> Casos</button>
          <div class="case-strip-clients">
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
            <button class="icon-button" aria-label="Más acciones" @click="showToast('Las acciones quedan registradas en el historial del caso')"><MoreHorizontal :size="17" /></button>
          </div>
        </div>

        <div class="case-workspace">
          <div class="case-canvas-zone">
            <GraphCanvas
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
            <div class="case-canvas-hud">
              <span class="hud-hint"><Fingerprint :size="13" /> Arrastra nodos · rueda para zoom · clic para detalles</span>
              <span class="hud-severity" :class="riskClass(selectedCase?.risk ?? 'Baja')"><component :is="severityIcon(selectedCase?.risk ?? 'Baja')" :size="13" /> {{ selectedCase?.risk }} · {{ selectedCase?.score }}/100</span>
            </div>
          </div>

          <aside class="case-rail">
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

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('prioridad')">
                <h2>Prioridad de investigación</h2>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('prioridad') }" :size="15" />
              </button>
              <div v-show="railOpen('prioridad')" class="rail-body">
                <div class="rail-score">
                  <span class="score-gauge" :class="riskClass(selectedCase?.risk ?? 'Baja')"><strong>{{ selectedCase?.score }}</strong><small>/100</small></span>
                  <span class="rail-score-copy">
                    <span class="risk-pill" :class="riskClass(selectedCase?.risk ?? 'Baja')">{{ selectedCase?.risk }} prioridad</span>
                    <small>Señal para revisión humana, no probabilidad de fraude.</small>
                  </span>
                </div>
                <div class="rail-counts">
                  <span><strong>{{ selectedCase?.alerts.length }}</strong><small>alertas</small></span>
                  <span><strong>{{ selectedCase?.evidence.length }}</strong><small>evidencias</small></span>
                  <span><strong>{{ caseClients(selectedCase).length }}</strong><small>clientes</small></span>
                </div>
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('alertas')">
                <h2>Alertas del caso</h2>
                <span class="mono-tag">{{ selectedCase?.alerts.length }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('alertas') }" :size="15" />
              </button>
              <div v-show="railOpen('alertas')" class="rail-body">
                <article
                  v-for="alert in selectedCase?.alerts"
                  :key="alert.id"
                  class="case-alert"
                  :class="{ 'case-alert-active': alert.id === activeAlertId }"
                >
                  <div class="case-alert-top">
                    <span class="alert-severity" :class="riskClass(alert.severity)"><component :is="severityIcon(alert.severity)" :size="14" /></span>
                    <strong>{{ alert.title }}</strong>
                    <span class="risk-pill" :class="riskClass(alert.severity)">{{ alert.severity }}</span>
                  </div>
                  <p class="case-alert-trigger">{{ alert.trigger }}</p>
                  <div class="case-alert-meta">
                    <span class="tl-time compact"><span class="tl-date">{{ formatDate(alert.detectedAt) }}</span><span class="tl-clock">{{ formatTime(alert.detectedAt) }}</span></span>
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

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('evidencia')">
                <h2>Evidencia</h2>
                <span class="mono-tag">{{ selectedCase?.evidence.length }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('evidencia') }" :size="15" />
              </button>
              <div v-show="railOpen('evidencia')" class="rail-body rail-body-flush">
                <div class="evidence-list">
                  <article v-for="entry in selectedCase?.evidence" :id="`ev-${entry.id}`" :key="entry.id" class="evidence-item" :class="{ 'evidence-flash': flashEvidenceId === entry.id }">
                    <div class="evidence-marker" :class="`evidence-${entry.kind}`"><component :is="evidenceIcon(entry.kind)" :size="15" /></div>
                    <div class="evidence-content">
                      <div class="evidence-title-line"><strong>{{ entry.title }}</strong><span class="evidence-id">{{ entry.id }}</span></div>
                      <p>{{ entry.detail }}</p>
                      <div class="evidence-meta">
                        <span><Database :size="12" /> {{ entry.source }}</span>
                        <span class="tl-time compact"><span class="tl-date">{{ formatDate(entry.at) }}</span><span class="tl-clock">{{ formatTime(entry.at) }}</span></span>
                      </div>
                      <div v-if="entry.relationIds.length" class="chip-row">
                        <button v-for="relationId in entry.relationIds" :key="relationId" class="relation-chip" @click="openRelation(relationId)">
                          <component :is="evidenceIcon('network')" :size="12" /> {{ relationChip(relationId) }}
                        </button>
                      </div>
                    </div>
                    <div class="confidence"><strong>{{ entry.confidence }}<small>%</small></strong></div>
                  </article>
                </div>
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('tiempo')">
                <h2>Línea de tiempo</h2>
                <span class="mono-tag">{{ selectedCase?.timeline.length }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('tiempo') }" :size="15" />
              </button>
              <div v-show="railOpen('tiempo')" class="rail-body rail-body-flush">
                <div class="case-timeline">
                  <div v-for="(eventItem, index) in [...(selectedCase?.timeline ?? [])].sort((a, b) => b.at.localeCompare(a.at))" :key="index" class="timeline-event">
                    <span class="tl-time"><span class="tl-date">{{ formatDate(eventItem.at) }}</span><span class="tl-clock">{{ formatTime(eventItem.at) }}</span></span>
                    <strong>{{ eventItem.label }}</strong>
                  </div>
                </div>
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('clientes')">
                <h2>Clientes vinculados</h2>
                <span class="mono-tag">{{ caseClients(selectedCase).length }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('clientes') }" :size="15" />
              </button>
              <div v-show="railOpen('clientes')" class="rail-body rail-body-flush">
                <div class="client-rows">
                  <button v-for="client in caseClients(selectedCase)" :key="client.id" class="client-row" @click="openEntity(client.id)">
                    <span class="client-row-icon"><UserRound :size="15" /></span>
                    <span class="client-row-body">
                      <strong>{{ client.label }}</strong>
                      <small>{{ client.attributes.find((attribute) => attribute.label === 'Distrito')?.value ?? '—' }} · {{ clientRelationCount(selectedCase, client.id) }} relaciones · {{ clientEvidenceCount(selectedCase, client.id) }} evidencias</small>
                    </span>
                  </button>
                </div>
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('decision')">
                <h2>Decisión del especialista</h2>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('decision') }" :size="15" />
              </button>
              <div v-show="railOpen('decision')" class="rail-body">
                <div class="decision-callout"><Shield :size="14" /><span>Las relaciones son señales para investigar, no conclusiones de fraude.</span></div>
                <div class="decision-actions">
                  <button class="button button-secondary" @click="decide('Relevante', 'marcado como relevante')"><Check :size="14" /> Relevante</button>
                  <button class="button button-secondary" @click="decide('En revisión', 'información adicional solicitada')"><FileSearch :size="14" /> Solicitar info</button>
                  <button class="button button-secondary" @click="decide('Escalada', 'escalado para revisión')"><ArrowUpRight :size="14" /> Escalar</button>
                  <button class="button button-quiet" @click="decide('Descartada', 'descartado por el especialista')"><X :size="14" /> Descartar</button>
                </div>
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('resumen')">
                <h2>Resumen asistido</h2>
                <span class="ai-badge"><span></span>{{ aiState === 'ready' ? 'IA' : 'LOCAL' }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('resumen') }" :size="15" />
              </button>
              <div v-show="railOpen('resumen')" class="rail-body">
                <div v-if="aiSummary" class="ai-summary">
                  <p>{{ aiSummary }}</p>
                  <div class="citation-note"><FileCheck2 :size="13" /> Contrasta las referencias con las evidencias del caso antes de actuar.</div>
                  <small v-if="aiModel" class="ai-model">Modelo: {{ aiModel }}</small>
                </div>
                <div v-else class="assistant-empty"><p>Prepara un resumen breve a partir de la evidencia registrada y sus fuentes.</p><span>Sin acceso al modelo, se usa una explicación local.</span></div>
                <button class="button button-ai" :disabled="aiState === 'loading'" @click="analyzeCase">
                  <LoaderCircle v-if="aiState === 'loading'" :size="14" class="spin" /><Sparkles v-else :size="14" />
                  {{ aiState === 'loading' ? 'Preparando…' : aiSummary ? 'Generar de nuevo' : 'Preparar resumen' }}
                </button>
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('factores')">
                <h2>Factores de prioridad</h2>
                <span class="mono-tag">v{{ configVersion }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('factores') }" :size="15" />
              </button>
              <div v-show="railOpen('factores')" class="rail-body">
                <div class="factor-list compact-factors">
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
              </div>
            </section>

            <section class="panel rail-panel">
              <button class="rail-head" @click="toggleRail('historial')">
                <h2>Historial de revisión</h2>
                <span class="mono-tag">{{ auditLog.filter((entry) => entry.text.includes(selectedCase?.id ?? '')).length }}</span>
                <ChevronDown class="rail-chevron" :class="{ 'rail-chevron-closed': !railOpen('historial') }" :size="15" />
              </button>
              <div v-show="railOpen('historial')" class="rail-body rail-body-flush">
                <div class="case-history-list">
                  <div v-for="entry in auditLog.filter((item) => item.text.includes(selectedCase?.id ?? '')).slice(0, 5)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
                  <div v-if="!auditLog.some((entry) => entry.text.includes(selectedCase?.id ?? ''))" class="history-empty">Aún no hay decisiones registradas para este caso.</div>
                </div>
              </div>
            </section>
          </aside>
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
                <span class="tl-time compact"><span class="tl-date">{{ formatDate(alert.detectedAt) }}</span><span class="tl-clock">{{ formatTime(alert.detectedAt) }}</span></span>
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
            <div class="eyebrow"><span class="eyebrow-dot"></span> PIPELINE AUTOMATIZADO · TIEMPO REAL</div>
            <h1>Sistema en vivo</h1>
            <p>La red se actualiza de forma continua: los agentes incorporan y relacionan información, verifican fuentes, buscan indicadores de riesgo y generan alertas para el supervisor.</p>
          </div>
          <div class="live-progress">
            <span class="mono-tag">{{ enginePhase === 'inicial' ? `FASE INICIAL ${Math.min(engineStepIndex, simulationSteps.length)}/${simulationSteps.length}` : `MODO CONTINUO · CICLO ${engineCycle}` }}</span>
            <span class="status-pill" :class="enginePaused ? 'status-pending' : 'status-review'"><span></span>{{ enginePaused ? 'En pausa' : 'Ejecutando' }}</span>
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
              <h2>Actividad de la red</h2>
              <span class="mono-tag">{{ engineLog.length }} eventos · {{ liveEntities.length }} entidades nuevas</span>
            </div>
            <div class="live-log" aria-live="polite">
              <div v-for="entry in engineLog" :key="entry.id" class="live-log-entry" :class="`live-${entry.kind}`">
                <span class="live-log-icon"><component :is="agentIcons[entry.kind]" :size="13" /></span>
                <span class="live-log-body">
                  <strong>{{ agentLabels[entry.kind] }} <small>{{ entry.at }}</small></strong>
                  <span>{{ entry.text }}</span>
                </span>
              </div>
              <div v-if="!engineLog.length" class="live-empty">
                <Zap :size="20" />
                <strong>Iniciando pipeline</strong>
                <span>Los agentes comienzan a incorporar datos y actualizar la red.</span>
              </div>
            </div>
            <div class="live-controls">
              <button class="button button-secondary" @click="toggleEnginePause">
                <Play v-if="enginePaused" :size="14" /><Pause v-else :size="14" />
                {{ enginePaused ? 'Reanudar' : 'Pausar' }}
              </button>
              <button class="button button-quiet" @click="resetEngine"><RotateCcw :size="14" /> Reiniciar</button>
              <label class="select-control live-speed">
                <span>Velocidad</span>
                <select v-model.number="engineSpeed" aria-label="Velocidad del pipeline">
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
            <div class="eyebrow"><span class="eyebrow-dot"></span> CALIDAD DEL MODELO</div>
            <h1>Validación</h1>
            <p>Métricas de precisión, calibración de umbrales, salud de alertas y comparación entre versiones de configuración.</p>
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
              <div class="panel-head"><div><h2>Calibración de umbrales</h2><p>Distribución de casos según el umbral de prioridad alta</p></div><span class="mono-tag">CALIBRACIÓN</span></div>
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
              <div class="panel-head"><div><h2>Salud de alertas</h2><p>Estado operativo de la cola de detección</p></div><ShieldAlert :size="16" class="muted-icon" /></div>
              <div class="health-rows">
                <div class="health-row"><span>Pendientes de revisión</span><strong>{{ alertHealth.pendientes }}</strong></div>
                <div class="health-row"><span>Confirmadas relevantes</span><strong>{{ alertHealth.relevantes }}</strong></div>
                <div class="health-row"><span>Descartadas tras revisión</span><strong>{{ alertHealth.descartadas }}</strong></div>
                <div class="health-row"><span>Tasa de descarte</span><strong>{{ alertHealth.dismissalRate }}%</strong></div>
              </div>
              <div class="calibration-note"><Shield :size="13" /> La revisión humana confirma o descarta cada alerta; ninguna decisión es automática.</div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Matriz de escenarios</h2><p>Clasificación de la base etiquetada</p></div></div>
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
              <div class="panel-head"><div><h2>Comparación entre versiones</h2><p>Línea base frente a la versión vigente v{{ configVersion }}</p></div><Activity :size="16" class="muted-icon" /></div>
              <div class="comparison-rows">
                <div class="comparison-row comparison-header"><span>Métrica</span><span>Base</span><span>v{{ configVersion }}</span><span>Tendencia</span></div>
                <div class="comparison-row"><span>Precisión</span><strong>{{ Math.round(baselineVersionMetrics.precision * 100) }}%</strong><strong>{{ Math.round(demoMetrics.precision * 100) }}%</strong><span class="trend-up"><ArrowUpRight :size="13" /> +{{ Math.round((demoMetrics.precision - baselineVersionMetrics.precision) * 100) }} pp</span></div>
                <div class="comparison-row"><span>Recall</span><strong>{{ Math.round(baselineVersionMetrics.recall * 100) }}%</strong><strong>{{ Math.round(demoMetrics.recall * 100) }}%</strong><span class="trend-up"><ArrowUpRight :size="13" /> +{{ Math.round((demoMetrics.recall - baselineVersionMetrics.recall) * 100) }} pp</span></div>
                <div class="comparison-row"><span>F1</span><strong>{{ Math.round(baselineVersionMetrics.f1 * 100) }}%</strong><strong>{{ Math.round(demoMetrics.f1 * 100) }}%</strong><span class="trend-up"><ArrowUpRight :size="13" /> +{{ Math.round((demoMetrics.f1 - baselineVersionMetrics.f1) * 100) }} pp</span></div>
                <div class="comparison-row"><span>Falsos positivos</span><strong>{{ Math.round(baselineVersionMetrics.falsePositiveRate * 100) }}%</strong><strong>{{ Math.round(demoMetrics.falsePositiveRate * 100) }}%</strong><span class="trend-down"><ArrowUpRight :size="13" /> −{{ Math.round((baselineVersionMetrics.falsePositiveRate - demoMetrics.falsePositiveRate) * 100) }} pp</span></div>
              </div>
              <div class="calibration-note"><CircleHelp :size="13" /> Comparación frente a la línea base de calibración del modelo.</div>
            </section>

            <section class="panel">
              <div class="panel-head"><div><h2>Registro de validaciones</h2><p>Últimas ejecuciones sobre la base etiquetada</p></div></div>
              <div class="case-history-list">
                <div v-for="entry in auditLog.slice(0, 6)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
              </div>
            </section>

            <section class="panel contrast-panel-flat">
              <div class="panel-head"><div><h2>Contraste de contextos</h2><p>Casos parecidos, decisiones distintas</p></div><span class="mono-tag">CONTEXTO</span></div>
              <div class="contrast-cases contrast-cases-compact">
                <article class="contrast-case contrast-alert">
                  <div class="contrast-top"><span class="contrast-icon"><ShieldAlert :size="15" /></span><span class="status-pill status-pending"><span></span>Revisar</span></div>
                  <h3>Dispositivo compartido, alta recurrencia</h3>
                  <p>Tres clientes usan el mismo dispositivo en 22 horas y comparten un contacto no declarado.</p>
                  <button class="contrast-open" @click="openCaseById('R-2841')">Ver el caso <ArrowRight :size="13" /></button>
                </article>
                <div class="contrast-divider"><span>VS</span></div>
                <article class="contrast-case contrast-legitimate">
                  <div class="contrast-top"><span class="contrast-icon contrast-icon-green"><UsersRound :size="15" /></span><span class="status-pill status-relevant"><span></span>Contextualizado</span></div>
                  <h3>Dirección compartida, vínculo declarado</h3>
                  <p>Dos clientes comparten domicilio, declaran parentesco y usan dispositivos distintos.</p>
                  <button class="contrast-open" @click="openCaseById('R-2836')">Ver el caso <ArrowRight :size="13" /></button>
                </article>
              </div>
            </section>
          </div>
        </div>
        <p class="page-footnote"><Shield :size="13" /> Las métricas orientan la calibración del modelo y no constituyen criterios oficiales de la entidad.</p>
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
              <div class="inline-note"><CircleHelp :size="14" /><span>Valores de referencia: conectividad 25 %, estructura 20 %, comportamiento 20 %, evidencia 15 % y reglas 20 %.</span></div>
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
                <div><span>Casos con puntaje distinto</span><strong>{{ changedScoreCount }}<small> de {{ configurationPreview.length }}</small></strong></div>
              </div>
              <label class="justification-field"><span>Justificación del cambio</span><textarea v-model="configJustification" rows="2" maxlength="180" placeholder="Ej.: reducir el peso de coincidencias débiles para bajar falsos positivos"></textarea></label>
              <label class="approval-check"><input v-model="supervisorApproval" type="checkbox" /><span><strong>Aprobación de supervisor</strong><small>La aprobación se registra junto con la versión guardada.</small></span></label>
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
              <button class="button button-tertiary" @click="navigate('validation')"><Activity :size="14" /> Ver validación</button>
            </section>
            <section class="panel">
              <div class="panel-head"><div><h2>Historial de versiones</h2><p>Cambios guardados</p></div></div>
              <div class="version-rows">
                <div class="version-row"><span class="version-dot"></span><span><strong>v{{ configVersion }} · configuración actual</strong><small>{{ configurationChanged ? 'Cambios sin guardar' : 'Activa' }}</small></span></div>
                <div v-for="entry in auditLog.filter((item) => item.type === 'config').slice(0, 3)" :key="entry.id" class="version-row">
                  <span class="version-dot version-dot-old"></span><span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></span>
                </div>
              </div>
            </section>
            <div class="local-data-actions">
              <span><Database :size="14" /> Los cambios y decisiones se guardan en este navegador.</span>
              <button class="text-button" @click="resetDemoData">Restaurar red inicial</button>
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
            <div class="panel-head"><div><h2>Registro de auditoría</h2><p>Todas las acciones registradas</p></div><button class="button button-secondary button-compact" @click="downloadAudit"><Download :size="14" /> Exportar</button></div>
            <div class="case-history-list audit-full">
              <div v-for="entry in auditLog.slice(0, 12)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
            </div>
          </section>

          <div class="local-data-actions governance-note">
            <span><Database :size="14" /> Los cambios y decisiones se guardan en este navegador.</span>
            <button class="text-button" @click="resetDemoData">Restaurar red inicial</button>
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
        <p>Selecciona un CSV o JSON para revisar su estructura. La validación se procesa únicamente en este navegador.</p>
        <div class="import-dropzone"><Database :size="22" /><strong>CSV o JSON</strong><span>Se procesa únicamente en este navegador</span><button class="button button-secondary" @click="triggerImport"><Upload :size="14" /> Seleccionar archivo</button></div>
        <div v-if="importMessage" class="import-result" :class="{ 'import-error': /faltan|no compatible|error|debe|duplicad|comillas|vacíos/i.test(importMessage) }"><Check v-if="!/faltan|no compatible|error|debe|duplicad|comillas|vacíos/i.test(importMessage)" :size="14" /><AlertTriangle v-else :size="14" />{{ importMessage }}</div>
        <div class="modal-footer"><span><Shield :size="13" /> Validación local, sin envío a servicios externos</span><button class="button button-primary" @click="showImport = false">Listo</button></div>
      </section>
    </div>

    <div v-if="toastMessage" class="toast-message" role="status"><Check :size="15" /> {{ toastMessage }}</div>
  </div>
</template>
