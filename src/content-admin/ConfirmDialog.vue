<script setup lang="ts">
// Hộp xác nhận theo chuẩn useModal của trang quản trị: bẫy focus, Esc = huỷ, trả focus về nút đã bấm.
import { ref } from 'vue'
import { useModal } from '../admin/useModal'
import { answerConfirm, type ConfirmRequest } from './confirm'

defineProps<{ request: ConfirmRequest }>()
const panel = ref<HTMLElement | null>(null)
const { requestClose } = useModal(panel, { close: () => answerConfirm(false) })
</script>

<template>
  <div class="ce-scrim" @click.self="requestClose">
    <div ref="panel" class="ce-dialog" role="alertdialog" aria-modal="true" :aria-label="request.title" tabindex="-1">
      <h3>{{ request.title }}</h3>
      <p>{{ request.message }}</p>
      <div class="ce-dialog-actions">
        <button type="button" class="btn-ghost" @click="requestClose">Huỷ</button>
        <button type="button" class="btn-primary" :class="{ danger: request.danger }" @click="answerConfirm(true)">{{ request.confirmLabel ?? 'Đồng ý' }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ce-scrim { position: fixed; inset: 0; z-index: 1300; display: grid; place-items: center; padding: 16px; background: rgba(11, 26, 56, .38); animation: ce-fade .15s ease both; }
.ce-dialog { width: min(440px, 100%); padding: 24px; border-radius: 22px; background: #fff; box-shadow: 0 30px 60px rgba(11, 26, 56, .25); outline: none; animation: adm-rise .25s cubic-bezier(.2, .8, .2, 1) both; }
.ce-dialog h3 { margin: 0 0 8px; font: 800 20px var(--font-heading); color: var(--adm-ink); }
.ce-dialog p { margin: 0 0 20px; color: var(--adm-ink-2); line-height: 1.5; }
.ce-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
@keyframes ce-fade { from { opacity: 0; } }
</style>
