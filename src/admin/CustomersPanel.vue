<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PaginationBar from '../components/PaginationBar.vue'
import { adminApi, ApiError, type AdminCustomer, type ExportFormat, type Paged, type UserDirectoryEntry } from '../api'
import { useAuthStore } from '../stores/auth'
import ExportButtons from './ExportButtons.vue'
import LockDialog from './LockDialog.vue'
import { dateTime, num, vnd } from './format'

const emit = defineEmits<{ (e: 'audit', userId: string): void }>()
const auth = useAuthStore()

const q = ref('')
const qApplied = ref('')
const role = ref('')
const page = ref(1)
const pageSize = ref(20)
const data = ref<Paged<AdminCustomer> | null>(null)
const loading = ref(false)
const error = ref('')
const notice = ref('')
const dialog = ref<{ customer: AdminCustomer; mode: 'lock' | 'unlock' } | null>(null)
let timer = 0
let seq = 0

const filter = computed(() => ({ q: qApplied.value || undefined, role: role.value || undefined }))

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await adminApi.customers({ ...filter.value, page: page.value, pageSize: pageSize.value })
    if (my === seq) data.value = r
  } catch (e) {
    if (my === seq) error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách khách hàng.'
  } finally {
    if (my === seq) loading.value = false
  }
}
onMounted(load)
onBeforeUnmount(() => clearTimeout(timer))
watch(q, (value) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => (qApplied.value = value.trim()), 300)
})
// Review N3: đổi bộ lọc ở trang > 1 chỉ đặt lại page (watcher page tải đúng một lần).
watch([role, qApplied, pageSize], () => {
  if (page.value !== 1) page.value = 1
  else load()
})
watch(page, load)

const runExport = (format: ExportFormat) => adminApi.exportCustomers(filter.value, format)

function openDialog(customer: AdminCustomer, mode: 'lock' | 'unlock') {
  notice.value = ''
  dialog.value = { customer, mode }
}

/** Server trả dòng tài khoản đã cập nhật ⇒ thay tại chỗ (giữ số đơn/chi tiêu đang hiển thị), không tải lại cả trang. */
function onDone(entry: UserDirectoryEntry) {
  const mode = dialog.value?.mode
  dialog.value = null
  if (data.value) {
    data.value = { ...data.value, items: data.value.items.map((c) => (c.id === entry.id ? { ...c, ...entry } : c)) }
  }
  notice.value = mode === 'lock' ? `Đã khoá ${entry.email} và đăng xuất mọi thiết bị của tài khoản này.` : `Đã mở khoá ${entry.email}.`
}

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
    <div class="filter-row end">
      <ExportButtons what="tài khoản" :run="runExport" />
    </div>
    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
    <p v-if="notice" class="adm-ok notice" role="status">{{ notice }}</p>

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
              <th><span class="sr-only">Thao tác</span></th>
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
              <td><span class="acc" :class="`s-${c.status}`">{{ STATUS_LABEL[c.status] }}</span></td>
              <td class="num">{{ num(c.paidOrders) }}</td>
              <td class="num strong">{{ c.spentVnd ? vnd(c.spentVnd) : '—' }}</td>
              <td>{{ dateTime(c.lastOrderAt) }}</td>
              <td>{{ dateTime(c.createdAt) }}</td>
              <td class="row-actions">
                <template v-if="c.id !== auth.user?.id && c.status !== 'disabled'">
                  <button v-if="c.status === 'active'" type="button" class="chip-btn danger-text" @click="openDialog(c, 'lock')">Khoá</button>
                  <button v-else type="button" class="chip-btn" @click="openDialog(c, 'unlock')">Mở khoá</button>
                </template>
                <button type="button" class="chip-btn" :aria-label="`Nhật ký khoá/mở khoá của ${c.email}`" @click="emit('audit', c.id)">Nhật ký</button>
              </td>
            </tr>
            <tr v-if="data && data.items.length === 0"><td colspan="8" class="empty-cell">Không có tài khoản nào khớp.</td></tr>
            <tr v-if="!data && loading"><td colspan="8" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="data && data.total > 0" class="pager">
        <PaginationBar v-model:current-page="page" v-model:page-size="pageSize" :total-items="data.total" :page-size-options="[10, 20, 50]" item-label="tài khoản" theme="light" />
      </div>
    </div>

    <LockDialog
      v-if="dialog"
      :customer="dialog.customer"
      :mode="dialog.mode"
      @close="dialog = null"
      @done="onDone"
      @stale="load"
    />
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
.filter-row.end { justify-content: flex-end; margin-top: -4px; }
.notice { margin-bottom: 12px; }
.acc { font-size: 13px; }
.s-locked { color: var(--adm-critical); font-weight: 600; }
.s-disabled { color: var(--adm-ink-3); }
.row-actions { white-space: nowrap; text-align: right; }
.row-actions .chip-btn + .chip-btn { margin-left: 6px; }
.danger-text { color: var(--adm-critical); }
.r-editor { background: var(--adm-accent-wash); color: var(--adm-accent); border-color: transparent; }
</style>
