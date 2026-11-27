<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Activity, AlertTriangle, ArrowUpRight, Bell, Check, CheckCheck,
  ChevronDown, ChevronLeft, CircleHelp, Clock3, Command, Database, Download,
  FileCheck2, FileSearch, Filter, Fingerprint, GitBranch, LayoutDashboard, LoaderCircle,
  Menu, MoreHorizontal, Network, Plus, Search, Settings2, Shield, ShieldAlert,
  SlidersHorizontal, Sparkles, Upload, UserRound, UsersRound, X,
} from '@lucide/vue'
import {
  createDemoCases, demoMetrics, demoValidationCounts, initialWeights, seedCases, seedGraph,
  type AlertCase, type CaseStatus, type GraphNode, type RiskLevel,
} from './data'

type ViewName = 'overview' | 'alerts' | 'network' | 'validation' | 'settings' | 'case'
type WeightKey = keyof typeof initialWeights

interface AuditEntry {
  id: string
  text: string
  time: string
  type: 'decision' | 'system' | 'config'
}

const navItems: { id: Exclude<ViewName, 'case'>; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'alerts', label: 'Alertas', icon: ShieldAlert },
  { id: 'network', label: 'Explorador de redes', icon: Network },
  { id: 'validation', label: 'Validación', icon: Activity },
  { id: 'settings', label: 'Configuración', icon: Settings2 },
]

const weightLabels: Record<WeightKey, string> = {
  conectividad: 'Conectividad',
  estructura: 'Estructura de red',
  comportamiento: 'Comportamiento',
  evidencia: 'Consistencia de evidencia',
  reglas: 'Reglas de riesgo',
}

const cases = ref<AlertCase[]>(createDemoCases())
const currentView = ref<ViewName>('overview')
const selectedCaseId = ref('R-2841')
const searchTerm = ref('')
const riskFilter = ref<'Todas' | RiskLevel>('Todas')
const statusFilter = ref<'Todos' | CaseStatus>('Todos')
const toastMessage = ref('')
const toastTimer = ref<number>()
const mobileMenuOpen = ref(false)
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
const configurationChanged = computed(() =>
  JSON.stringify(weights.value) !== JSON.stringify(savedWeights.value)
  || riskThreshold.value !== savedThreshold.value
  || ruleEnabled.value !== savedRuleEnabled.value,
)
const thresholdValid = computed(() => riskThreshold.value >= 40 && riskThreshold.value <= 95)
const configurationPreview = computed(() => cases.value.map((item) => {
  const score = calculateScore(item, weights.value, ruleEnabled.value)
  return { id: item.id, score, risk: score >= riskThreshold.value ? 'Alta' : score >= 45 ? 'Media' : 'Baja' }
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
const openNavLabel = computed(() => navItems.find((item) => item.id === currentView.value)?.label ?? 'Expediente')
const hasHighAlert = computed(() => cases.value.some((item) => item.risk === 'Alta' && item.status === 'Pendiente'))
const todayLabel = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date()).toLocaleUpperCase('es')
const trendBars = [38, 54, 46, 68, 56, 78, 64, 91, 72, 86, 68, 95]

function showToast(message: string) {
  toastMessage.value = message
  window.clearTimeout(toastTimer.value)
  toastTimer.value = window.setTimeout(() => (toastMessage.value = ''), 3200)
}

function navigate(view: ViewName) {
  currentView.value = view
  mobileMenuOpen.value = false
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
  mobileMenuOpen.value = false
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
  const facts = selectedCase.value.evidence.map((entry) => `${entry.id}: ${entry.title} (${entry.confidence}% de confianza)`).join('; ')
  aiSummary.value = `El expediente ${selectedCase.value.id} presenta ${selectedCase.value.connections} conexiones relevantes y una prioridad de revisión de ${selectedCase.value.score}/100. La evidencia disponible registra ${facts}. Estos hallazgos son señales para revisión; no confirman fraude. Se recomienda validar el contexto de los vínculos antes de determinar los siguientes pasos.`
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
  if (node.type === 'application') return '#F5A623'
  if (node.type === 'device' || node.type === 'phone') return '#8B8B96'
  if (node.type === 'address') return '#10B981'
  return '#A78BFA'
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
  currentView.value = 'overview'
  activeGraphNode.value = ''
  addAudit('Dataset sintético de demostración restaurado', 'system')
  showToast('Datos de demostración restaurados')
}

function globalSearchKey(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    document.querySelector<HTMLInputElement>('#global-search')?.focus()
  }
  if (event.key === 'Escape') {
    isSearchFocused.value = false
    showNotifications.value = false
    mobileMenuOpen.value = false
  }
}

function deferSearchBlur() {
  window.setTimeout(() => (isSearchFocused.value = false), 140)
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
    <aside class="sidebar" :class="{ 'sidebar-open': mobileMenuOpen }">
      <div class="brand-lockup">
        <div class="brand-mark"><GitBranch :size="19" :stroke-width="1.8" /></div>
        <div class="brand-copy">
          <strong>trama<span>.</span></strong>
          <small>INTELIGENCIA DE REDES</small>
        </div>
        <button class="icon-button sidebar-close" aria-label="Cerrar menú" @click="mobileMenuOpen = false"><X :size="18" /></button>
      </div>

      <div class="workspace-switcher">
        <div class="workspace-avatar">CT</div>
        <div class="workspace-info"><strong>Caja Trujillo</strong><span>Entorno de demostración</span></div>
        <ChevronDown :size="15" class="muted-icon" />
      </div>

      <div class="nav-label">Espacio de trabajo</div>
      <nav class="primary-nav" aria-label="Navegación principal">
        <button
          v-for="item in navItems"
          :key="item.id"
          class="nav-item"
          :class="{ 'nav-active': currentView === item.id }"
          @click="navigate(item.id)"
        >
          <component :is="item.icon" :size="18" :stroke-width="1.8" />
          <span>{{ item.label }}</span>
          <span v-if="item.id === 'alerts' && openCases.length" class="nav-count">{{ openCases.length }}</span>
        </button>
      </nav>

      <div class="sidebar-lower">
        <div class="data-source">
          <div class="data-source-icon"><Database :size="15" /></div>
          <div><strong>Datos sintéticos</strong><span>Dataset local · actualizado</span></div>
          <span class="live-dot" aria-label="Activo"></span>
        </div>
        <div class="sidebar-divider"></div>
        <button class="user-profile" @click="showToast('Sesión demostrativa · rol: analista de riesgo')">
          <div class="profile-avatar">AR</div>
          <div class="profile-copy"><strong>Analista de riesgo</strong><span>Acceso de demostración</span></div>
          <MoreHorizontal :size="17" class="muted-icon" />
        </button>
      </div>
    </aside>

    <button v-if="mobileMenuOpen" class="mobile-backdrop" aria-label="Cerrar menú" @click="mobileMenuOpen = false"></button>

    <div class="workspace">
      <header class="topbar">
        <button class="icon-button mobile-menu-inline" aria-label="Abrir menú" @click="mobileMenuOpen = true"><Menu :size="19" /></button>
        <div class="breadcrumbs">
          <button v-if="currentView === 'case'" class="breadcrumb-back" @click="navigate('alerts')"><ChevronLeft :size="16" /> Alertas</button>
          <span v-else class="breadcrumb-root">Riesgo &amp; prevención</span>
          <span class="crumb-slash">/</span>
          <span class="breadcrumb-current">{{ currentView === 'case' ? selectedCase?.id : openNavLabel }}</span>
        </div>

        <div class="topbar-actions">
          <div class="global-search" :class="{ 'search-focused': isSearchFocused }">
            <Search :size="16" />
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
          <div class="topbar-status"><span class="live-dot"></span><span>Entorno demo</span></div>
          <div class="notification-wrap">
            <button class="icon-button notification-button" aria-label="Notificaciones" @click="showNotifications = !showNotifications">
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
          <button class="button button-primary button-new-review" @click="startNextReview"><Plus :size="16" /> Iniciar revisión</button>
        </div>
      </header>

      <main class="main-content">
        <section v-if="currentView === 'overview'" class="page-view">
          <div class="page-heading overview-heading">
            <div>
              <div class="eyebrow"><span class="eyebrow-dot"></span> {{ todayLabel }}</div>
              <h1>Panorama de riesgo</h1>
              <p>Las relaciones relevantes, a simple vista.</p>
            </div>
            <button class="button button-secondary" @click="showImport = true"><Upload :size="15" /> Cargar datos</button>
          </div>

          <div class="demo-disclaimer"><Shield :size="15" /><span>Demostración con datos sintéticos. Las alertas orientan la revisión y no confirman fraude.</span><button aria-label="Más información sobre los datos" @click="showToast('Este prototipo no utiliza datos de clientes ni se conecta a sistemas institucionales.')"><CircleHelp :size="15" /></button></div>

          <div class="metric-grid" aria-label="Indicadores de riesgo">
            <article class="metric-card">
              <div class="metric-top"><span>Alertas abiertas</span><div class="metric-symbol metric-red"><ShieldAlert :size="16" /></div></div>
              <div class="metric-bottom"><strong>{{ openCases.length }}</strong><span class="metric-change"><ArrowUpRight :size="13" /> 2 nuevas hoy</span></div>
              <div class="metric-foot">requieren revisión humana</div>
            </article>
            <article class="metric-card">
              <div class="metric-top"><span>Prioridad alta</span><div class="metric-symbol metric-amber"><AlertTriangle :size="16" /></div></div>
              <div class="metric-bottom"><strong>{{ highPriorityCases.length }}</strong><span class="metric-tag">ATENCIÓN PRIORITARIA</span></div>
              <div class="metric-foot">de {{ cases.length }} casos analizados</div>
            </article>
            <article class="metric-card">
              <div class="metric-top"><span>Evidencia verificable</span><div class="metric-symbol metric-green"><CheckCheck :size="16" /></div></div>
              <div class="metric-bottom"><strong>{{ Math.round(demoMetrics.verifiedEvidence * 100) }}<small>%</small></strong><span class="metric-change metric-neutral">escenarios sintéticos</span></div>
              <div class="metric-foot">con fuente y nivel de confianza</div>
            </article>
            <article class="metric-card">
              <div class="metric-top"><span>Tiempo de investigación</span><div class="metric-symbol metric-purple"><Clock3 :size="16" /></div></div>
              <div class="metric-bottom"><strong>{{ demoMetrics.investigationMinutes }}<small> min</small></strong><span class="metric-change metric-neutral">estimado en demo</span></div>
              <div class="metric-foot">por expediente priorizado</div>
            </article>
          </div>

          <div class="overview-grid">
            <section class="panel priority-panel">
              <div class="panel-heading">
                <div><h2>Alertas que requieren atención</h2><p>Ordenadas por prioridad de investigación</p></div>
                <button class="text-button" @click="navigate('alerts')">Ver todas <ChevronDown :size="14" class="rotate-neg" /></button>
              </div>
              <div class="priority-list">
                <button v-for="item in [...cases].sort((a, b) => b.score - a.score).slice(0, 4)" :key="item.id" class="priority-row" @click="openCase(item)">
                  <span class="priority-indicator" :class="riskClass(item.risk)"></span>
                  <span class="priority-person"><strong>{{ item.applicant }}</strong><small>{{ item.id }} <span class="row-separator">/</span> {{ item.type }}</small></span>
                  <span class="priority-district">{{ item.district }}</span>
                  <span class="priority-score"><strong>{{ item.score }}</strong><small>PRIORIDAD</small></span>
                  <ChevronDown :size="15" class="priority-chevron" />
                </button>
              </div>
              <button class="panel-footer-link" @click="navigate('alerts')"><FileSearch :size="15" /> Abrir bandeja de alertas <span>{{ openCases.length }} abiertos</span></button>
            </section>

            <section class="panel trend-panel">
              <div class="panel-heading">
                <div><h2>Actividad de alertas</h2><p>Últimos 12 periodos · simulación</p></div>
                <button class="icon-button small" aria-label="Información de actividad" @click="showToast('Tendencia sintética de alertas detectadas. No representa resultados históricos reales.')"><CircleHelp :size="15" /></button>
              </div>
              <div class="chart-legend"><span class="legend-square"></span> Detectadas <span class="chart-period">ÚLTIMOS 12 PERIODOS</span></div>
              <div class="bar-chart" role="img" aria-label="Gráfico de barras de alertas sintéticas">
                <div v-for="(value, index) in trendBars" :key="index" class="chart-column">
                  <span class="bar-value" :class="{ 'bar-current': index === trendBars.length - 1 }" :style="{ height: `${value}%` }"></span>
                </div>
              </div>
              <div class="chart-axis"><span>01 NOV</span><span>10 NOV</span><span>20 NOV</span><span>27 NOV</span></div>
              <div class="trend-callout"><span class="trend-callout-mark"><ArrowUpRight :size="14" /></span><span><strong>Actividad de demostración</strong><small>Los datos se generan localmente para ilustrar tendencias.</small></span></div>
            </section>
          </div>

          <div class="bottom-grid">
            <section class="panel network-preview-panel">
              <div class="panel-heading">
                <div><h2>Una red, distintas historias</h2><p>Explora conexiones que requieren contexto</p></div>
                <button class="text-button" @click="navigate('network')">Explorar red <ChevronDown :size="14" class="rotate-neg" /></button>
              </div>
              <button class="network-preview" @click="openCase(cases[0])" aria-label="Abrir grafo de la alerta R-2841">
                <div class="preview-lines" aria-hidden="true">
                  <svg viewBox="0 0 440 170" preserveAspectRatio="xMidYMid meet">
                    <path d="M90 80 L180 42 L265 90 L340 40 M180 42 L235 138 L340 40 M90 80 L235 138 L380 118 M265 90 L380 118" />
                    <circle cx="90" cy="80" r="7" /><circle cx="180" cy="42" r="5" /><circle cx="265" cy="90" r="7" /><circle cx="340" cy="40" r="5" /><circle cx="235" cy="138" r="6" /><circle cx="380" cy="118" r="5" />
                  </svg>
                </div>
                <span class="preview-node-label preview-label-a">Solicitud R-2841</span>
                <span class="preview-node-label preview-label-b">Dispositivo DEV-7K2</span>
                <span class="preview-node-label preview-label-c">Contacto</span>
                <span class="preview-overlay-tag"><Network :size="13" /> 8 relaciones vinculadas</span>
              </button>
            </section>
            <section class="panel audit-panel">
              <div class="panel-heading"><div><h2>Registro de actividad</h2><p>Decisiones y cambios recientes</p></div><button class="icon-button small" aria-label="Ver más actividad" @click="showNotifications = true"><MoreHorizontal :size="16" /></button></div>
              <div class="audit-list">
                <div v-for="entry in auditLog.slice(0, 3)" :key="entry.id" class="audit-row">
                  <span class="audit-icon" :class="`log-${entry.type}`"><Check v-if="entry.type === 'decision'" :size="13" /><Settings2 v-else-if="entry.type === 'config'" :size="13" /><Activity v-else :size="13" /></span>
                  <span class="audit-copy"><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></span>
                </div>
              </div>
            </section>
          </div>
          <p class="page-footnote"><Shield :size="13" /> Los resultados son simulados y no representan el desempeño histórico de Caja Trujillo.</p>
        </section>

        <section v-else-if="currentView === 'alerts'" class="page-view">
          <div class="page-heading">
            <div><div class="eyebrow"><span class="eyebrow-dot"></span> COLA DE INVESTIGACIÓN</div><h1>Alertas</h1><p>Revisa las señales, contrasta el contexto y registra una decisión.</p></div>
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
                  <td><span class="table-person"><span class="person-dot" :class="riskClass(item.risk)"><UserRound :size="15" /></span><span><strong>{{ item.applicant }}</strong><small>{{ item.id }} · {{ item.created }}</small></span></span></td>
                  <td><span class="pattern-title">{{ item.type }}</span><small class="pattern-sub">{{ item.connections }} relaciones</small></td>
                  <td>{{ item.district }}</td>
                  <td><span class="risk-score"><strong>{{ item.score }}</strong><span class="risk-pill" :class="riskClass(item.risk)">{{ item.risk }}</span></span></td>
                  <td><span class="status-pill" :class="statusClass(item.status)"><span></span>{{ item.status }}</span></td>
                  <td><button class="icon-button row-open" :aria-label="`Abrir expediente ${item.id}`"><ChevronDown :size="15" class="rotate-neg" /></button></td>
                </tr>
                <tr v-if="filteredCases.length === 0"><td colspan="6" class="empty-table"><FileSearch :size="20" /><strong>No hay alertas que coincidan</strong><span>Prueba con otro nombre o cambia los filtros.</span></td></tr>
              </tbody>
            </table>
          </div>
          <div class="table-disclaimer"><Shield :size="14" /> Una prioridad alta indica atención prioritaria, no fraude confirmado.</div>
        </section>

        <section v-else-if="currentView === 'case'" class="page-view case-view">
          <div class="case-heading">
            <div>
              <div class="eyebrow case-eyebrow"><button @click="navigate('alerts')">ALERTAS</button><span>/</span>{{ selectedCase?.id }}</div>
              <div class="case-title-line"><div><h1>{{ selectedCase?.applicant }}</h1><p>{{ selectedCase?.id }} <span class="row-separator">·</span> {{ selectedCase?.product }} <span class="row-separator">·</span> {{ selectedCase?.district }}</p></div><span class="status-pill" :class="statusClass(selectedCase?.status ?? 'Pendiente')"><span></span>{{ selectedCase?.status }}</span></div>
            </div>
            <div class="case-header-actions"><button class="button button-secondary" @click="downloadReport"><Download :size="15" /> Exportar</button><button class="icon-button" aria-label="Más acciones" @click="showToast('Expediente sintético · las acciones quedan registradas en el historial')"><MoreHorizontal :size="17" /></button></div>
          </div>

          <div class="case-score-strip">
            <div class="score-main"><span class="score-gauge" :class="riskClass(selectedCase?.risk ?? 'Baja')"><strong>{{ selectedCase?.score }}</strong><small>/100</small></span><span><strong>Prioridad de investigación</strong><small>Señal para revisión humana · no probabilidad de fraude</small></span></div>
            <div class="score-detail"><span class="risk-pill" :class="riskClass(selectedCase?.risk ?? 'Baja')">{{ selectedCase?.risk }} prioridad</span><span>Detectada {{ selectedCase?.created }}</span></div>
          </div>

          <div class="case-detail-grid">
            <section class="panel graph-panel">
              <div class="panel-heading">
                <div><h2>Conexiones del expediente</h2><p>{{ graph.nodes.length }} entidades <span class="row-separator">·</span> {{ graph.edges.length }} relaciones</p></div>
                <button class="button button-tertiary button-compact" @click="navigate('network')"><Network :size="14" /> Vista ampliada</button>
              </div>
              <div class="graph-canvas">
                <svg viewBox="0 0 100 100" role="img" :aria-label="`Grafo de relaciones del expediente ${selectedCase?.id}`">
                  <g class="graph-edges">
                    <g v-for="edge in graph.edges" :key="`${edge.from}-${edge.to}`">
                      <line
                        :x1="graph.nodes.find((node) => node.id === edge.from)?.x"
                        :y1="graph.nodes.find((node) => node.id === edge.from)?.y"
                        :x2="graph.nodes.find((node) => node.id === edge.to)?.x"
                        :y2="graph.nodes.find((node) => node.id === edge.to)?.y"
                        :class="{ 'edge-active': activeGraphNode === edge.from || activeGraphNode === edge.to }"
                      />
                    </g>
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
                    <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 3.6 : 3" :fill="nodeColor(node)" />
                    <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 5.2 : 4.5" class="graph-node-ring" />
                    <text :x="node.x" :y="node.y + (node.y < 45 ? -6 : 8)" text-anchor="middle">{{ node.label }}</text>
                  </g>
                </svg>
                <div v-if="graphNode" class="graph-selection"><span class="selection-dot" :style="{ background: nodeColor(graphNode) }"></span><strong>{{ graphNode.label }}</strong><small>{{ graphNode.type }} · seleccionada</small><button class="icon-button small" aria-label="Quitar selección" @click="activeGraphNode = ''"><X :size="13" /></button></div>
                <div class="graph-legend">
                  <span><i class="legend-person"></i>Persona</span><span><i class="legend-application"></i>Solicitud</span><span><i class="legend-contact"></i>Contacto</span><span><i class="legend-address"></i>Dirección</span>
                </div>
              </div>
              <div class="graph-caption"><Fingerprint :size="14" /><span>Selecciona un nodo para revisar la entidad. El nivel de confianza indica la calidad del vínculo.</span></div>
            </section>

            <section class="panel score-breakdown">
              <div class="panel-heading"><div><h2>Factores de prioridad</h2><p>Configuración demostrativa v{{ configVersion }}</p></div><button class="icon-button small" aria-label="Información de factores" @click="showToast('Puntaje de priorización configurable; no equivale a probabilidad de culpabilidad.')"><CircleHelp :size="15" /></button></div>
              <div class="factor-list">
                <div v-for="factor in [
                  { label: 'Conectividad', value: Math.min(100, selectedCase.score + 2), weight: `${weights.conectividad}%`, color: 'red' },
                  { label: 'Estructura de red', value: Math.max(20, selectedCase.score - 9), weight: `${weights.estructura}%`, color: 'amber' },
                  { label: 'Comportamiento', value: Math.max(18, selectedCase.score - 4), weight: `${weights.comportamiento}%`, color: 'purple' },
                  { label: 'Consistencia de evidencia', value: Math.min(99, selectedCase.evidence[0]?.confidence ?? 60), weight: `${weights.evidencia}%`, color: 'green' },
                  { label: 'Reglas de riesgo', value: selectedCase.evidence.some((entry) => entry.type === 'rule') ? 88 : Math.max(16, selectedCase.score - 16), weight: `${weights.reglas}%`, color: 'blue' },
                ]" :key="factor.label" class="factor-row">
                  <div class="factor-label"><span>{{ factor.label }}</span><span>{{ factor.weight }} <small>peso</small></span></div>
                  <div class="factor-meter"><span :class="`meter-${factor.color}`" :style="{ width: `${factor.value}%` }"></span></div>
                </div>
              </div>
              <button class="factor-config-link" @click="navigate('settings')"><SlidersHorizontal :size="14" /> Ajustar ponderaciones</button>
            </section>
          </div>

          <section class="panel evidence-panel">
            <div class="panel-heading evidence-heading"><div><h2>Evidencia que explica la alerta</h2><p>Datos trazables, fuentes y confianza del vínculo</p></div><span class="evidence-total">{{ selectedCase?.evidence.length }} evidencias</span></div>
            <div class="evidence-list">
              <article v-for="entry in selectedCase?.evidence" :key="entry.id" class="evidence-item">
                <div class="evidence-marker" :class="`evidence-${entry.type}`"><Network v-if="entry.type === 'network'" :size="15" /><Activity v-else-if="entry.type === 'behavior'" :size="15" /><ShieldAlert v-else-if="entry.type === 'rule'" :size="15" /><UsersRound v-else :size="15" /></div>
                <div class="evidence-content"><div class="evidence-title-line"><strong>{{ entry.title }}</strong><span class="evidence-id">{{ entry.id }}</span></div><p>{{ entry.detail }}</p><div class="evidence-meta"><span><Database :size="12" /> {{ entry.source }}</span><span><Clock3 :size="12" /> {{ entry.age }}</span></div></div>
                <div class="confidence"><strong>{{ entry.confidence }}<small>%</small></strong><span>confianza</span></div>
              </article>
            </div>
          </section>

          <div class="investigation-grid">
            <section class="panel assistant-panel">
              <div class="panel-heading"><div class="assistant-heading-icon"><Sparkles :size="16" /><span><h2>Resumen asistido</h2><p>El modelo organiza la evidencia para revisión</p></span></div><span class="ai-badge"><span></span>{{ aiState === 'ready' ? 'OPENROUTER' : 'ASISTENTE' }}</span></div>
              <div v-if="aiSummary" class="ai-summary"><p>{{ aiSummary }}</p><div class="citation-note"><FileCheck2 :size="13" /> Contrasta las referencias con las evidencias del expediente antes de actuar.</div><small v-if="aiModel" class="ai-model">Modelo: {{ aiModel }}</small></div>
              <div v-else class="assistant-empty"><p>Prepara un resumen breve a partir de la evidencia registrada y sus fuentes.</p><span>Sin acceso al modelo, se usa una explicación local determinista.</span></div>
              <button class="button button-ai" :disabled="aiState === 'loading'" @click="analyzeCase">
                <LoaderCircle v-if="aiState === 'loading'" :size="15" class="spin" /><Sparkles v-else :size="15" />
                {{ aiState === 'loading' ? 'Preparando análisis…' : aiSummary ? 'Generar de nuevo' : 'Preparar resumen de investigación' }}
              </button>
            </section>
            <section class="panel decision-panel">
              <div class="panel-heading"><div><h2>Revisión del especialista</h2><p>La decisión final siempre es humana</p></div><UserRound :size="17" class="muted-icon" /></div>
              <div class="decision-callout"><Shield :size="15" /><span>Las relaciones son señales para investigar, no conclusiones de fraude.</span></div>
              <div class="decision-actions">
                <button class="button button-secondary" @click="decide('Relevante', 'marcada como relevante')"><Check :size="15" /> Marcar relevante</button>
                <button class="button button-secondary" @click="decide('En revisión', 'información adicional solicitada')"><FileSearch :size="15" /> Solicitar información</button>
                <button class="button button-secondary" @click="decide('Escalada', 'escalada para revisión')"><ArrowUpRight :size="15" /> Escalar</button>
                <button class="button button-quiet" @click="decide('Descartada', 'descartada por el especialista')"><X :size="15" /> Descartar alerta</button>
              </div>
            </section>
          </div>

          <section class="panel case-history-panel">
            <div class="panel-heading"><div><h2>Historial de revisión</h2><p>Acciones registradas en esta demostración</p></div><span class="audit-count">{{ auditLog.filter((entry) => entry.text.includes(selectedCase?.id ?? '')).length }} eventos</span></div>
            <div class="case-history-list">
              <div v-for="entry in auditLog.filter((item) => item.text.includes(selectedCase?.id ?? '')).slice(0, 4)" :key="entry.id" class="case-history-entry"><span class="history-dot" :class="`log-${entry.type}`"></span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></div>
              <div v-if="!auditLog.some((entry) => entry.text.includes(selectedCase?.id ?? ''))" class="history-empty">Aún no hay decisiones registradas para este expediente.</div>
            </div>
          </section>
        </section>

        <section v-else-if="currentView === 'network'" class="page-view network-view">
          <div class="page-heading">
            <div><div class="eyebrow"><span class="eyebrow-dot"></span> EXPLORACIÓN DE ENTIDADES</div><h1>Explorador de redes</h1><p>Las conexiones muestran relaciones; el contexto determina su significado.</p></div>
            <label class="select-control network-case-select"><FileSearch :size="15" /><select v-model="selectedCaseId" @change="activeGraphNode = ''"><option v-for="item in cases" :key="item.id" :value="item.id">{{ item.id }} · {{ item.applicant }}</option></select><ChevronDown :size="13" /></label>
          </div>
          <div class="demo-disclaimer"><Network :size="15" /><span>Grafo local construido con relaciones sintéticas y niveles de confianza explícitos.</span></div>
          <div class="network-explorer-grid">
            <section class="panel network-large-panel">
              <div class="panel-heading"><div><h2>{{ selectedCase?.applicant }}</h2><p>{{ graph.nodes.length }} entidades conectadas en {{ graph.edges.length }} vínculos</p></div><button class="button button-tertiary button-compact" @click="openCase(selectedCase)"><FileSearch :size="14" /> Abrir expediente</button></div>
              <div class="graph-canvas graph-canvas-large">
                <svg viewBox="0 0 100 100" role="img" :aria-label="`Grafo de relaciones del expediente ${selectedCase?.id}`">
                  <g class="graph-edges">
                    <line v-for="edge in graph.edges" :key="`${edge.from}-${edge.to}`"
                      :x1="graph.nodes.find((node) => node.id === edge.from)?.x" :y1="graph.nodes.find((node) => node.id === edge.from)?.y"
                      :x2="graph.nodes.find((node) => node.id === edge.to)?.x" :y2="graph.nodes.find((node) => node.id === edge.to)?.y"
                      :class="{ 'edge-active': activeGraphNode === edge.from || activeGraphNode === edge.to }" />
                  </g>
                  <g v-for="node in graph.nodes" :key="node.id" class="graph-node" :class="{ 'graph-node-selected': activeGraphNode === node.id }" role="button" tabindex="0" :aria-label="`${node.label}, ${node.type}`" @click="activeGraphNode = activeGraphNode === node.id ? '' : node.id" @keydown.enter="activeGraphNode = activeGraphNode === node.id ? '' : node.id">
                    <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 3.6 : 3" :fill="nodeColor(node)" />
                    <circle :cx="node.x" :cy="node.y" :r="node.type === 'person' ? 5.2 : 4.5" class="graph-node-ring" />
                    <text :x="node.x" :y="node.y + (node.y < 45 ? -6 : 8)" text-anchor="middle">{{ node.label }}</text>
                  </g>
                </svg>
                <div v-if="graphNode" class="graph-selection"><span class="selection-dot" :style="{ background: nodeColor(graphNode) }"></span><strong>{{ graphNode.label }}</strong><small>{{ graphNode.type }} · seleccionada</small><button class="icon-button small" aria-label="Quitar selección" @click="activeGraphNode = ''"><X :size="13" /></button></div>
                <div class="graph-legend"><span><i class="legend-person"></i>Persona</span><span><i class="legend-application"></i>Solicitud</span><span><i class="legend-contact"></i>Contacto</span><span><i class="legend-address"></i>Dirección</span></div>
              </div>
              <div class="graph-caption"><Fingerprint :size="14" /><span>Selecciona cualquier entidad para destacar el vínculo. Las coincidencias probables no se fusionan automáticamente.</span></div>
            </section>
            <aside class="network-side">
              <section class="panel network-summary">
                <div class="panel-heading"><div><h2>Resumen de conexiones</h2><p>Prioridad de investigación</p></div><span class="risk-pill" :class="riskClass(selectedCase?.risk ?? 'Baja')">{{ selectedCase?.risk }}</span></div>
                <div class="network-score"><strong>{{ selectedCase?.score }}</strong><span>/ 100</span><small>puntaje de prioridad</small></div>
                <div class="network-fact"><span>Solicitante</span><strong>{{ selectedCase?.applicant }}</strong></div>
                <div class="network-fact"><span>Patrón principal</span><strong>{{ selectedCase?.type }}</strong></div>
                <div class="network-fact"><span>Conexiones encontradas</span><strong>{{ graph.edges.length }} relaciones</strong></div>
              </section>
              <section class="panel entity-list-panel">
                <div class="panel-heading"><div><h2>Entidades vinculadas</h2><p>Selecciona para explorar</p></div><span class="entity-count">{{ graph.nodes.length }}</span></div>
                <div class="entity-list">
                  <button v-for="node in graph.nodes" :key="node.id" class="entity-row" :class="{ 'entity-selected': activeGraphNode === node.id }" @click="activeGraphNode = activeGraphNode === node.id ? '' : node.id">
                    <span class="entity-type-dot" :style="{ background: nodeColor(node) }"></span>
                    <span><strong>{{ node.label }}</strong><small>{{ node.type }}</small></span>
                    <ChevronDown :size="14" class="rotate-neg entity-chevron" />
                  </button>
                </div>
              </section>
            </aside>
          </div>
          <p class="page-footnote"><Shield :size="13" /> Los vínculos de entidades son sintéticos. Una coincidencia no demuestra una conducta indebida.</p>
        </section>

        <section v-else-if="currentView === 'validation'" class="page-view validation-view">
          <div class="page-heading">
            <div><div class="eyebrow"><span class="eyebrow-dot"></span> EVALUACIÓN CON ESCENARIOS SINTÉTICOS</div><h1>Validación del modelo</h1><p>Contrasta señales y contexto en 60 escenarios sintéticos etiquetados.</p></div>
            <span class="simulation-badge"><Activity :size="14" /> Dataset sintético</span>
          </div>
          <div class="metrics-validation-grid">
            <article class="validation-metric"><span>Precisión</span><strong>{{ Math.round(demoMetrics.precision * 100) }}<small>%</small></strong><div class="validation-track"><span style="width:84%"></span></div><small>Alertas priorizadas con señal relevante</small></article>
            <article class="validation-metric"><span>Recall</span><strong>{{ Math.round(demoMetrics.recall * 100) }}<small>%</small></strong><div class="validation-track track-amber"><span style="width:78%"></span></div><small>Escenarios relevantes identificados</small></article>
            <article class="validation-metric"><span>F1</span><strong>{{ Math.round(demoMetrics.f1 * 100) }}<small>%</small></strong><div class="validation-track track-green"><span style="width:81%"></span></div><small>Balance entre precisión y recall</small></article>
            <article class="validation-metric"><span>Falsos positivos</span><strong>{{ Math.round(demoMetrics.falsePositiveRate * 100) }}<small>%</small></strong><div class="validation-track track-muted"><span style="width:12%"></span></div><small>Coincidencias legítimas que requieren contexto</small></article>
          </div>

          <section class="panel contrast-panel">
            <div class="panel-heading"><div><h2>Casos parecidos, decisiones distintas</h2><p>El contexto ayuda a reducir alertas basadas solo en coincidencias.</p></div><span class="contrast-label"><Fingerprint :size="13" /> PRUEBA CONTRASTIVA</span></div>
            <div class="contrast-cases">
              <article class="contrast-case contrast-alert">
                <div class="contrast-case-top"><span class="contrast-case-icon"><AlertTriangle :size="17" /></span><span class="status-pill status-pending"><span></span>Revisar</span></div>
                <h3>Dispositivo compartido, alta recurrencia</h3>
                <p>Cuatro solicitudes usan el mismo dispositivo en 36 horas y comparten un contacto no declarado.</p>
                <div class="contrast-tags"><span>4 solicitudes</span><span>36 h</span><span>2 señales adicionales</span></div>
                <button class="contrast-open" @click="openCase(cases[0])">Ver evidencia del caso <ChevronDown :size="13" class="rotate-neg" /></button>
              </article>
              <div class="contrast-divider"><span>VS</span></div>
              <article class="contrast-case contrast-legitimate">
                <div class="contrast-case-top"><span class="contrast-case-icon"><UsersRound :size="17" /></span><span class="status-pill status-relevant"><span></span>Vínculo contextualizado</span></div>
                <h3>Dirección compartida, vínculo declarado</h3>
                <p>Dos solicitudes comparten domicilio, declaran parentesco y usan dispositivos distintos.</p>
                <div class="contrast-tags"><span>Vínculo declarado</span><span>Dispositivos distintos</span><span>4 meses</span></div>
                <button class="contrast-open" @click="openCase(cases[2])">Ver evidencia del caso <ChevronDown :size="13" class="rotate-neg" /></button>
              </article>
            </div>
          </section>

          <div class="validation-bottom-grid">
            <section class="panel confusion-panel">
              <div class="panel-heading"><div><h2>Lectura de escenarios</h2><p>Clasificación en esta demostración</p></div></div>
              <div class="confusion-table">
                <div class="confusion-row confusion-header"><span>Resultado</span><span>Casos</span><span>Lectura</span></div>
                <div class="confusion-row"><span><i class="matrix-dot matrix-tp"></i>Señal relevante identificada</span><strong>{{ demoValidationCounts.truePositive }}</strong><small>Positivo correctamente priorizado</small></div>
                <div class="confusion-row"><span><i class="matrix-dot matrix-tn"></i>Vínculo legítimo contextualizado</span><strong>{{ demoValidationCounts.trueNegative }}</strong><small>Sin escalamiento automático</small></div>
                <div class="confusion-row"><span><i class="matrix-dot matrix-fp"></i>Casos por revisar</span><strong>{{ demoValidationCounts.falsePositive + demoValidationCounts.falseNegative }}</strong><small>Falsas alertas y señales omitidas</small></div>
              </div>
            </section>
            <section class="panel model-notes">
              <div class="panel-heading"><div><h2>Cómo interpretar estas métricas</h2><p>Alcance de la validación</p></div><CircleHelp :size="16" class="muted-icon" /></div>
              <div class="note-list">
                <div><Check :size="14" /><span>Resultados calculados sobre escenarios etiquetados para la demo.</span></div>
                <div><Check :size="14" /><span>Los umbrales son parámetros ilustrativos, no criterios institucionales.</span></div>
                <div><AlertTriangle :size="14" /><span>No representan desempeño con datos reales de Caja Trujillo.</span></div>
              </div>
              <button class="text-button" @click="navigate('settings')">Revisar parámetros <ChevronDown :size="13" class="rotate-neg" /></button>
            </section>
          </div>
          <p class="page-footnote"><Shield :size="13" /> Muestra pequeña de datos sintéticos. No usar estas métricas para decisiones operativas.</p>
        </section>

        <section v-else-if="currentView === 'settings'" class="page-view settings-view">
          <div class="page-heading">
            <div><div class="eyebrow"><span class="eyebrow-dot"></span> GOBIERNO Y TRAZABILIDAD</div><h1>Configuración</h1><p>Ajusta parámetros demostrativos con cambios versionados y justificados.</p></div>
            <span class="version-badge"><GitBranch :size="14" /> Versión activa <strong>v{{ configVersion }}</strong></span>
          </div>
          <div class="settings-layout">
            <div class="settings-main">
              <section class="panel settings-panel">
                <div class="panel-heading"><div><h2>Ponderación del puntaje</h2><p>La suma de pesos debe ser exactamente 100 %.</p></div><span class="weight-total" :class="{ 'weight-invalid': totalWeight !== 100 }">{{ totalWeight }}<small>%</small></span></div>
                <div class="weight-editor">
                  <label v-for="key in Object.keys(weightLabels) as WeightKey[]" :key="key" class="weight-row">
                    <span class="weight-name">{{ weightLabels[key] }}</span>
                    <input v-model.number="weights[key]" type="range" min="0" max="50" :aria-label="`Peso para ${weightLabels[key]}`" />
                    <span class="weight-value">{{ weights[key] }}<small>%</small></span>
                  </label>
                </div>
                <div v-if="totalWeight !== 100" class="weight-warning"><AlertTriangle :size="14" /> Ajusta las ponderaciones para que sumen 100 %.</div>
                <div class="weight-note"><CircleHelp :size="14" /><span>Valores iniciales de la propuesta: conectividad 25 %, estructura 20 %, comportamiento 20 %, evidencia 15 % y reglas 20 %.</span></div>
              </section>

              <section class="panel rules-panel">
                <div class="panel-heading"><div><h2>Reglas y umbrales</h2><p>Parámetros locales para priorizar investigaciones.</p></div><Shield :size="17" class="muted-icon" /></div>
                <div class="rule-setting">
                  <span class="rule-icon"><AlertTriangle :size="16" /></span>
                  <span class="rule-copy"><strong>Contacto compartido no declarado</strong><small>Activa una señal cuando 3 o más entidades comparten un contacto.</small><span class="rule-id">REGLA R-04 · VERSIÓN 1.3</span></span>
                  <button class="toggle-control" :class="{ 'toggle-on': ruleEnabled }" role="switch" :aria-checked="ruleEnabled" aria-label="Activar regla de contacto compartido" @click="ruleEnabled = !ruleEnabled"><span></span></button>
                </div>
                <div class="threshold-setting">
                  <div><strong>Umbral de prioridad alta</strong><small>Casos por encima de este puntaje se destacan para revisión.</small></div>
                  <label class="threshold-input"><input v-model.number="riskThreshold" type="number" min="40" max="95" aria-label="Umbral de prioridad alta" /><span>/ 100</span></label>
                </div>
                <div class="threshold-scale"><span>40</span><input v-model.number="riskThreshold" type="range" min="40" max="95" aria-label="Ajustar umbral de prioridad alta" /><span>95</span></div>
              </section>

              <section class="panel impact-preview">
                <div class="panel-heading"><div><h2>Impacto antes de activar</h2><p>Comparación con la configuración vigente</p></div><Activity :size="16" class="muted-icon" /></div>
                <div class="impact-stats">
                  <div><span>Prioridad alta</span><strong>{{ highPriorityCases.length }} <small>actual</small><ArrowUpRight :size="13" /><b>{{ previewHighCount }} <small>propuesta</small></b></strong></div>
                  <div><span>Casos con puntaje distinto</span><strong>{{ changedScoreCount }}<small> de {{ cases.length }}</small></strong></div>
                </div>
                <label class="justification-field"><span>Justificación del cambio</span><textarea v-model="configJustification" rows="2" maxlength="180" placeholder="Ej.: reducir el peso de coincidencias débiles para bajar falsos positivos"></textarea></label>
                <label class="approval-check"><input v-model="supervisorApproval" type="checkbox" /><span><strong>Aprobación de supervisor</strong><small>Simulada para esta demostración; se registrará junto con la versión.</small></span></label>
              </section>

              <div class="settings-actions"><button class="button button-secondary" :disabled="!configurationChanged" @click="resetConfiguration">Descartar cambios</button><button class="button button-primary" :disabled="!configurationChanged || totalWeight !== 100 || !thresholdValid || configJustification.trim().length < 8 || !supervisorApproval" @click="saveConfiguration"><Check :size="15" /> Guardar versión</button></div>
            </div>

            <aside class="settings-aside">
              <section class="panel config-context">
                <div class="config-stamp"><Settings2 :size="17" /></div>
                <h2>Antes de activar cambios</h2>
                <p>Los parámetros solo se guardan tras confirmar una justificación. En este prototipo, la aprobación y el historial se simulan localmente.</p>
                <div class="context-list"><span><Check :size="13" /> Valores versionados</span><span><Check :size="13" /> Auditoría local</span><span><Check :size="13" /> Comparación de escenarios</span></div>
                <button class="button button-tertiary context-button" @click="navigate('validation')"><Activity :size="14" /> Ver validación sintética</button>
              </section>
              <section class="panel config-history">
                <div class="panel-heading"><div><h2>Historial de cambios</h2><p>Actividad reciente</p></div></div>
                <div class="version-row"><span class="version-dot"></span><span><strong>v{{ configVersion }} · configuración actual</strong><small>{{ configurationChanged ? 'Cambios sin guardar' : 'Activa · demostración' }}</small></span></div>
                <div v-for="entry in auditLog.filter((item) => item.type === 'config').slice(0, 3)" :key="entry.id" class="version-row">
                  <span class="version-dot version-dot-old"></span><span><strong>{{ entry.text }}</strong><small>{{ entry.time }}</small></span>
                </div>
              </section>
            </aside>
          </div>
          <div class="local-data-actions"><span><Database :size="14" /> Los cambios y decisiones se guardan solo en este navegador.</span><button class="text-button" @click="resetDemoData">Restaurar datos de demostración</button></div>
        </section>
      </main>

      <footer class="app-footer"><span>TRAMA <span class="footer-separator">/</span> PROTOTIPO DEMOSTRATIVO</span><span>Los datos son sintéticos <i class="live-dot"></i></span></footer>
    </div>

    <nav class="mobile-tabs" aria-label="Navegación móvil">
      <button v-for="item in navItems.slice(0, 4)" :key="item.id" :class="{ 'mobile-tab-active': currentView === item.id || (currentView === 'case' && item.id === 'alerts') }" @click="navigate(item.id)">
        <component :is="item.icon" :size="19" :stroke-width="1.8" /><span>{{ item.id === 'network' ? 'Redes' : item.id === 'validation' ? 'Métricas' : item.label }}</span>
      </button>
    </nav>

    <input ref="importInput" type="file" accept=".csv,.json,text/csv,application/json" class="visually-hidden" @change="handleImport" />
    <div v-if="showImport" class="modal-backdrop" @click.self="showImport = false">
      <section class="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div class="modal-heading"><div class="modal-icon"><Upload :size="18" /></div><button class="icon-button" aria-label="Cerrar ventana" @click="showImport = false"><X :size="17" /></button></div>
        <h2 id="import-title">Validar datos locales</h2>
        <p>Selecciona un CSV o JSON para revisar su estructura. El archivo no se envía a ningún servicio externo ni cambia el dataset de demostración.</p>
        <div class="import-dropzone"><Database :size="22" /><strong>CSV o JSON</strong><span>Se procesa únicamente en este navegador</span><button class="button button-secondary" @click="triggerImport"><Upload :size="14" /> Seleccionar archivo</button></div>
        <div v-if="importMessage" class="import-result" :class="{ 'import-error': /faltan|no compatible|error|debe contener/i.test(importMessage) }"><Check v-if="!/faltan|no compatible|error|debe contener/i.test(importMessage)" :size="14" /><AlertTriangle v-else :size="14" />{{ importMessage }}</div>
        <div class="modal-footer"><span><Shield :size="13" /> No se utilizan datos reales de clientes</span><button class="button button-primary" @click="showImport = false">Listo</button></div>
      </section>
    </div>

    <div v-if="toastMessage" class="toast-message" role="status"><Check :size="15" /> {{ toastMessage }}</div>
  </div>
</template>
