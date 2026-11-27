<script setup lang="ts">
import { ArrowLeftRight, ArrowRight, FileCheck2, Link2, X } from '@lucide/vue'
import { entityIcons, entityTypeLabels } from '../icons'
import { formatDate, formatTime, type CaseStatus, type Entity, type EntityType, type Relation, type RiskLevel } from '../data'

export interface PanelRelationRow {
  relation: Relation
  otherId: string
  otherLabel: string
  otherType: EntityType
  outgoing: boolean
}

export interface PanelCaseChip {
  id: string
  pattern: string
  status: CaseStatus
  risk: RiskLevel
}

export interface PanelEvidenceChip {
  id: string
  title: string
  caseId: string
}

export interface RelationDetail {
  relation: Relation
  from: Entity
  to: Entity
  cases: PanelCaseChip[]
  evidence: PanelEvidenceChip[]
}

export interface EntityDetail {
  entity: Entity
  relations: PanelRelationRow[]
  cases: PanelCaseChip[]
}

defineProps<{
  mode: 'entity' | 'relation'
  entityDetail?: EntityDetail | null
  relationDetail?: RelationDetail | null
}>()

const emit = defineEmits<{
  (event: 'close'): void
  (event: 'open-entity', id: string): void
  (event: 'open-case', id: string): void
  (event: 'select-relation', id: string): void
}>()
</script>

<template>
  <aside class="detail-panel">
    <template v-if="mode === 'entity' && entityDetail">
      <header class="dp-head" :data-type="entityDetail.entity.type">
        <span class="dp-icon"><component :is="entityIcons[entityDetail.entity.type]" :size="18" :stroke-width="1.9" /></span>
        <span class="dp-title">
          <strong>{{ entityDetail.entity.label }}</strong>
          <small>{{ entityTypeLabels[entityDetail.entity.type] }} · <span class="mono">{{ entityDetail.entity.id }}</span></small>
        </span>
        <button class="icon-button small" aria-label="Cerrar panel" @click="emit('close')"><X :size="14" /></button>
      </header>

      <div class="dp-section">
        <h3>Atributos</h3>
        <dl class="dp-attrs">
          <div v-for="attribute in entityDetail.entity.attributes" :key="attribute.label">
            <dt>{{ attribute.label }}</dt>
            <dd>{{ attribute.value }}</dd>
          </div>
        </dl>
      </div>

      <div class="dp-section">
        <h3>Actividad e historial</h3>
        <div class="dp-timeline">
          <div v-for="(eventItem, index) in [...entityDetail.entity.activity].sort((a, b) => b.at.localeCompare(a.at))" :key="index" class="dp-event">
            <span class="dp-event-time"><span>{{ formatDate(eventItem.at) }}</span><span class="dp-event-clock">{{ formatTime(eventItem.at) }}</span></span>
            <div class="dp-event-body">
              <strong>{{ eventItem.label }}</strong>
              <small v-if="eventItem.detail">{{ eventItem.detail }}</small>
            </div>
          </div>
          <p v-if="entityDetail.entity.activity.length === 0" class="dp-empty">Sin eventos registrados para esta entidad.</p>
        </div>
      </div>

      <div class="dp-section">
        <h3>Relaciones ({{ entityDetail.relations.length }})</h3>
        <div class="dp-relations">
          <button v-for="row in entityDetail.relations" :key="row.relation.id" class="dp-relation" @click="emit('select-relation', row.relation.id)">
            <span class="dp-relation-dir">
              <ArrowLeftRight v-if="row.relation.direction === 'bidireccional'" :size="13" />
              <ArrowRight v-else :size="13" :class="{ 'dp-flipped': !row.outgoing }" />
            </span>
            <span class="dp-relation-body">
              <strong>{{ row.relation.type }}</strong>
              <small>{{ row.outgoing ? '' : '← ' }}{{ row.otherLabel }}</small>
            </span>
            <span class="dp-confidence" :class="row.relation.confidence >= 85 ? 'conf-high' : row.relation.confidence >= 75 ? 'conf-mid' : 'conf-low'">{{ row.relation.confidence }}%</span>
          </button>
          <p v-if="entityDetail.relations.length === 0" class="dp-empty">Sin relaciones con otras entidades de la red.</p>
        </div>
      </div>

      <div class="dp-section">
        <h3>Casos vinculados</h3>
        <div class="dp-cases">
          <button v-for="chip in entityDetail.cases" :key="chip.id" class="dp-case" @click="emit('open-case', chip.id)">
            <strong>{{ chip.id }}</strong>
            <small>{{ chip.pattern }} · {{ chip.status }}</small>
          </button>
          <p v-if="entityDetail.cases.length === 0" class="dp-empty">Esta entidad no participa en casos activos. Forma parte del portafolio general.</p>
        </div>
      </div>
    </template>

    <template v-else-if="mode === 'relation' && relationDetail">
      <header class="dp-head dp-head-relation">
        <span class="dp-icon dp-icon-relation"><Link2 :size="18" :stroke-width="1.9" /></span>
        <span class="dp-title">
          <strong>{{ relationDetail.relation.type }}</strong>
          <small>Relación · <span class="mono">{{ relationDetail.relation.id }}</span></small>
        </span>
        <button class="icon-button small" aria-label="Cerrar panel" @click="emit('close')"><X :size="14" /></button>
      </header>

      <div class="dp-section">
        <h3>Conexión</h3>
        <div class="dp-connection">
          <button class="dp-endpoint" @click="emit('open-entity', relationDetail.from.id)">
            <span class="dp-endpoint-icon"><component :is="entityIcons[relationDetail.from.type]" :size="15" /></span>
            <span><strong>{{ relationDetail.from.label }}</strong><small>{{ entityTypeLabels[relationDetail.from.type] }}</small></span>
          </button>
          <span class="dp-direction">
            <ArrowLeftRight v-if="relationDetail.relation.direction === 'bidireccional'" :size="14" />
            <ArrowRight v-else :size="14" />
            <small>{{ relationDetail.relation.direction === 'bidireccional' ? 'Bidireccional' : 'Unidireccional' }}</small>
          </span>
          <button class="dp-endpoint" @click="emit('open-entity', relationDetail.to.id)">
            <span class="dp-endpoint-icon"><component :is="entityIcons[relationDetail.to.type]" :size="15" /></span>
            <span><strong>{{ relationDetail.to.label }}</strong><small>{{ entityTypeLabels[relationDetail.to.type] }}</small></span>
          </button>
        </div>
      </div>

      <div class="dp-section">
        <h3>Detalles</h3>
        <dl class="dp-attrs">
          <div><dt>Confianza</dt><dd>{{ relationDetail.relation.confidence }}%</dd></div>
          <div><dt>Registrada desde</dt><dd>{{ formatDate(relationDetail.relation.since) }} · {{ formatTime(relationDetail.relation.since) }}</dd></div>
        </dl>
        <p class="dp-context">{{ relationDetail.relation.context }}</p>
      </div>

      <div v-if="relationDetail.evidence.length" class="dp-section">
        <h3>Evidencia asociada</h3>
        <div class="dp-evidence">
          <button v-for="chip in relationDetail.evidence" :key="chip.id" class="dp-evidence-chip" @click="emit('open-case', chip.caseId)">
            <FileCheck2 :size="13" />
            <span><strong>{{ chip.id }}</strong><small>{{ chip.title }}</small></span>
          </button>
        </div>
      </div>

      <div v-if="relationDetail.cases.length" class="dp-section">
        <h3>Casos que incluyen esta relación</h3>
        <div class="dp-cases">
          <button v-for="chip in relationDetail.cases" :key="chip.id" class="dp-case" @click="emit('open-case', chip.id)">
            <strong>{{ chip.id }}</strong>
            <small>{{ chip.pattern }}</small>
          </button>
        </div>
      </div>
    </template>
  </aside>
</template>
