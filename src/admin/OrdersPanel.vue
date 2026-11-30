<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PaginationBar from '../components/PaginationBar.vue'
import { adminApi, ApiError, type AdminOrderSummary, type Paged } from '../api'
import type { OrderStatus } from '../api/orders'
import OrderDrawer from './OrderDrawer.vue'
import StatusPill from './StatusPill.vue'
import { STATUS_META, STATUS_ORDER, dateTime, vnd } from './format'

const props = defineProps<{ initialStatus?: string }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const status = ref<string>(props.initialStatus ?? '')
const q = ref('')
const page = ref(1)
const pageSize = ref(20)
const data = ref<Paged<AdminOrderSummary> | null>(null)
const loading = ref(false)
const error = ref('')
const openCode = ref<string | null>(null)
let timer = 0
let seq = 0

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await adminApi.orders({ status: status.value || undefined, q: q.value.trim() || undefined, page: page.value, pageSize: pageSize.value })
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
watch([status, pageSize], () => {
  page.value = 1
  load()
})
watch(page, load)
watch(q, () => {
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    page.value = 1
    load()
  }, 300)
})

function onChanged() {
  load()
  emit('changed')
}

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
</style>
