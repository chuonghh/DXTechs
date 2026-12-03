<script setup lang="ts">
// Khoá / mở khoá tài khoản (server PR-23). Lý do bắt buộc 3–500 ký tự, ghi vào nhật ký admin.
// Khoá ⇒ server thu hồi mọi phiên của người đó ngay (đăng xuất mọi thiết bị) và chặn đăng nhập.
// Server kiểm tra lại mọi ràng buộc: không tự khoá mình, không khoá admin cuối cùng, tài khoản đã xoá dữ liệu…
import { computed, ref } from 'vue'
import { adminApi, ApiError, type AdminCustomer, type UserDirectoryEntry } from '../api'
import { useModal } from './useModal'

const props = defineProps<{ customer: AdminCustomer; mode: 'lock' | 'unlock' }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'done', entry: UserDirectoryEntry): void; (e: 'stale'): void }>()

const reason = ref('')
const busy = ref(false)
const error = ref('')
const panel = ref<HTMLElement | null>(null)

const len = computed(() => reason.value.trim().length)
const valid = computed(() => len.value >= 3 && len.value <= 500)
const isLock = computed(() => props.mode === 'lock')

const { requestClose } = useModal(panel, {
  close: () => emit('close'),
  busy: () => busy.value,
  dirty: () => len.value > 0,
  discardMessage: 'Bỏ lý do đang nhập?',
})

/** Thông báo dễ hiểu theo mã lỗi của server (extensions.code). */
const MESSAGES: Record<string, string> = {
  'identity.cannot_lock_self': 'Bạn không thể tự khoá tài khoản của chính mình.',
  'identity.already_locked': 'Tài khoản này đã bị khoá trước đó.',
  'identity.not_locked': 'Tài khoản này hiện không bị khoá.',
  'identity.last_admin': 'Đây là admin đang hoạt động cuối cùng — không thể khoá.',
  'identity.user_changed': 'Tài khoản vừa được người khác thay đổi. Danh sách đã được tải lại, vui lòng kiểm tra rồi thử lại.',
  'identity.user_not_found': 'Không tìm thấy tài khoản (có thể đã bị xoá).',
  'identity.user_disabled': 'Tài khoản đã bị xoá dữ liệu, không khoá/mở khoá được.',
  'identity.actor_inactive': 'Tài khoản admin của bạn không còn hoạt động.',
}

async function submit() {
  if (!valid.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const r = reason.value.trim()
    const entry = isLock.value ? await adminApi.lockUser(props.customer.id, r) : await adminApi.unlockUser(props.customer.id, r)
    busy.value = false
    emit('done', entry)
  } catch (e) {
    busy.value = false
    if (!(e instanceof ApiError)) {
      error.value = 'Không kết nối được máy chủ. Vui lòng thử lại.'
      return
    }
    error.value = (e.code && MESSAGES[e.code]) || e.message
    // Trạng thái trên server khác với dòng đang hiển thị ⇒ nhờ panel tải lại danh sách.
    if (e.status === 409 || e.status === 404 || e.status === 422) emit('stale')
  }
}
</script>

<template>
  <div class="dlg-backdrop" @click.self="requestClose">
    <div ref="panel" class="dlg" role="dialog" aria-modal="true" aria-labelledby="lock-title" tabindex="-1">
      <h2 id="lock-title">{{ isLock ? 'Khoá tài khoản' : 'Mở khoá tài khoản' }}</h2>
      <p class="who">
        <strong>{{ customer.fullName }}</strong><br />
        <span class="muted">{{ customer.email }}</span>
      </p>
      <p v-if="isLock" class="warn-box">
        Người này sẽ bị <strong>đăng xuất khỏi mọi thiết bị ngay</strong> và không đăng nhập được cho tới khi mở khoá.
        Đơn hàng và key đã giao vẫn được giữ nguyên.
      </p>
      <p v-else class="muted small">Người này đăng nhập lại được bình thường sau khi mở khoá.</p>

      <form @submit.prevent="submit">
        <label for="lock-reason">Lý do (bắt buộc, 3–500 ký tự — lưu vào nhật ký quản trị)</label>
        <textarea
          id="lock-reason"
          v-model="reason"
          rows="3"
          maxlength="500"
          :placeholder="isLock ? 'VD: Nghi gian lận thanh toán, chờ xác minh' : 'VD: Đã xác minh với khách qua điện thoại'"
          :aria-invalid="len > 0 && !valid"
          aria-describedby="lock-count"
        ></textarea>
        <span id="lock-count" class="muted small count">{{ len }}/500</span>
        <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
        <div class="actions">
          <button type="submit" class="btn-primary" :class="{ danger: isLock }" :disabled="!valid || busy">
            {{ busy ? 'Đang lưu…' : isLock ? 'Khoá tài khoản' : 'Mở khoá' }}
          </button>
          <button type="button" class="btn-ghost" :disabled="busy" @click="requestClose">Thôi</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.dlg-backdrop { position: fixed; inset: 0; z-index: 1300; background: rgba(11, 26, 56, .42); display: grid; place-items: center; padding: 16px; animation: fade .2s ease both; }
.dlg { width: min(480px, 100%); max-height: calc(100vh - 32px); overflow-y: auto; background: #fff; border-radius: 22px; padding: 24px; display: grid; gap: 14px; box-shadow: 0 24px 60px rgba(11, 26, 56, .25); outline: none; }
.dlg h2 { margin: 0; font: 800 22px var(--font-heading); color: var(--adm-ink); }
.who { margin: 0; font-size: 14px; color: var(--adm-ink); }
.warn-box { margin: 0; padding: 10px 12px; border-radius: 12px; font-size: 13px; background: color-mix(in srgb, var(--adm-critical) 8%, #fff); color: var(--adm-ink); }
form { display: grid; gap: 8px; }
label { font-size: 13px; font-weight: 600; color: var(--adm-ink-2); }
textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--adm-line); border-radius: 12px; padding: 10px; font: 14px var(--font-body); resize: vertical; }
textarea:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 1px; }
.count { justify-self: end; }
.actions { display: flex; gap: 8px; margin-top: 4px; }
.muted { color: var(--adm-ink-3); }
.small { font-size: 12px; }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .dlg-backdrop { animation: none; } }
</style>
