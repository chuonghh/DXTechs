<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { adminApi, ApiError, type SalesOverview, type StockLevel } from '../api'
import type { OrderStatus } from '../api/orders'
import RevenueChart from './RevenueChart.vue'
import StatusBar from './StatusBar.vue'
import TopProducts from './TopProducts.vue'
import { compactVnd, dateTime, dayLabel, delta, num, pct, vnd } from './format'
import { useCountUp } from './useCountUp'

const props = defineProps<{ stock: StockLevel[]; lowStockThreshold: number }>()
const emit = defineEmits<{ (e: 'go', tab: string, filter?: string): void }>()

const RANGES = [
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày' },
]
const days = ref(30)
const data = ref<SalesOverview | null>(null)
const loading = ref(false)
const error = ref('')

// Bấm nhanh 7 → 90 ngày: request 7 ngày về sau sẽ ghi đè số liệu 90 ngày ⇒ chỉ nhận kết quả của lần gọi mới nhất
// (review C1, cùng kiểu với OrdersPanel/CustomersPanel).
let seq = 0
async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await adminApi.overview(days.value)
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = e instanceof ApiError ? e.message : 'Không tải được số liệu. Kiểm tra kết nối rồi thử lại.'
  } finally {
    if (my === seq) loading.value = false
  }
}
onMounted(load)
watch(days, load)
defineExpose({ reload: load })

const revenue = useCountUp(computed(() => data.value?.current.revenueVnd ?? 0))
const revenueDelta = computed(() => (data.value ? delta(data.value.current.revenueVnd, data.value.previous.revenueVnd) : 0))

const tiles = computed(() => {
  const d = data.value
  if (!d) return []
  const c = d.current
  const p = d.previous
  return [
    { key: 'orders', label: 'Đơn đã thanh toán', value: num(c.paidOrders), d: delta(c.paidOrders, p.paidOrders), upGood: true },
    { key: 'aov', label: 'Giá trị đơn trung bình', value: compactVnd(c.averageOrderVnd), title: vnd(c.averageOrderVnd), d: delta(c.averageOrderVnd, p.averageOrderVnd), upGood: true },
    { key: 'buyers', label: 'Khách đã mua', value: num(c.buyers), d: delta(c.buyers, p.buyers), upGood: true, sub: `${num(d.newCustomers)} tài khoản mới` },
    { key: 'refund', label: 'Đã hoàn tiền', value: compactVnd(c.refundedVnd), title: vnd(c.refundedVnd), d: delta(c.refundedVnd, p.refundedVnd), upGood: false, sub: `${num(c.refundedOrders)} đơn` },
  ]
})

const lowStock = computed(() => props.stock.filter((s) => s.isActive && s.available < props.lowStockThreshold))

const todos = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    { key: 'paid', tab: 'orders', filter: 'paid', count: d.paidAwaitingDelivery, label: 'Đơn đã trả tiền, chờ giao tay', tone: d.paidAwaitingDelivery ? 'serious' : 'good', icon: '◐' },
    { key: 'pay', tab: 'payments', count: d.unresolvedPayments, label: 'Khoản tiền lệch chưa xử lý', tone: d.unresolvedPayments ? 'critical' : 'good', icon: '⚠' },
    { key: 'stock', tab: 'inventory', count: lowStock.value.length, label: `Gói còn dưới ${props.lowStockThreshold} key`, tone: lowStock.value.length ? 'warning' : 'good', icon: '▤' },
    { key: 'pending', tab: 'orders', filter: 'pending_payment', count: d.pendingNow, label: 'Đơn đang chờ khách chuyển khoản', tone: 'neutral', icon: '◷' },
  ]
})

function deltaText(x: number | null) {
  if (x === null) return 'Kỳ trước chưa có'
  if (x === 0) return '0%'
  return pct(x)
}
function deltaTone(x: number | null, upGood: boolean) {
  if (x === null || x === 0) return 'flat'
  return x > 0 === upGood ? 'good' : 'bad'
}
const pick = (s: OrderStatus) => emit('go', 'orders', s)
</script>

<template>
  <section class="overview" aria-labelledby="ov-title">
    <div class="filter-row">
      <h2 id="ov-title" class="sr-only">Tổng quan bán hàng</h2>
      <div class="range" role="radiogroup" aria-label="Khoảng thời gian">
        <button
          v-for="r in RANGES"
          :key="r.value"
          type="button"
          role="radio"
          :aria-checked="days === r.value"
          :class="{ on: days === r.value }"
          @click="days = r.value"
        >
          {{ r.label }}
        </button>
      </div>
      <span v-if="data" class="range-note">
        {{ dayLabel(data.from) }} – {{ dayLabel(data.to) }}/{{ data.to.slice(0, 4) }} · so với {{ data.days }} ngày liền trước · cập nhật {{ dateTime(data.generatedAt) }}
      </span>
      <button type="button" class="chip-btn" :disabled="loading" @click="load">{{ loading ? 'Đang tải…' : 'Làm mới' }}</button>
    </div>

    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>

    <div v-if="!data && loading" class="skeleton-grid" aria-busy="true">
      <div class="sk hero-sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div>
    </div>

    <template v-if="data">
      <div class="kpi-grid" :class="{ refetch: loading }">
        <article class="hero-card rise" style="--d: 0ms">
          <span class="eyebrow-pill on-dark">Doanh thu {{ data.days }} ngày</span>
          <p class="hero-figure" :title="vnd(data.current.revenueVnd)">{{ vnd(revenue) }}</p>
          <p class="hero-delta" :class="deltaTone(revenueDelta, true)">
            <span aria-hidden="true">{{ revenueDelta === null ? '★' : revenueDelta > 0 ? '▲' : revenueDelta < 0 ? '▼' : '■' }}</span>
            <template v-if="revenueDelta === null">Kỳ trước chưa có doanh thu để so sánh</template>
            <template v-else>{{ deltaText(revenueDelta) }} so với kỳ trước ({{ compactVnd(data.previous.revenueVnd) }})</template>
          </p>
          <p class="hero-foot">Tính các đơn đã trả tiền trong kỳ, không gồm đơn đã hoàn.</p>
        </article>

        <article v-for="(t, i) in tiles" :key="t.key" class="stat-tile rise" :style="{ '--d': `${(i + 1) * 60}ms` }">
          <span class="tile-label">{{ t.label }}</span>
          <strong class="tile-value" :title="t.title">{{ t.value }}</strong>
          <span class="tile-delta" :class="deltaTone(t.d, t.upGood)">
            <span aria-hidden="true">{{ t.d === null ? '★' : t.d > 0 ? '▲' : t.d < 0 ? '▼' : '■' }}</span>
            {{ deltaText(t.d) }}
            <span v-if="t.d !== null" class="vs">so với kỳ trước</span>
          </span>
          <span v-if="t.sub" class="tile-sub">{{ t.sub }}</span>
        </article>
      </div>

      <div class="todo-row">
        <button
          v-for="(t, i) in todos"
          :key="t.key"
          type="button"
          class="todo rise"
          :class="`tone-${t.tone}`"
          :style="{ '--d': `${300 + i * 60}ms` }"
          @click="emit('go', t.tab, t.filter)"
        >
          <span class="todo-icon" aria-hidden="true">{{ t.tone === 'good' ? '✓' : t.icon }}</span>
          <span class="todo-count">{{ num(t.count) }}</span>
          <span class="todo-label">{{ t.label }}</span>
          <span class="todo-go" aria-hidden="true">→</span>
        </button>
      </div>

      <div class="chart-grid">
        <article class="adm-card wide rise" style="--d: 380ms">
          <header class="card-head">
            <div>
              <h3>Doanh thu theo ngày</h3>
              <p>VND, theo giờ Việt Nam. Rê chuột hoặc dùng phím ← → trên biểu đồ để xem từng ngày.</p>
            </div>
          </header>
          <RevenueChart :daily="data.daily" :loading="loading" />
        </article>

        <article class="adm-card rise" style="--d: 440ms">
          <header class="card-head">
            <div>
              <h3>Đơn theo trạng thái</h3>
              <p>Đơn tạo trong kỳ. Bấm một phần để mở danh sách đơn.</p>
            </div>
          </header>
          <StatusBar :statuses="data.statuses" @pick="pick" />
        </article>

        <article class="adm-card rise" style="--d: 500ms">
          <header class="card-head">
            <div>
              <h3>Sản phẩm bán chạy</h3>
              <p>Top {{ data.topProducts.length || 5 }} theo doanh thu trong kỳ.</p>
            </div>
          </header>
          <TopProducts :items="data.topProducts" />
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped>
.filter-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin-bottom: 20px; }
.range { display: inline-flex; padding: 4px; border-radius: 999px; background: #fff; border: 1px solid var(--adm-line); }
.range button { border: 0; background: transparent; padding: 8px 16px; border-radius: 999px; font: 600 14px var(--font-body); color: var(--adm-ink-2); cursor: pointer; transition: background .2s, color .2s; }
.range button.on { background: var(--adm-navy); color: #fff; }
.range button:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.range-note { color: var(--adm-ink-3); font-size: 13px; flex: 1 1 260px; }

.kpi-grid { display: grid; grid-template-columns: 1.6fr repeat(2, 1fr); gap: 16px; transition: opacity .2s; }
.kpi-grid.refetch { opacity: .6; }
.hero-card {
  grid-row: span 2; position: relative; overflow: hidden; padding: 28px; border-radius: 24px; color: #fff;
  background: radial-gradient(120% 90% at 0% 0%, #1b3a7a 0%, #0f224a 45%, #0b1a38 100%);
  display: flex; flex-direction: column; gap: 12px; min-height: 250px;
}
.hero-card::after { content: ''; position: absolute; inset: auto -40px -60px auto; width: 220px; height: 220px; border-radius: 50%; background: radial-gradient(circle, rgba(0,194,255,.35), transparent 70%); pointer-events: none; }
.hero-figure { margin: auto 0 0; font: 800 clamp(38px, 4.6vw, 56px)/1.05 var(--font-heading); letter-spacing: -0.02em; }
.hero-delta { margin: 0; font-size: 14px; display: flex; gap: 6px; align-items: center; }
.hero-delta.good { color: #5ee0a0; }
.hero-delta.bad { color: #ff9d8c; }
.hero-delta.flat { color: #c7d4ea; }
.hero-foot { margin: 0; font-size: 12px; color: #8fa0ba; }
.stat-tile { background: #fff; border: 1px solid var(--adm-line); border-radius: 20px; padding: 18px 20px; display: grid; gap: 6px; align-content: start; }
.tile-label { font-size: 13px; color: var(--adm-ink-3); }
.tile-value { font: 700 28px/1.1 var(--font-heading); color: var(--adm-ink); }
.tile-delta { font-size: 12px; font-weight: 600; display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.tile-delta .vs { color: var(--adm-ink-3); font-weight: 400; }
.tile-delta.good { color: var(--adm-good); }
.tile-delta.bad { color: var(--adm-critical); }
.tile-delta.flat { color: var(--adm-ink-3); }
.tile-sub { font-size: 12px; color: var(--adm-ink-3); }

.todo-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0; }
.todo { display: grid; grid-template-columns: auto 1fr auto; grid-template-areas: 'icon count go' 'label label label'; align-items: center; gap: 4px 10px; text-align: left; padding: 14px 16px; background: #fff; border: 1px solid var(--adm-line); border-left: 4px solid var(--tone); border-radius: 16px; cursor: pointer; font: inherit; transition: transform .2s, box-shadow .2s; }
.todo:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(15, 34, 74, .08); }
.todo:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.todo-icon { grid-area: icon; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 8px; background: color-mix(in srgb, var(--tone) 14%, #fff); color: var(--tone); font-size: 14px; }
.todo-count { grid-area: count; font: 700 22px var(--font-heading); color: var(--adm-ink); }
.todo-go { grid-area: go; color: var(--adm-ink-3); }
.todo-label { grid-area: label; font-size: 13px; color: var(--adm-ink-2); }
.tone-good { --tone: var(--adm-good); }
.tone-warning { --tone: var(--adm-warning); }
.tone-serious { --tone: var(--adm-serious); }
.tone-critical { --tone: var(--adm-critical); }
.tone-neutral { --tone: var(--adm-ink-3); }

.chart-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.wide { grid-column: 1 / -1; }
.chart-grid > *, .kpi-grid > *, .todo-row > * { min-width: 0; }

.skeleton-grid { display: grid; grid-template-columns: 1.6fr 1fr 1fr; gap: 16px; }
.sk { height: 117px; border-radius: 20px; background: linear-gradient(90deg, #f1ede4, #f8f5ef, #f1ede4); background-size: 200% 100%; animation: shimmer 1.2s infinite; }
.hero-sk { grid-row: span 2; height: 250px; border-radius: 24px; }
@keyframes shimmer { to { background-position: -200% 0; } }

@media (max-width: 1080px) {
  .kpi-grid { grid-template-columns: 1fr 1fr; }
  .hero-card { grid-column: 1 / -1; grid-row: auto; min-height: 200px; }
  .todo-row { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 720px) {
  .chart-grid { grid-template-columns: 1fr; }
  .kpi-grid, .todo-row { grid-template-columns: 1fr; }
}
</style>
