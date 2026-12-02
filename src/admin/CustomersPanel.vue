<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PaginationBar from '../components/PaginationBar.vue'
import { adminApi, ApiError, type AdminCustomer, type Paged } from '../api'
import { dateTime, num, vnd } from './format'

const q = ref('')
const role = ref('')
const page = ref(1)
const pageSize = ref(20)
const data = ref<Paged<AdminCustomer> | null>(null)
const loading = ref(false)
const error = ref('')
let timer = 0
let seq = 0

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await adminApi.customers({ q: q.value.trim() || undefined, role: role.value || undefined, page: page.value, pageSize: pageSize.value })
    if (my === seq) data.value = r
  } catch (e) {
    if (my === seq) error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách khách hàng.'
  } finally {
    if (my === seq) loading.value = false
  }
}
onMounted(load)
onBeforeUnmount(() => clearTimeout(timer))
watch([role, pageSize], () => {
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

const ROLES = [
  { value: '', label: 'Tất cả' },
  { value: 'customer', label: 'Khách hàng' },
  { value: 'editor', label: 'Biên tập' },
  { value: 'admin', label: 'Admin' },
]
const ROLE_LABEL: Record<string, string> = { customer: 'Khách hàng', editor: 'Biên tập', admin: 'Admin' }
const STATUS_LABEL: Record<string, string> = { active: 'Hoạt động', locked: 'Đã khoá', disabled: 'Đã xoá dữ liệu' }
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
</script>

<template>
  <section aria-labelledby="cus-title">
    <h2 id="cus-title" class="sr-only">Khách hàng</h2>
    <div class="filter-row">
      <div class="chips" role="radiogroup" aria-label="Lọc theo vai trò">
        <button v-for="r in ROLES" :key="r.value" type="button" role="radio" class="chip" :class="{ on: role === r.value }" :aria-checked="role === r.value" @click="role = r.value">
          {{ r.label }}
        </button>
      </div>
      <label class="search">
        <span class="sr-only">Tìm khách hàng</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input v-model="q" type="search" placeholder="Email hoặc họ tên" maxlength="100" />
      </label>
    </div>
    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && data }">
      <div class="table-scroll">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Tài khoản</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th class="num">Đơn đã trả</th>
              <th class="num">Tổng chi tiêu</th>
              <th>Đơn gần nhất</th>
              <th>Đăng ký</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in data?.items ?? []" :key="c.id">
              <td>
                <div class="who">
                  <span class="avatar" aria-hidden="true">{{ initials(c.fullName) }}</span>
                  <span>
                    <span class="cell-title">{{ c.fullName }}</span>
                    <span class="cell-sub">{{ c.email }}<template v-if="c.companyName"> · {{ c.companyName }}</template></span>
                  </span>
                </div>
              </td>
              <td><span class="role" :class="`r-${c.role}`">{{ ROLE_LABEL[c.role] }}</span></td>
              <td>{{ STATUS_LABEL[c.status] }}</td>
              <td class="num">{{ num(c.paidOrders) }}</td>
              <td class="num strong">{{ c.spentVnd ? vnd(c.spentVnd) : '—' }}</td>
              <td>{{ dateTime(c.lastOrderAt) }}</td>
              <td>{{ dateTime(c.createdAt) }}</td>
            </tr>
            <tr v-if="data && data.items.length === 0"><td colspan="7" class="empty-cell">Không có tài khoản nào khớp.</td></tr>
            <tr v-if="!data && loading"><td colspan="7" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="data && data.total > 0" class="pager">
        <PaginationBar v-model:current-page="page" v-model:page-size="pageSize" :total-items="data.total" :page-size-options="[10, 20, 50]" item-label="tài khoản" theme="light" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.filter-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.pager { padding: 12px 16px; border-top: 1px solid var(--adm-line); }
.who { display: flex; align-items: center; gap: 10px; }
.avatar { width: 34px; height: 34px; flex: none; border-radius: 50%; display: grid; place-items: center; font: 700 12px var(--font-heading); color: #fff; background: linear-gradient(135deg, #162b5a, #0062ff); }
.role { font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: var(--adm-canvas); border: 1px solid var(--adm-line); color: var(--adm-ink-2); }
.r-admin { background: var(--adm-navy); color: #fff; border-color: var(--adm-navy); }
.r-editor { background: var(--adm-accent-wash); color: var(--adm-accent); border-color: transparent; }
</style>
