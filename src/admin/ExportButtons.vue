<script setup lang="ts">
// Nút tải file (server PR-25/25b). Tải bằng fetch + Bearer rồi lưu blob — web và API khác origin nên link thường không
// mang được token. Bộ lọc do panel cha truyền vào qua `run`, nên file luôn khớp đúng danh sách đang xem.
// Hạn mức: mỗi admin N lần/giờ cho cả hai loại file ⇒ 429 kèm Retry-After ⇒ báo "thử lại sau X phút".
import { ref } from 'vue'
import { ApiError, retryAfterText, saveFile, type DownloadedFile, type ExportFormat } from '../api'

const props = defineProps<{
  run: (format: ExportFormat) => Promise<DownloadedFile>
  /** Tên hiển thị trong thông báo, vd. "đơn hàng". */
  what: string
  disabled?: boolean
}>()

const busy = ref<ExportFormat | null>(null)
const message = ref('')
const tone = ref<'ok' | 'error'>('ok')

async function download(format: ExportFormat) {
  if (busy.value) return
  busy.value = format
  message.value = ''
  try {
    const file = await props.run(format)
    saveFile(file)
    tone.value = 'ok'
    message.value = `Đã tải ${file.fileName}.`
  } catch (e) {
    tone.value = 'error'
    message.value = describe(e)
  } finally {
    busy.value = null
  }
}

function describe(e: unknown): string {
  if (!(e instanceof ApiError)) return `Không tải được file ${props.what}.`
  if (e.status === 429) return `Đã hết lượt tải file trong giờ này. Vui lòng thử lại ${retryAfterText(e.retryAfterSeconds)}.`
  if (e.status === 400) {
    const fields = Object.values(e.problem?.errors ?? {}).flat()
    return fields.length ? fields.join(' ') : e.message
  }
  return e.message
}
</script>

<template>
  <div class="export">
    <div class="export-btns" role="group" :aria-label="`Tải danh sách ${what}`">
      <button type="button" class="chip-btn" :disabled="disabled || !!busy" @click="download('xlsx')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16" /></svg>
        {{ busy === 'xlsx' ? 'Đang tạo file…' : 'Tải Excel' }}
      </button>
      <button type="button" class="chip-btn" :disabled="disabled || !!busy" @click="download('csv')">
        {{ busy === 'csv' ? 'Đang tạo file…' : 'Tải CSV' }}
      </button>
    </div>
    <p v-if="message" class="export-msg" :class="tone" :role="tone === 'error' ? 'alert' : 'status'">{{ message }}</p>
  </div>
</template>

<style scoped>
.export { display: grid; gap: 6px; justify-items: end; }
.export-btns { display: flex; gap: 6px; }
.export-msg { margin: 0; font-size: 12px; max-width: 360px; text-align: right; }
.export-msg.ok { color: var(--adm-good); }
.export-msg.error { color: var(--adm-critical); }
</style>
