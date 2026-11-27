<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { Component } from 'vue'
import type { EngineLogEntry, SimStepKind } from '../data'

const props = withDefaults(defineProps<{
  entries: EngineLogEntry[]
  agentIcons: Record<SimStepKind, Component>
  agentLabels: Record<SimStepKind, string>
  autoScroll?: boolean
  maxHeight?: string
}>(), {
  autoScroll: false,
  maxHeight: 'none',
})

const listEl = ref<HTMLDivElement>()

watch(() => props.entries.length, async () => {
  if (!props.autoScroll) return
  await nextTick()
  if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight
}, { flush: 'post' })
</script>

<template>
  <div ref="listEl" class="agent-log" :style="{ maxHeight }">
    <div v-for="entry in entries" :key="entry.id" class="log-entry" :class="`log-${entry.kind}`">
      <span class="log-time">{{ entry.at }}</span>
      <span class="log-origin">
        <component :is="agentIcons[entry.kind]" :size="12" />
        <span>{{ agentLabels[entry.kind] }}</span>
      </span>
      <span class="log-body">
        <strong>{{ entry.action }}</strong>
        <small>{{ entry.result }}</small>
      </span>
    </div>
    <div v-if="!entries.length" class="log-empty">
      <strong>Sin actividad registrada</strong>
      <span>Los eventos de los agentes aparecerán aquí a medida que la red se actualice.</span>
    </div>
  </div>
</template>
