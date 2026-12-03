<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PaginationBar from '../components/PaginationBar.vue'
import { adminApi, ApiError, type AdminOrderSummary, type ExportFormat, type Paged } from '../api'
import type { OrderStatus } from '../api/orders'
import ExportButtons from './ExportButtons.vue'
import OrderDrawer from './OrderDrawer.vue'
import StatusPill from './StatusPill.vue'
import { STATUS_META, STATUS_ORDER, dateTime, vnd } from './format'

const props = defineProps<{ initialStatus?: string }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

/** Khớp giới hạn của server (AdminOrdersHandler.MinFilterDay/MaxFilterDay) — ngoài khoảng ⇒ 400 sales.bad_range. */
const MIN_DAY = '2020-01-01'
const MAX_DAY = '2100-12-31'

const status = ref<string>(props.initialStatus ?? '')
const q = ref('')
/** Từ khoá đã "chốt" sau 300 ms ngừng gõ — chỉ giá trị này mới kích hoạt tải lại. */
const qApplied = ref('')
const from = ref('')
const to = ref('')
const page = ref(1)
const pageSize = ref(20)
const data = ref<Paged<AdminOrderSummary> | null>(null)
const loading = ref(false)
const error = ref('')
const openCode = ref<string | null>(null)
let timer = 0
let seq = 0

const rangeError = computed(() => {
  if (from.value && (from.value < MIN_DAY || from.value > MAX_DAY)) return 'Ngày "từ" phải trong khoảng 2020–2100.'
  if (to.value && (to.value < MIN_DAY || to.value > MAX_DAY)) return 'Ngày "đến" phải trong khoảng 2020–2100.'
  if (from.value && to.value && from.value > to.value) return 'Ngày "từ" phải trước hoặc bằng ngày "đến".'
  return ''
})

/** Bộ lọc hiện hành — dùng chung cho danh sách và file tải về, để file luôn khớp đúng thứ đang xem. */
const filter = computed(() => ({
  status: status.value || undefined,
  q: qApplied.value || undefined,
  from: from.value || undefined,
  to: to.value || undefined,
}))

async function load() {
  if (rangeError.value) return // không gửi request chắc chắn bị 400; lỗi hiện ngay dưới ô ngày
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await adminApi.orders({ ...filter.value, page: page.value, pageSize: pageSize.value })
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách đơn.'
  } finally {
    if (my === seq) loading.value = false
  }
}

onMounted(load)
onBeforeUnmount(() => clearTimeout(timer))
watch(() => props.initialStatus, (s) => (status.value = s ?? ''))
watch(q, (value) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => (qApplied.value = value.trim()), 300)
})
// Review N3: trước đây đổi bộ lọc khi đang ở trang 3 ⇒ watcher bộ lọc gọi load() VÀ đặt page = 1 ⇒ watcher page gọi
// load() lần nữa (2 request, request đầu còn hỏi trang 3 với bộ lọc mới). Nay: đổi bộ lọc ⇒ nếu chưa ở trang 1 thì
// chỉ đặt page = 1 (watcher page tải đúng một lần); nếu đã ở trang 1 thì tải luôn.
watch([status, qApplied, from, to, pageSize], () => {
  if (page.value !== 1) page.value = 1
  else load()
})
watch(page, load)

function clearDates() {
  from.value = ''
  to.value = ''
}

function onChanged() {
  load()
  emit('changed')
}

const runExport = (format: ExportFormat) => adminApi.exportOrders(filter.value, format)

const chips: { value: string; label: string; color?: string }[] = [
  { value: '', label: 'Tất cả' },
  ...STATUS_ORDER.map((s: OrderStatus) => ({ value: s, label: STATUS_META[s].short, color: STATUS_META[s].color })),
]
</script>

<template>
  <section aria-labelledby="orders-title">
    <h2 id="orders-title" class="sr-only">Đơn hàng</h2>
    <div class="filter-row">
      <div class="chips" role="radiogroup" aria-label="Lọc theo trạng thái">
        <button
          v-for="c in chips"
          :key="c.value"
          type="button"
          role="radio"
          class="chip"
          :class="{ on: status === c.value }"
          :aria-checked="status === c.value"
          @click="status = c.value"
        >
          <i v-if="c.color" :style="{ background: c.color }" aria-hidden="true"></i>{{ c.label }}
        </button>
      </div>
      <label class="search">
        <span class="sr-only">Tìm đơn</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input v-model="q" type="search" placeholder="Mã đơn DX…, email hoặc tên khách" maxlength="100" />
      </label>
    </div>
    <div class="filter-row second">
      <fieldset class="dates">
        <legend class="sr-only">Lọc theo ngày tạo đơn (giờ Việt Nam)</legend>
        <label>Từ ngày <input v-model="from" type="date" :min="MIN_DAY" :max="to || MAX_DAY" /></label>
        <label>Đến ngày <input v-model="to" type="date" :min="from || MIN_DAY" :max="MAX_DAY" /></label>
        <button v-if="from || to" type="button" class="btn-ghost small-btn" @click="clearDates">Bỏ lọc ngày</button>
      </fieldset>
      <ExportButtons what="đơn hàng" :run="runExport" :disabled="!!rangeError" />
    </div>
    <p v-if="rangeError" class="adm-alert" role="alert">{{ rangeError }}</p>

    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && data }">
      <div class="table-scroll">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>Khách hàng</th>
              <th>Trạng thái</th>
              <th class="num">Số dòng</th>
              <th class="num">Tổng tiền</th>
              <th>Tạo lúc</th>
              <th>Trả tiền lúc</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in data?.items ?? []" :key="o.code" class="clickable" tabindex="0" @click="openCode = o.code" @keydown.enter="openCode = o.code">
              <td><span class="mono strong">{{ o.code }}</span></td>
              <td>
                <span class="cell-title">{{ o.customerName }}</span>
                <span class="cell-sub">{{ o.customerEmail }}</span>
              </td>
              <td><StatusPill :status="o.status" /></td>
              <td class="num">{{ o.itemCount }}</td>
              <td class="num strong">{{ vnd(o.totalVnd) }}</td>
              <td>{{ dateTime(o.createdAt) }}</td>
              <td>{{ dateTime(o.paidAt) }}</td>
            </tr>
            <tr v-if="data && data.items.length === 0">
              <td colspan="7" class="empty-cell">Không có đơn nào khớp bộ lọc.</td>
            </tr>
            <tr v-if="!data && loading">
              <td colspan="7" class="empty-cell">Đang tải…</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="data && data.total > 0" class="pager">
        <PaginationBar
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total-items="data.total"
          :page-size-options="[10, 20, 50]"
          item-label="đơn"
          theme="light"
        />
      </div>
    </div>

    <OrderDrawer v-if="openCode" :code="openCode" @close="openCode = null" @changed="onChanged" />
  </section>
</template>

<style scoped>
.filter-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.pager { padding: 12px 16px; border-top: 1px solid var(--adm-line); }
.filter-row.second { align-items: flex-start; }
.dates { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0; padding: 0; border: 0; }
.dates label { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--adm-ink-2); }
.dates input { border: 1px solid var(--adm-line); border-radius: 999px; padding: 7px 12px; font: 14px var(--font-body); color: var(--adm-ink); background: #fff; }
.dates input:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 1px; }
.small-btn { padding: 6px 12px; font-size: 13px; }
</style>
