<script setup lang="ts">
// Doanh thu theo ngày — biểu đồ cột một chuỗi (không cần chú giải: tiêu đề đã nói). Cột ≤ 24px, đầu bo 4px,
// gốc vuông trên một đường đáy; lưới mảnh 1px liền; chỉ ghi nhãn ngày cao nhất. Rê chuột / phím ← → hiện tooltip,
// "Xem bảng" cho cùng số liệu dạng bảng (tooltip không bao giờ là đường duy nhất để đọc số).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { DailySales } from '../api/admin'
import { compactVnd, dayLabel, num, vnd } from './format'

const props = defineProps<{ daily: DailySales[]; loading?: boolean }>()

const box = ref<HTMLElement | null>(null)
const width = ref(720)
const height = 260
const pad = { top: 28, right: 12, bottom: 30, left: 52 }
const active = ref<number | null>(null)
const showTable = ref(false)
let ro: ResizeObserver | null = null

onMounted(() => {
  if (!box.value) return
  width.value = box.value.clientWidth || 720
  ro = new ResizeObserver(([e]) => (width.value = Math.max(280, Math.round(e!.contentRect.width))))
  ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

function niceMax(v: number): number {
  if (v <= 0) return 1_000_000
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p
  return 10 * p
}

const maxVal = computed(() => niceMax(Math.max(...props.daily.map((d) => d.revenueVnd), 0)))
const ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((k) => k * maxVal.value))
const plotW = computed(() => width.value - pad.left - pad.right)
const plotH = height - pad.top - pad.bottom
const band = computed(() => plotW.value / Math.max(1, props.daily.length))
const barW = computed(() => Math.max(2, Math.min(24, band.value - 2)))
const y = (v: number) => pad.top + plotH - (v / maxVal.value) * plotH

const bars = computed(() =>
  props.daily.map((d, i) => {
    const h = Math.max(0, (d.revenueVnd / maxVal.value) * plotH)
    const x = pad.left + i * band.value + (band.value - barW.value) / 2
    const r = Math.min(4, barW.value / 2, h)
    // Đầu bo 4px, gốc vuông: path thay cho rect rx (rx bo cả 4 góc).
    const top = pad.top + plotH - h
    const path =
      h <= 0
        ? ''
        : `M${x},${pad.top + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW.value - r} Q${x + barW.value},${top} ${x + barW.value},${top + r} V${pad.top + plotH} Z`
    return { ...d, i, x, h, top, path }
  }),
)

const peak = computed(() => bars.value.reduce<(typeof bars.value)[number] | null>((m, b) => (b.revenueVnd > 0 && (!m || b.revenueVnd > m.revenueVnd) ? b : m), null))

// Nhãn trục X: tối đa ~8 nhãn, luôn có ngày cuối.
const xLabels = computed(() => {
  const n = props.daily.length
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW.value / 80))))
  return bars.value.filter((b) => (n - 1 - b.i) % every === 0)
})

const tip = computed(() => (active.value === null ? null : bars.value[active.value] ?? null))
const tipLeft = computed(() => {
  if (!tip.value) return 0
  const cx = tip.value.x + barW.value / 2
  return Math.min(Math.max(cx, 90), width.value - 90)
})

function onMove(e: PointerEvent) {
  const rect = (e.currentTarget as SVGElement).getBoundingClientRect()
  const i = Math.floor((e.clientX - rect.left - pad.left) / band.value)
  active.value = i >= 0 && i < props.daily.length ? i : null
}

function onKey(e: KeyboardEvent) {
  const n = props.daily.length
  if (!n) return
  if (e.key === 'ArrowRight') active.value = Math.min(n - 1, (active.value ?? -1) + 1)
  else if (e.key === 'ArrowLeft') active.value = Math.max(0, (active.value ?? n) - 1)
  else if (e.key === 'Home') active.value = 0
  else if (e.key === 'End') active.value = n - 1
  else if (e.key === 'Escape') active.value = null
  else return
  e.preventDefault()
}

const totalRevenue = computed(() => props.daily.reduce((s, d) => s + d.revenueVnd, 0))
const ariaLabel = computed(
  () => `Doanh thu theo ngày, ${props.daily.length} ngày, tổng ${vnd(totalRevenue.value)}` + (peak.value ? `; cao nhất ${dayLabel(peak.value.date)}: ${vnd(peak.value.revenueVnd)}` : ''),
)
</script>

<template>
  <div class="rev-chart" :class="{ 'is-loading': loading }">
    <div class="chart-tools">
      <button type="button" class="chip-btn" :aria-pressed="showTable" @click="showTable = !showTable">
        {{ showTable ? 'Xem biểu đồ' : 'Xem bảng' }}
      </button>
    </div>

    <div v-show="!showTable" ref="box" class="chart-box">
      <svg
        :width="width"
        :height="height"
        role="img"
        :aria-label="ariaLabel"
        tabindex="0"
        @pointermove="onMove"
        @pointerleave="active = null"
        @keydown="onKey"
        @blur="active = null"
      >
        <g class="grid">
          <g v-for="t in ticks" :key="t">
            <line :x1="pad.left" :x2="width - pad.right" :y1="y(t)" :y2="y(t)" />
            <text :x="pad.left - 8" :y="y(t) + 4" text-anchor="end">{{ t === 0 ? '0' : compactVnd(t) }}</text>
          </g>
        </g>
        <rect
          v-if="tip"
          class="hover-band"
          :x="pad.left + tip.i * band"
          :y="pad.top"
          :width="band"
          :height="plotH"
        />
        <g class="bars">
          <path
            v-for="b in bars"
            :key="b.date"
            :d="b.path"
            class="bar"
            :class="{ dim: tip && tip.i !== b.i }"
            :style="{ animationDelay: `${Math.min(b.i * 14, 500)}ms` }"
          />
        </g>
        <line class="baseline" :x1="pad.left" :x2="width - pad.right" :y1="pad.top + plotH" :y2="pad.top + plotH" />
        <text v-if="peak && !tip" class="peak-label" :x="peak.x + barW / 2" :y="peak.top - 8" text-anchor="middle">
          {{ compactVnd(peak.revenueVnd) }}
        </text>
        <g class="x-axis">
          <text v-for="b in xLabels" :key="b.date" :x="b.x + barW / 2" :y="height - 8" text-anchor="middle">{{ dayLabel(b.date) }}</text>
        </g>
      </svg>
      <div v-if="tip" class="chart-tip" :style="{ left: `${tipLeft}px` }" role="status">
        <strong>{{ vnd(tip.revenueVnd) }}</strong>
        <span><i class="key-line" aria-hidden="true"></i>{{ num(tip.orders) }} đơn đã trả</span>
        <small>{{ dayLabel(tip.date, true) }}</small>
      </div>
    </div>

    <div v-if="showTable" class="table-wrap">
      <table class="adm-table compact">
        <thead>
          <tr><th>Ngày</th><th class="num">Đơn đã trả</th><th class="num">Doanh thu</th></tr>
        </thead>
        <tbody>
          <tr v-for="d in [...daily].reverse()" :key="d.date">
            <td>{{ dayLabel(d.date, true) }}</td>
            <td class="num">{{ num(d.orders) }}</td>
            <td class="num">{{ vnd(d.revenueVnd) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.rev-chart { position: relative; transition: opacity .2s; }
.rev-chart.is-loading { opacity: .55; }
.chart-tools { display: flex; justify-content: flex-end; margin: -8px 0 4px; }
.rev-chart { min-width: 0; }
.chart-box { position: relative; width: 100%; min-width: 0; overflow: hidden; padding-top: 4px; }
svg { display: block; overflow: visible; outline: none; touch-action: pan-y; }
svg:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 4px; border-radius: 8px; }
.grid line { stroke: var(--adm-grid); stroke-width: 1; shape-rendering: crispEdges; }
.grid text, .x-axis text { fill: var(--adm-ink-3); font-size: 11px; font-variant-numeric: tabular-nums; }
.baseline { stroke: var(--adm-axis); stroke-width: 1; shape-rendering: crispEdges; }
.hover-band { fill: var(--adm-accent-wash); }
.bar {
  fill: var(--adm-series-1);
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: bar-grow .6s cubic-bezier(.2, .8, .2, 1) both;
  transition: opacity .15s;
}
.bar.dim { opacity: .45; }
.peak-label { fill: var(--adm-ink); font-size: 12px; font-weight: 600; }
.chart-tip {
  position: absolute; top: 0; transform: translate(-50%, -6px);
  display: grid; gap: 2px; min-width: 150px; padding: 10px 12px;
  background: var(--adm-navy); color: #fff; border-radius: 12px;
  box-shadow: 0 12px 30px rgba(11, 26, 56, .28); pointer-events: none; font-size: 12px;
}
.chart-tip strong { font-size: 16px; }
.chart-tip span { color: #c7d4ea; display: flex; align-items: center; gap: 6px; }
.chart-tip small { color: #8fa0ba; }
.key-line { width: 12px; height: 2px; border-radius: 2px; background: var(--adm-cyan); display: inline-block; }
.table-wrap { max-height: 300px; overflow: auto; }
@keyframes bar-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@media (prefers-reduced-motion: reduce) { .bar { animation: none; } }
</style>
