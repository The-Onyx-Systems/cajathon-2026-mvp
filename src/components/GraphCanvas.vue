<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { AlertTriangle, Maximize2, Minus, Plus } from '@lucide/vue'
import { entityIcons } from '../icons'
import type { EntityType, RiskLevel } from '../data'

export interface CanvasEntity {
  id: string
  type: EntityType
  label: string
  x: number
  y: number
}

export interface CanvasRelation {
  id: string
  from: string
  to: string
  type: string
  direction: 'saliente' | 'bidireccional'
  confidence: number
}

export interface CanvasCluster {
  id: string
  label: string
  entityIds: string[]
  tone: 'alta' | 'media' | 'baja' | 'neutral'
}

interface DragState {
  kind: 'pan' | 'node' | 'relation'
  id?: string
  startClientX: number
  startClientY: number
  originX: number
  originY: number
  moved: boolean
}

const props = withDefaults(defineProps<{
  entities: CanvasEntity[]
  relations: CanvasRelation[]
  selectedEntityId?: string | null
  selectedRelationId?: string | null
  highlightEntityIds?: string[] | null
  highlightRelationIds?: string[] | null
  clientIds?: string[] | null
  clusters?: CanvasCluster[] | null
  entitySeverities?: Record<string, RiskLevel> | null
  relationSeverities?: Record<string, RiskLevel> | null
}>(), {
  selectedEntityId: null,
  selectedRelationId: null,
  highlightEntityIds: null,
  highlightRelationIds: null,
  clientIds: null,
  clusters: null,
  entitySeverities: null,
  relationSeverities: null,
})

const emit = defineEmits<{
  (event: 'select-entity', id: string): void
  (event: 'select-relation', id: string): void
}>()

const svgEl = ref<SVGSVGElement>()
const view = reactive({ x: 0, y: 0, k: 1 })
const positions = reactive<Record<string, { x: number; y: number }>>({})
let drag: DragState | null = null

const highlightEntitySet = computed(() => (props.highlightEntityIds ? new Set(props.highlightEntityIds) : null))
const highlightRelationSet = computed(() => (props.highlightRelationIds ? new Set(props.highlightRelationIds) : null))
const clientSet = computed(() => (props.clientIds ? new Set(props.clientIds) : null))
const clusterOfEntity = computed(() => {
  const map: Record<string, string> = {}
  props.clusters?.forEach((cluster) => cluster.entityIds.forEach((id) => {
    if (!map[id]) map[id] = cluster.id
  }))
  return map
})

function posOf(id: string) {
  return positions[id] ?? { x: 0, y: 0 }
}

function resetPositions() {
  Object.keys(positions).forEach((key) => delete positions[key])
  props.entities.forEach((entity) => {
    positions[entity.id] = { x: entity.x, y: entity.y }
  })
}

function clampScale(value: number) {
  return Math.min(4, Math.max(0.18, value))
}

function fitView(maxScale = 1.15) {
  const svg = svgEl.value
  if (!svg || props.entities.length === 0) return
  const box = svg.getBoundingClientRect()
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  props.entities.forEach((entity) => {
    const position = posOf(entity.id)
    minX = Math.min(minX, position.x)
    minY = Math.min(minY, position.y)
    maxX = Math.max(maxX, position.x)
    maxY = Math.max(maxY, position.y)
  })
  const width = Math.max(140, maxX - minX)
  const height = Math.max(100, maxY - minY)
  const padding = 90
  const scale = clampScale(Math.min((box.width - padding * 2) / width, (box.height - padding * 2) / height))
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  view.k = Math.min(scale, maxScale)
  view.x = box.width / 2 - centerX * view.k
  view.y = box.height / 2 - centerY * view.k
}

function zoomAt(clientX: number, clientY: number, factor: number) {
  const svg = svgEl.value
  if (!svg) return
  const box = svg.getBoundingClientRect()
  const mx = clientX - box.left
  const my = clientY - box.top
  const nextScale = clampScale(view.k * factor)
  view.x = mx - (mx - view.x) * (nextScale / view.k)
  view.y = my - (my - view.y) * (nextScale / view.k)
  view.k = nextScale
}

function zoomStep(factor: number) {
  const box = svgEl.value?.getBoundingClientRect()
  if (!box) return
  zoomAt(box.left + box.width / 2, box.top + box.height / 2, factor)
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0016))
}

function onPointerDown(event: PointerEvent) {
  const target = event.target as Element
  const nodeGroup = target.closest('[data-node-id]') as SVGElement | null
  const relationHit = target.closest('[data-relation-id]') as SVGElement | null
  if (nodeGroup?.dataset.nodeId) {
    const id = nodeGroup.dataset.nodeId
    const position = posOf(id)
    drag = { kind: 'node', id, startClientX: event.clientX, startClientY: event.clientY, originX: position.x, originY: position.y, moved: false }
  } else if (relationHit?.dataset.relationId) {
    drag = { kind: 'relation', id: relationHit.dataset.relationId, startClientX: event.clientX, startClientY: event.clientY, originX: 0, originY: 0, moved: false }
  } else {
    drag = { kind: 'pan', startClientX: event.clientX, startClientY: event.clientY, originX: view.x, originY: view.y, moved: false }
  }
  try {
    svgEl.value?.setPointerCapture(event.pointerId)
  } catch {
    // Synthetic or detached pointers don't support capture; pan/drag still works.
  }
}

function onPointerMove(event: PointerEvent) {
  if (!drag) return
  const deltaX = event.clientX - drag.startClientX
  const deltaY = event.clientY - drag.startClientY
  if (Math.abs(deltaX) + Math.abs(deltaY) > 4) drag.moved = true
  if (drag.kind === 'pan') {
    view.x = drag.originX + deltaX
    view.y = drag.originY + deltaY
  } else if (drag.kind === 'node' && drag.id) {
    positions[drag.id] = {
      x: drag.originX + deltaX / view.k,
      y: drag.originY + deltaY / view.k,
    }
  }
}

function onPointerUp() {
  if (!drag) return
  if (!drag.moved) {
    if (drag.kind === 'node' && drag.id) emit('select-entity', drag.id)
    else if (drag.kind === 'relation' && drag.id) emit('select-relation', drag.id)
  }
  drag = null
}

const clusterGeometries = computed(() => (props.clusters ?? []).map((cluster) => {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  cluster.entityIds.forEach((id) => {
    if (!positions[id]) return
    minX = Math.min(minX, positions[id].x)
    minY = Math.min(minY, positions[id].y)
    maxX = Math.max(maxX, positions[id].x)
    maxY = Math.max(maxY, positions[id].y)
  })
  if (minX === Number.POSITIVE_INFINITY) return null
  const padding = 52
  const x = minX - padding
  const y = minY - padding
  const width = Math.max(140, maxX - minX + padding * 2)
  const height = Math.max(110, maxY - minY + padding * 2)
  return {
    cluster,
    x,
    y,
    width,
    height,
    seed: hashSeed(cluster.id),
    path: blobPath(x, y, width, height, hashSeed(cluster.id)),
  }
}).filter((item): item is NonNullable<typeof item> => item !== null))

function hashSeed(value: string) {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0
  }
  return Math.abs(hash)
}

// Nube orgánica: curva cerrada con ondulaciones estables por semilla
function blobPath(x: number, y: number, width: number, height: number, seed: number): string {
  const centerX = x + width / 2
  const centerY = y + height / 2
  const radiusX = width / 2
  const radiusY = height / 2
  const count = 14
  const points: { x: number; y: number }[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2
    const wobble = 0.84 + ((hashSeed(String(seed + index * 7)) % 100) / 100) * 0.32
    points.push({
      x: centerX + Math.cos(angle) * radiusX * wobble,
      y: centerY + Math.sin(angle) * radiusY * wobble,
    })
  }
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let index = 0; index < count; index += 1) {
    const previous = points[(index - 1 + count) % count]
    const current = points[index]
    const next = points[(index + 1) % count]
    const after = points[(index + 2) % count]
    const control1X = current.x + (next.x - previous.x) / 6
    const control1Y = current.y + (next.y - previous.y) / 6
    const control2X = next.x - (after.x - current.x) / 6
    const control2Y = next.y - (after.y - current.y) / 6
    path += ` C ${control1X.toFixed(1)} ${control1Y.toFixed(1)}, ${control2X.toFixed(1)} ${control2Y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
  }
  return `${path} Z`
}

function crossesClusters(fromId: string, toId: string) {
  if (!props.clusters?.length) return false
  const fromCluster = clusterOfEntity.value[fromId]
  const toCluster = clusterOfEntity.value[toId]
  return Boolean(fromCluster && toCluster && fromCluster !== toCluster)
}

const edgeGeometries = computed(() => props.relations.map((relation) => {
  const from = posOf(relation.from)
  const to = posOf(relation.to)
  const deltaX = to.x - from.x
  const deltaY = to.y - from.y
  const length = Math.hypot(deltaX, deltaY) || 1
  const unitX = deltaX / length
  const unitY = deltaY / length
  const gap = 27
  return {
    relation,
    x1: from.x + unitX * gap,
    y1: from.y + unitY * gap,
    x2: to.x - unitX * gap,
    y2: to.y - unitY * gap,
    labelX: (from.x + to.x) / 2,
    labelY: (from.y + to.y) / 2,
    cross: crossesClusters(relation.from, relation.to),
  }
}))

function isEdgeDimmed(relationId: string, fromId: string, toId: string) {
  if (!highlightRelationSet.value && !highlightEntitySet.value) return false
  if (highlightRelationSet.value) return !highlightRelationSet.value.has(relationId)
  if (highlightEntitySet.value) return !(highlightEntitySet.value.has(fromId) && highlightEntitySet.value.has(toId))
  return false
}

function edgeClass(relation: CanvasRelation) {
  if (relation.confidence >= 85) return 'gc-conf-high'
  if (relation.confidence >= 75) return 'gc-conf-mid'
  return 'gc-conf-low'
}

onMounted(() => {
  svgEl.value?.addEventListener('wheel', onWheel, { passive: false })
  resetPositions()
  requestAnimationFrame(() => fitView())
})

onBeforeUnmount(() => {
  svgEl.value?.removeEventListener('wheel', onWheel)
})

watch(() => props.entities.map((entity) => entity.id).join('|'), () => {
  resetPositions()
  requestAnimationFrame(() => fitView())
})

defineExpose({ fitView })
</script>

<template>
  <div class="gc-wrap">
    <svg
      ref="svgEl"
      class="gc-svg"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <defs>
        <marker id="gc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" class="gc-arrow-fill" />
        </marker>
      </defs>
      <g :transform="`translate(${view.x},${view.y}) scale(${view.k})`">
        <g v-for="item in clusterGeometries" :key="item.cluster.id" class="gc-cluster" :data-tone="item.cluster.tone">
          <path :d="item.path" class="gc-cluster-blob" />
          <text :x="item.x + 18" :y="item.y + 24" class="gc-cluster-label">{{ item.cluster.label }}</text>
        </g>
        <g v-for="edge in edgeGeometries" :key="edge.relation.id" :data-relation-id="edge.relation.id"
          class="gc-edge-group" :class="{ 'gc-selected': edge.relation.id === selectedRelationId, 'gc-dim': isEdgeDimmed(edge.relation.id, edge.relation.from, edge.relation.to), 'gc-edge-crossgroup': edge.cross }">
          <path :d="`M ${edge.x1} ${edge.y1} L ${edge.x2} ${edge.y2}`" class="gc-edge-hit" />
          <path :d="`M ${edge.x1} ${edge.y1} L ${edge.x2} ${edge.y2}`" class="gc-edge" :class="edgeClass(edge.relation)"
            :marker-end="edge.relation.direction === 'saliente' ? 'url(#gc-arrow)' : 'url(#gc-arrow)'"
            :marker-start="edge.relation.direction === 'bidireccional' ? 'url(#gc-arrow)' : undefined" />
          <g v-if="relationSeverities?.[edge.relation.id]" class="gc-alert-badge" :data-sev="relationSeverities[edge.relation.id]" :transform="`translate(${edge.labelX},${edge.labelY})`">
            <circle r="8.5" class="gc-badge-bg" />
            <g transform="translate(-6,-6)"><AlertTriangle :size="12" :stroke-width="2.2" /></g>
          </g>
          <text v-if="edge.relation.id === selectedRelationId" :x="edge.labelX" :y="edge.labelY - 14" class="gc-edge-label" text-anchor="middle">{{ edge.relation.type }}</text>
        </g>
        <g v-for="node in entities" :key="node.id" :data-node-id="node.id" :data-type="node.type"
          class="gc-node" :class="{ 'gc-selected': node.id === selectedEntityId, 'gc-dim': highlightEntitySet && !highlightEntitySet.has(node.id), 'gc-client': clientSet?.has(node.id) }"
          :transform="`translate(${posOf(node.id).x},${posOf(node.id).y})`">
          <rect x="-20" y="-20" width="40" height="40" rx="10" class="gc-box" />
          <g transform="translate(-11,-11)" class="gc-icon">
            <component :is="entityIcons[node.type]" :size="22" :stroke-width="1.9" />
          </g>
          <text y="37" class="gc-label" text-anchor="middle">{{ node.label }}</text>
          <g v-if="entitySeverities?.[node.id]" class="gc-alert-badge" :data-sev="entitySeverities[node.id]" transform="translate(17,-17)">
            <circle r="9" class="gc-badge-bg" />
            <g transform="translate(-6.5,-6.5)"><AlertTriangle :size="13" :stroke-width="2.4" /></g>
            <title>Alerta activa sobre esta entidad</title>
          </g>
        </g>
      </g>
    </svg>
    <div class="gc-controls">
      <button class="gc-control" aria-label="Acercar" @click="zoomStep(1.3)"><Plus :size="15" /></button>
      <button class="gc-control" aria-label="Alejar" @click="zoomStep(0.75)"><Minus :size="15" /></button>
      <button class="gc-control" aria-label="Centrar vista" @click="fitView()"><Maximize2 :size="14" /></button>
    </div>
  </div>
</template>
