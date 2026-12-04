<script setup lang="ts">
// Hàng chờ đăng ký tư vấn / khoá học (CT-C2, giao diện CT-UI): bảng + chip lọc, bấm dòng mở ngăn kéo chi tiết.
// Lead quá 24 tháng được server ẩn danh hoá (không còn tên, liên hệ).
import { onMounted, ref, watch } from 'vue'
import { ApiError, contentAdmin, type AdminLead, type LeadStatus } from '../api'
import ContentStatusPill from './ContentStatusPill.vue'
import LeadDrawer from './LeadDrawer.vue'
import { LEAD_STATUS, relative, dateTime } from './meta'

const emit = defineEmits<{ changed: [] }>()

const status = ref<LeadStatus | ''>('new')
const items = ref<AdminLead[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const error = ref('')
const openId = ref<string | null>(null)

const FILTERS: { id: LeadStatus | ''; label: string }[] = [
  { id: 'new', label: 'Mới' },
  { id: 'contacted', label: 'Đã liên hệ' },
  { id: 'closed', label: 'Đã xong' },
  { id: '', label: 'Tất cả' },
]

async function load(more = false) {
  loading.value = true
  error.value = ''
  try {
    const page = await contentAdmin.leads(status.value || undefined, more ? cursor.value ?? undefined : undefined)
    items.value = more ? [...items.value, ...page.items] : page.items
    cursor.value = page.nextCursor
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách.'
  } finally {
    loading.value = false
  }
}

function onUpdated(saved: AdminLead) {
  items.value = items.value.map((l) => (l.id === saved.id ? { ...saved, postTitle: l.postTitle } : l))
  emit('changed')
}

const contact = (l: AdminLead) => (l.anonymized ? 'Đã ẩn danh' : [l.phone, l.email].filter(Boolean).join(' · ') || '—')

watch(status, () => void load())
onMounted(() => void load())
</script>

<template>
  <section class="leads-panel">
    <div class="panel-intro">
      <h2>Đăng ký tư vấn &amp; khoá học</h2>
      <p>Khách để lại thông tin từ trang Giải pháp, Đào tạo và Liên hệ. Gọi lại trong 24 giờ làm việc, ghi chú kết quả rồi chuyển trạng thái.</p>
    </div>

    <div class="ce-toolbar-row lp-filters" role="group" aria-label="Lọc theo trạng thái">
      <button v-for="f in FILTERS" :key="f.id" type="button" class="chip" :class="{ on: status === f.id }" :aria-pressed="status === f.id" @click="status = f.id">
        <i v-if="f.id" :style="{ background: LEAD_STATUS[f.id].color }" />{{ f.label }}
      </button>
    </div>
    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && items.length }">
      <div class="table-scroll">
        <table class="adm-table lp-table">
          <thead><tr><th>Người đăng ký</th><th>Liên hệ</th><th>Quan tâm</th><th>Trạng thái</th><th>Gửi lúc</th></tr></thead>
          <tbody>
            <tr v-for="lead in items" :key="lead.id" class="clickable" tabindex="0" @click="openId = lead.id" @keydown.enter="openId = lead.id">
              <td data-label="Người đăng ký">
                <span class="cell-title">{{ lead.anonymized ? 'Đã ẩn danh' : lead.fullName }}</span>
                <span class="cell-sub">{{ lead.company || (lead.kind === 'course' ? 'Khoá học' : 'Tư vấn') }}</span>
              </td>
              <td data-label="Liên hệ" class="mono lp-contact">{{ contact(lead) }}</td>
              <td data-label="Quan tâm">
                <span class="cell-title lp-topic">{{ lead.postTitle ?? 'Liên hệ chung' }}</span>
                <span class="cell-sub">{{ lead.kind === 'course' ? 'Đăng ký khoá học' : 'Yêu cầu tư vấn' }}</span>
              </td>
              <td data-label="Trạng thái"><ContentStatusPill :meta="LEAD_STATUS[lead.status]" /></td>
              <td data-label="Gửi lúc" :title="dateTime(lead.createdAt)">{{ relative(lead.createdAt) }}</td>
            </tr>
            <tr v-if="!items.length && !loading"><td colspan="5" class="empty-cell">Không có đăng ký nào ở mục này.</td></tr>
            <tr v-if="!items.length && loading"><td colspan="5" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <button v-if="cursor" type="button" class="btn-outline lp-more" :disabled="loading" @click="load(true)">{{ loading ? 'Đang tải…' : 'Tải thêm' }}</button>

    <LeadDrawer v-if="openId" :lead="items.find((l) => l.id === openId)!" @updated="onUpdated" @close="openId = null" />
  </section>
</template>

<style scoped>
.leads-panel { display: grid; gap: 14px; }
.lp-filters { margin-bottom: 2px; }
.lp-contact { font-size: 13px; }
.lp-topic { max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-more { justify-self: center; }
@media (max-width: 760px) {
  .lp-table thead { display: none; }
  .lp-table tr { display: grid; gap: 4px; padding: 12px 16px; border-bottom: 1px solid var(--adm-line); }
  .lp-table td { padding: 0; border: 0; }
  .lp-table td.empty-cell { padding: 20px 0; }
}
</style>
