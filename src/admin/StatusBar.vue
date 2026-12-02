<script setup lang="ts">
// Tỉ lệ đơn theo trạng thái — thanh phân đoạn cao 28px (một tổng chia phần, ≤ 5 phần).
// Mỗi phần in % bên trong khi đủ chỗ; chú giải luôn có tên + số đơn (màu không đứng một mình); khe 2px màu nền.
import { computed, ref } from 'vue'
import type { OrderStatus } from '../api/orders'
import { STATUS_META, STATUS_ORDER, num } from './format'

const props = defineProps<{ statuses: { status: OrderStatus; count: number }[] }>()
const emit = defineEmits<{ (e: 'pick', status: OrderStatus): void }>()
const hover = ref<OrderStatus | null>(null)

const total = computed(() => props.statuses.reduce((s, x) => s + x.count, 0))
const parts = computed(() =>
  STATUS_ORDER.map((s) => {
    const count = props.statuses.find((x) => x.status === s)?.count ?? 0
    const share = total.value ? count / total.value : 0
    return { status: s, count, share, ...STATUS_META[s] }
  }),
)
const fmtShare = (x: number) => `${Math.round(x * 100)}%`
</script>

<template>
  <div class="status-bar">
    <div v-if="total === 0" class="empty-note">Chưa có đơn nào trong kỳ này.</div>
    <template v-else>
      <div class="bar" role="list" :aria-label="`Đơn theo trạng thái, tổng ${total}`">
        <button
          v-for="p in parts.filter((x) => x.count > 0)"
          :key="p.status"
          type="button"
          role="listitem"
          class="seg"
          :class="{ dim: hover && hover !== p.status }"
          :style="{ flexGrow: p.count, background: p.color }"
          :aria-label="`${p.label}: ${p.count} đơn (${fmtShare(p.share)}) — bấm để lọc danh sách đơn`"
          @pointerenter="hover = p.status"
          @pointerleave="hover = null"
          @focus="hover = p.status"
          @blur="hover = null"
          @click="emit('pick', p.status)"
        >
          <span v-if="p.share >= 0.09" class="seg-label">{{ fmtShare(p.share) }}</span>
        </button>
      </div>
      <ul class="legend">
        <li v-for="p in parts" :key="p.status" :class="{ on: hover === p.status }">
          <i :style="{ background: p.color }" aria-hidden="true"></i>
          <span class="name">{{ p.label }}</span>
          <strong>{{ num(p.count) }}</strong>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.bar { display: flex; gap: 2px; height: 28px; animation: seg-in .7s cubic-bezier(.2,.8,.2,1) both; transform-origin: left; }
.seg { flex-basis: 0; min-width: 6px; border: 0; padding: 0 8px; border-radius: 4px; cursor: pointer; display: flex; align-items: center; transition: opacity .15s, transform .15s; }
.seg:focus-visible { outline: 2px solid var(--adm-ink); outline-offset: 2px; }
.seg.dim { opacity: .4; }
.seg-label { color: #fff; font-size: 12px; font-weight: 600; white-space: nowrap; }
.legend { list-style: none; margin: 16px 0 0; padding: 0; display: grid; gap: 6px; }
.legend li { display: grid; grid-template-columns: 10px 1fr auto; align-items: center; gap: 10px; font-size: 13px; color: var(--adm-ink-2); padding: 4px 6px; border-radius: 8px; transition: background .15s; }
.legend li.on { background: var(--adm-accent-wash); }
.legend i { width: 10px; height: 10px; border-radius: 3px; }
.legend strong { color: var(--adm-ink); font-variant-numeric: tabular-nums; }
.empty-note { color: var(--adm-ink-3); font-size: 14px; padding: 18px 0; }
@keyframes seg-in { from { transform: scaleX(0); opacity: 0; } to { transform: scaleX(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .bar { animation: none; } }
</style>
