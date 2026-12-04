<script setup lang="ts">
// Chi tiết một đăng ký (CT-UI) — ngăn kéo theo chuẩn OrderDrawer: liên hệ, lời nhắn, ghi chú xử lý, chuyển trạng thái.
import { computed, ref } from 'vue'
import { ApiError, contentAdmin, type AdminLead, type LeadStatus } from '../api'
import { useModal } from '../admin/useModal'
import ContentStatusPill from './ContentStatusPill.vue'
import { dateTime, LEAD_STATUS } from './meta'

const props = defineProps<{ lead: AdminLead }>()
const emit = defineEmits<{ updated: [lead: AdminLead]; close: [] }>()

const panel = ref<HTMLElement | null>(null)
const note = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')

const { requestClose } = useModal(panel, {
  close: () => emit('close'),
  busy: () => busy.value,
  dirty: () => note.value.trim().length > 0,
  discardMessage: 'Bỏ ghi chú đang nhập và đóng?',
  onBlocked: () => (notice.value = 'Đang lưu, vui lòng đợi.'),
})

const NEXT: { status: LeadStatus; label: string }[] = [
  { status: 'contacted', label: 'Đánh dấu đã liên hệ' },
  { status: 'closed', label: 'Đánh dấu đã xong' },
  { status: 'new', label: 'Đưa về mới' },
]
const actions = computed(() => NEXT.filter((n) => n.status !== props.lead.status))

async function update(status: LeadStatus) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const saved = await contentAdmin.updateLead(props.lead.id, status, note.value.trim() || undefined)
    note.value = ''
    notice.value = `Đã chuyển sang "${LEAD_STATUS[saved.status].label}".`
    emit('updated', saved)
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Cập nhật thất bại.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="ce-drawer-backdrop" @click.self="requestClose">
    <aside ref="panel" class="ce-drawer" role="dialog" aria-modal="true" :aria-label="`Đăng ký của ${lead.fullName}`" tabindex="-1">
      <header class="ce-drawer-head">
        <div>
          <span class="eyebrow-pill">{{ lead.kind === 'course' ? 'Đăng ký khoá học' : 'Yêu cầu tư vấn' }}</span>
          <h2>{{ lead.anonymized ? 'Đã ẩn danh' : lead.fullName }}</h2>
        </div>
        <button type="button" class="ce-icon-btn" aria-label="Đóng" @click="requestClose">✕</button>
      </header>

      <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
      <p v-if="notice" class="adm-ok" role="status">{{ notice }}</p>

      <section class="ld-card">
        <ContentStatusPill :meta="LEAD_STATUS[lead.status]" />
        <dl class="ld-meta">
          <template v-if="!lead.anonymized">
            <div v-if="lead.phone"><dt>Điện thoại</dt><dd><a class="ce-link" :href="`tel:${lead.phone}`">{{ lead.phone }}</a></dd></div>
            <div v-if="lead.email"><dt>Email</dt><dd><a class="ce-link" :href="`mailto:${lead.email}`">{{ lead.email }}</a></dd></div>
            <div v-if="lead.company"><dt>Công ty</dt><dd>{{ lead.company }}</dd></div>
          </template>
          <div><dt>Quan tâm</dt><dd>{{ lead.postTitle ?? 'Liên hệ chung' }}</dd></div>
          <div><dt>Gửi lúc</dt><dd>{{ dateTime(lead.createdAt) }}</dd></div>
        </dl>
        <p v-if="lead.anonymized" class="ce-muted">Thông tin cá nhân đã được xoá tự động sau 24 tháng.</p>
        <blockquote v-else-if="lead.message" class="ld-message">{{ lead.message }}</blockquote>
      </section>

      <section class="ld-card">
        <h3>Xử lý</h3>
        <p v-if="lead.note" class="ld-note"><strong>Ghi chú trước:</strong> {{ lead.note }}</p>
        <label class="ce-field">Ghi chú (tuỳ chọn — lưu cùng lần chuyển trạng thái)
          <textarea v-model="note" class="ce-input" rows="3" maxlength="2000" placeholder="Đã gọi, hẹn gửi báo giá thứ Hai…" />
        </label>
        <div class="ce-toolbar-row">
          <button v-for="(a, i) in actions" :key="a.status" type="button" :class="i === 0 ? 'btn-primary' : 'btn-outline'" :disabled="busy" @click="update(a.status)">{{ a.label }}</button>
        </div>
      </section>

      <p class="ce-muted ld-consent">Đồng ý xử lý dữ liệu: phiên bản {{ lead.consentVersion }} · {{ dateTime(lead.consentAt) }}</p>
    </aside>
  </div>
</template>

<style scoped>
.ld-card { display: grid; gap: 12px; padding: 18px; border: 1px solid var(--adm-line); border-radius: 20px; background: #fff; }
.ld-card > .status-pill { justify-self: start; }
.ld-card h3 { margin: 0; font: 700 17px var(--font-heading); color: var(--adm-ink); }
.ld-meta { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; }
.ld-meta dt { font-size: 12px; color: var(--adm-ink-3); }
.ld-meta dd { margin: 2px 0 0; font-weight: 600; color: var(--adm-ink); word-break: break-word; }
.ld-message { margin: 0; padding: 12px 14px; border-left: 4px solid var(--adm-axis); border-radius: 0 12px 12px 0; background: #fdfcf9; white-space: pre-wrap; color: var(--adm-ink-2); }
.ld-note { margin: 0; font-size: 14px; color: var(--adm-ink-2); }
.ld-consent { margin: 0; font-size: 12px; }
@media (max-width: 520px) { .ld-meta { grid-template-columns: 1fr; } }
</style>
