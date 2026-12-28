<script setup lang="ts">
// Thư viện ảnh (CT-C2, giao diện CT-UI). Chế độ "pick": bấm ảnh để chọn (khối ảnh, ảnh bìa).
// Hỗ trợ kéo-thả, chọn tệp hoặc Ctrl+V dán trực tiếp từ Clipboard; tự động chuyển sang WebP & nén <= 2 MB.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ApiError, contentAdmin, type MediaItem } from '../api'
import { askConfirm } from './confirm'
import {
  ACCEPTED_UPLOAD_MIMES,
  extractClipboardImages,
  formatBytes,
  MAX_INPUT_IMAGE_BYTES,
  MAX_STORED_IMAGE_BYTES,
  prepareImageForUpload,
} from './imageProcessor'
import { dateTime, kb } from './meta'

const props = defineProps<{ pick?: boolean }>()
const emit = defineEmits<{ picked: [item: MediaItem]; loaded: [items: MediaItem[]] }>()

const items = ref<MediaItem[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const uploading = ref(false)
const message = ref('')
const failed = ref(false)
const alt = ref('')
const dragOver = ref(false)
const copiedId = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

function say(text: string, isError = false) {
  message.value = text
  failed.value = isError
}

async function load(more = false) {
  loading.value = true
  try {
    const page = await contentAdmin.listMedia(more ? cursor.value ?? undefined : undefined)
    items.value = more ? [...items.value, ...page.items] : page.items
    cursor.value = page.nextCursor
    emit('loaded', items.value)
  } catch (e) {
    say(e instanceof ApiError ? e.message : 'Không tải được thư viện ảnh.', true)
  } finally {
    loading.value = false
  }
}

async function upload(rawFile: File) {
  if (!rawFile.type.startsWith('image/') || rawFile.type === 'image/svg+xml') {
    return say('Chỉ nhận ảnh JPEG, PNG hoặc WebP (không nhận SVG).', true)
  }
  if (rawFile.size > MAX_INPUT_IMAGE_BYTES) {
    return say(`Ảnh gốc tối đa ${formatBytes(MAX_INPUT_IMAGE_BYTES)} (hệ thống sẽ tự nén xuống ≤ 2 MB).`, true)
  }

  uploading.value = true
  say('Đang tối ưu & tải ảnh…')
  try {
    const prepared = await prepareImageForUpload(rawFile, MAX_STORED_IMAGE_BYTES)
    const item = await contentAdmin.uploadMedia(prepared.file, alt.value.trim() || undefined)
    const compressionNote = prepared.converted
      ? ` · tự chuyển WebP & giảm từ ${formatBytes(prepared.originalBytes)} còn ${formatBytes(item.bytes)}`
      : item.metadataBytesRemoved
        ? ` · đã xoá ${item.metadataBytesRemoved} byte EXIF/vị trí`
        : ''
    say(
      item.duplicate
        ? 'Ảnh này đã có trong thư viện — dùng lại ảnh cũ.'
        : `Đã tải ảnh ${item.width}×${item.height} (${formatBytes(item.bytes)})${compressionNote}.`,
    )
    items.value = [item, ...items.value.filter((m) => m.id !== item.id)]
    alt.value = ''
    emit('loaded', items.value)
    if (props.pick) emit('picked', item)
  } catch (e) {
    say(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Tải ảnh thất bại.', true)
  } finally {
    uploading.value = false
  }
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void upload(file)
}

function onDrop(event: DragEvent) {
  dragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file && !uploading.value) void upload(file)
}

function onWindowPaste(event: ClipboardEvent) {
  if (event.defaultPrevented || uploading.value) return
  const pasted = extractClipboardImages(event)
  if (!pasted.length) return
  event.preventDefault()
  void upload(pasted[0]!)
}

async function copyUrl(item: MediaItem) {
  try {
    await navigator.clipboard.writeText(new URL(item.url, window.location.origin).href)
    copiedId.value = item.id
    setTimeout(() => { if (copiedId.value === item.id) copiedId.value = null }, 1500)
  } catch {
    say('Trình duyệt chặn sao chép.', true)
  }
}

async function remove(item: MediaItem) {
  const ok = await askConfirm({
    title: 'Xoá ảnh khỏi thư viện?',
    message: 'Ảnh đang được bài viết dùng sẽ không xoá được — gỡ khỏi bài trước.',
    confirmLabel: 'Xoá ảnh',
    danger: true,
  })
  if (!ok) return
  try {
    await contentAdmin.deleteMedia(item.id)
    items.value = items.value.filter((m) => m.id !== item.id)
    emit('loaded', items.value)
    say('Đã xoá ảnh.')
  } catch (e) {
    say(e instanceof ApiError && e.status === 409 ? 'Ảnh đang được bài viết dùng — gỡ khỏi bài trước khi xoá.' : 'Xoá ảnh thất bại.', true)
  }
}

onMounted(() => {
  window.addEventListener('paste', onWindowPaste)
  void load()
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onWindowPaste)
})
</script>

<template>
  <section class="media-library">
    <div class="ml-drop" :class="{ over: dragOver, busy: uploading }"
      @dragover.prevent="dragOver = true" @dragleave="dragOver = false" @drop.prevent="onDrop">
      <div class="ml-drop-copy">
        <strong>{{ uploading ? 'Đang nén & tải ảnh…' : 'Kéo-thả, chọn tệp hoặc nhấn Ctrl+V để dán ảnh' }}</strong>
        <small>Nhận ảnh tới 25 MB · hệ thống tự động xoay chiều EXIF, chuyển sang WebP và nén xuống <b>≤ 2 MB</b>, xoá sạch thông tin vị trí GPS.</small>
      </div>
      <input v-model="alt" class="ce-input" maxlength="200" placeholder="Mô tả ảnh mặc định (tuỳ chọn)" aria-label="Mô tả ảnh mặc định" />
      <button type="button" class="btn-primary" :disabled="uploading" @click="fileInput?.click()">Chọn tệp…</button>
      <input ref="fileInput" type="file" :accept="ACCEPTED_UPLOAD_MIMES.join(',')" hidden @change="onFileChange" />
    </div>
    <p v-if="message" :class="failed ? 'adm-alert' : 'adm-ok'" role="status">{{ message }}</p>

    <div class="ml-grid" :class="{ refetch: loading && items.length }">
      <figure v-for="(item, i) in items" :key="item.id" class="ml-item rise" :style="{ '--d': `${Math.min(i, 12) * 25}ms` }">
        <button v-if="pick" type="button" class="ml-thumb" :aria-label="`Chọn ảnh ${item.altDefault ?? `${item.width}×${item.height}`}`" @click="emit('picked', item)">
          <img :src="item.url" :alt="item.altDefault ?? ''" loading="lazy" />
        </button>
        <div v-else class="ml-thumb"><img :src="item.url" :alt="item.altDefault ?? ''" loading="lazy" /></div>
        <figcaption>
          <span class="ml-alt" :title="item.altDefault ?? ''">{{ item.altDefault || 'Chưa có mô tả' }}</span>
          <span class="ce-muted mono">{{ item.width }}×{{ item.height }} · {{ kb(item.bytes) }}</span>
          <span class="ce-muted">{{ dateTime(item.createdAt) }}</span>
          <span v-if="!pick" class="ml-actions">
            <button type="button" class="ce-link" @click="copyUrl(item)">{{ copiedId === item.id ? 'Đã chép ✓' : 'Chép URL' }}</button>
            <button type="button" class="ce-link danger" @click="remove(item)">Xoá</button>
          </span>
        </figcaption>
      </figure>
    </div>
    <p v-if="!items.length && !loading" class="ce-muted ml-empty">Chưa có ảnh nào — kéo ảnh hoặc nhấn Ctrl+V để dán ảnh đầu tiên.</p>
    <button v-if="cursor" type="button" class="btn-outline ml-more" :disabled="loading" @click="load(true)">{{ loading ? 'Đang tải…' : 'Tải thêm' }}</button>
  </section>
</template>

<style scoped>
.media-library { display: grid; gap: 16px; }
.ml-drop { display: grid; grid-template-columns: minmax(0, 1fr) minmax(200px, 280px) auto; gap: 12px; align-items: center; padding: 18px 20px; border: 2px dashed var(--adm-axis); border-radius: 22px; background: #fff; transition: border-color .15s, background .15s; }
.ml-drop.over { border-color: var(--adm-accent); background: var(--adm-accent-wash); }
.ml-drop.busy { opacity: .7; }
.ml-drop-copy { display: grid; gap: 4px; }
.ml-drop-copy strong { font: 700 15px var(--font-heading); color: var(--adm-ink); }
.ml-drop-copy small { font-size: 12px; color: var(--adm-ink-3); line-height: 1.45; }
.ml-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; transition: opacity .2s; }
.ml-grid.refetch { opacity: .6; }
.ml-item { margin: 0; display: grid; border: 1px solid var(--adm-line); border-radius: 18px; overflow: hidden; background: #fff; transition: box-shadow .2s, transform .2s; }
.ml-item:hover { box-shadow: 0 10px 24px rgba(11, 26, 56, .08); }
.ml-thumb { display: block; width: 100%; padding: 0; border: 0; background: #f3f1ec; cursor: default; }
button.ml-thumb { cursor: pointer; }
button.ml-thumb:hover img, button.ml-thumb:focus-visible img { transform: scale(1.03); }
button.ml-thumb:focus-visible { outline: 3px solid var(--adm-accent); outline-offset: -3px; }
.ml-thumb img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; transition: transform .25s; }
.ml-item figcaption { display: grid; gap: 3px; padding: 10px 12px 12px; font-size: 12px; }
.ml-alt { font-weight: 600; font-size: 13px; color: var(--adm-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ml-actions { display: flex; gap: 14px; margin-top: 4px; }
.ml-empty { margin: 0; text-align: center; padding: 24px; }
.ml-more { justify-self: center; }
@media (max-width: 760px) { .ml-drop { grid-template-columns: 1fr; } }
</style>
