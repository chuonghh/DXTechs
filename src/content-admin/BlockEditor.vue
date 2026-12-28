<script setup lang="ts">
// Soạn thân bài theo khối (CT-C2, giao diện CT-UI). Mỗi khối một thẻ: kéo ⋮⋮ để đổi chỗ (hoặc ↑ ↓ bằng bàn phím), xoá,
// chèn khối mới ở giữa qua bảng chọn có biểu tượng. Giữ cú pháp gọn **đậm** *nghiêng* [chữ](link) — không WYSIWYG/HTML (ADR-015).
// Hỗ trợ Ctrl+V dán trực tiếp ảnh copy từ Clipboard (ảnh chụp màn hình, trình duyệt, Word…) ở cả 2 chế độ Soạn theo khối & Viết nhanh,
// tự động nén <= 2 MB và chèn khối ảnh ngay tại vị trí con trỏ.
import { nextTick, ref, toRaw, watch } from 'vue'
import { ApiError, contentAdmin, type MediaItem } from '../api'
import { BLOCK_TYPES, blocksToQuickText, emptyBlock, isOpaque, quickTextToBlocks, type BlockType, type EditBlock } from './blocks'
import { extractClipboardImages, formatBytes, MAX_STORED_IMAGE_BYTES, prepareImageForUpload } from './imageProcessor'

const blocks = defineModel<EditBlock[]>({ required: true })
defineProps<{ media: Record<string, MediaItem> }>()
const emit = defineEmits<{ pickImage: [blockId: string]; mediaUploaded: [item: MediaItem] }>()

/** Vị trí đang mở bảng chọn khối: chèn SAU khối có chỉ số này (-1 = đầu bài). */
const paletteAt = ref<number | null>(null)
/** Chỉ cho kéo khi nhấn vào tay cầm — kéo cả thẻ sẽ cản việc bôi đen chữ trong ô nhập. */
const armed = ref<string | null>(null)
const dragFrom = ref<number | null>(null)
const dropAt = ref<number | null>(null)

const pastingImage = ref(false)
const pasteStatus = ref('')
const pasteError = ref(false)

function setPasteFeedback(msg: string, isErr = false) {
  pasteStatus.value = msg
  pasteError.value = isErr
  if (!isErr && msg) {
    setTimeout(() => {
      if (pasteStatus.value === msg) pasteStatus.value = ''
    }, 5000)
  }
}

async function uploadAndPrepareClipboardFiles(files: File[]): Promise<MediaItem[]> {
  pastingImage.value = true
  setPasteFeedback(`Đang tối ưu & tải ${files.length} ảnh dán từ Clipboard…`)
  const uploaded: MediaItem[] = []
  try {
    for (const raw of files) {
      const prepared = await prepareImageForUpload(raw, MAX_STORED_IMAGE_BYTES)
      const item = await contentAdmin.uploadMedia(prepared.file)
      emit('mediaUploaded', item)
      uploaded.push(item)
      const note = prepared.converted
        ? ` (đã nén ${formatBytes(prepared.originalBytes)} → ${formatBytes(item.bytes)})`
        : ` (${formatBytes(item.bytes)})`
      setPasteFeedback(`Đã dán ảnh ${item.width}×${item.height}${note}. Nhập mô tả ảnh (alt) bên dưới nếu cần.`)
    }
    return uploaded
  } catch (e) {
    setPasteFeedback(
      e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Không tải được ảnh dán từ Clipboard.',
      true,
    )
    return uploaded
  } finally {
    pastingImage.value = false
  }
}

function insert(type: BlockType, after: number) {
  const next = [...blocks.value]
  const block = emptyBlock(type)
  next.splice(after + 1, 0, block)
  blocks.value = next
  paletteAt.value = null
  queueMicrotask(() => document.querySelector<HTMLElement>(`[data-block="${block.id}"] :is(input, textarea, select, button.btn-outline)`)?.focus())
}

function move(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= blocks.value.length) return
  const next = [...blocks.value]
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  blocks.value = next
}

function remove(index: number) {
  blocks.value = blocks.value.filter((_, i) => i !== index)
}

function onDragStart(i: number, e: DragEvent) {
  dragFrom.value = i
  e.dataTransfer?.setData('text/plain', String(i))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDragOver(i: number, e: DragEvent) {
  if (dragFrom.value === null) return
  e.preventDefault()
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  dropAt.value = e.clientY < rect.top + rect.height / 2 ? i : i + 1
}

function onDrop() {
  const from = dragFrom.value
  let to = dropAt.value
  if (from !== null && to !== null && to !== from && to !== from + 1) {
    const next = [...blocks.value]
    const [moved] = next.splice(from, 1)
    if (from < to) to -= 1
    next.splice(to, 0, moved!)
    blocks.value = next
  }
  endDrag()
}

function endDrag() {
  dragFrom.value = null
  dropAt.value = null
  armed.value = null
}

const meta = (type: BlockType) => BLOCK_TYPES.find((t) => t.type === type)!

// ---------- Soạn nhanh trong khối đoạn văn ----------
function focusBlock(id: string, caret: number | 'end') {
  void nextTick(() => {
    const el = document.querySelector<HTMLTextAreaElement>(`[data-block="${id}"] textarea`)
    if (!el) return
    el.focus()
    const pos = caret === 'end' ? el.value.length : caret
    el.setSelectionRange(pos, pos)
  })
}

function splice(at: number, remove: number, ...add: EditBlock[]) {
  const next = [...blocks.value]
  next.splice(at, remove, ...add)
  blocks.value = next
}

/** Gõ tiếng Việt kiểu Telex/VNI: Enter đang chốt chữ gõ dở, không phải lệnh tách đoạn. */
const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229

function onParaKeydown(e: KeyboardEvent, i: number) {
  if (composing(e)) return
  const ta = e.target as HTMLTextAreaElement
  const b = blocks.value[i]!
  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    const before = ta.value.slice(0, ta.selectionStart).replace(/\s+$/, '')
    const after = ta.value.slice(ta.selectionEnd).replace(/^\s+/, '')
    const fresh = emptyBlock('paragraph')
    fresh.text = after
    b.text = before
    splice(i + 1, 0, fresh)
    focusBlock(fresh.id, 0)
  } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0 && i > 0) {
    const prev = blocks.value[i - 1]!
    if (prev.type === 'paragraph') {
      e.preventDefault()
      const caret = prev.text.length
      prev.text += b.text
      splice(i, 1)
      focusBlock(prev.id, caret)
    } else if (!b.text) { // đoạn rỗng đứng sau khối khác: xoá luôn cho gọn
      e.preventDefault()
      splice(i, 1)
    }
  } else {
    formatShortcut(e)
  }
}

/** Dán ảnh trực tiếp (Ctrl+V) hoặc dán nhiều dòng văn bản trong khối đoạn văn. */
async function onParaPaste(e: ClipboardEvent, i: number) {
  const clipboardImages = extractClipboardImages(e)
  if (clipboardImages.length > 0) {
    e.preventDefault()
    if (pastingImage.value) return
    const items = await uploadAndPrepareClipboardFiles(clipboardImages)
    if (!items.length) return
    const imgBlocks = items.map((item) => {
      const img = emptyBlock('image')
      img.mediaId = item.id
      img.alt = item.altDefault || 'Ảnh minh hoạ bài viết'
      return img
    })
    const cur = blocks.value[i]
    if (cur && cur.type === 'paragraph' && !cur.text.trim()) {
      splice(i, 1, ...imgBlocks)
    } else {
      splice(i + 1, 0, ...imgBlocks)
    }
    return
  }

  const lines = (e.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return // một dòng: dán bình thường
  e.preventDefault()
  const ta = e.target as HTMLTextAreaElement
  const before = ta.value.slice(0, ta.selectionStart)
  const after = ta.value.slice(ta.selectionEnd)
  const b = blocks.value[i]!
  const created = lines.slice(1).map((line) => { const p = emptyBlock('paragraph'); p.text = line; return p })
  const last = created[created.length - 1]!
  const caret = last.text.length
  last.text += after
  b.text = before + lines[0]
  splice(i + 1, 0, ...created)
  focusBlock(last.id, caret)
}

/** Bắt Ctrl+V dán ảnh trên bất kỳ khối nào khác (khối ảnh, tiêu đề, vùng trống của trình soạn khối). */
async function onContainerPaste(e: ClipboardEvent) {
  if (e.defaultPrevented || mode.value !== 'blocks') return
  const clipboardImages = extractClipboardImages(e)
  if (!clipboardImages.length) return
  e.preventDefault()
  if (pastingImage.value) return

  const targetEl = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-block]')
  const targetId = targetEl?.dataset.block
  const targetIdx = targetId ? blocks.value.findIndex((b) => b.id === targetId) : -1

  const items = await uploadAndPrepareClipboardFiles(clipboardImages)
  if (!items.length) return

  if (targetIdx >= 0 && blocks.value[targetIdx]?.type === 'image' && items.length === 1) {
    const b = blocks.value[targetIdx]!
    b.mediaId = items[0]!.id
    if (!b.alt) b.alt = items[0]!.altDefault || 'Ảnh minh hoạ bài viết'
    return
  }

  const imgBlocks = items.map((item) => {
    const img = emptyBlock('image')
    img.mediaId = item.id
    img.alt = item.altDefault || 'Ảnh minh hoạ bài viết'
    return img
  })
  const insertAt = targetIdx >= 0 ? targetIdx + 1 : blocks.value.length
  splice(insertAt, 0, ...imgBlocks)
}

async function onImageBlockDrop(e: DragEvent, index: number) {
  if (dragFrom.value !== null) return
  const file = e.dataTransfer?.files?.[0]
  if (!file || !file.type.startsWith('image/') || pastingImage.value) return
  e.preventDefault()
  e.stopPropagation()
  const items = await uploadAndPrepareClipboardFiles([file])
  if (!items.length) return
  const b = blocks.value[index]
  if (b && b.type === 'image') {
    b.mediaId = items[0]!.id
    if (!b.alt) b.alt = items[0]!.altDefault || 'Ảnh minh hoạ bài viết'
  }
}

/** Ctrl/⌘+B ⇒ **đậm**, Ctrl/⌘+I ⇒ *nghiêng* quanh phần đang chọn. execCommand('insertText') giữ được Ctrl+Z (setRangeText thì không). */
function formatShortcut(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
  const mark = e.key === 'b' ? '**' : e.key === 'i' ? '*' : null
  if (!mark) return
  e.preventDefault()
  const ta = e.target as HTMLTextAreaElement
  const { selectionStart: from, selectionEnd: to } = ta
  const wrapped = `${mark}${ta.value.slice(from, to)}${mark}`
  if (!document.execCommand('insertText', false, wrapped)) {
    ta.setRangeText(wrapped, from, to, 'end')
    ta.dispatchEvent(new Event('input', { bubbles: true }))
  }
  if (from === to) ta.setSelectionRange(from + mark.length, from + mark.length)
}

// ---------- Chế độ "Viết nhanh" ----------
type Mode = 'blocks' | 'quick'
const MODE_KEY = 'dx-ce-mode'
function savedMode(): Mode {
  try { return localStorage.getItem(MODE_KEY) === 'quick' ? 'quick' : 'blocks' } catch { return 'blocks' }
}
const mode = ref<Mode>(savedMode())
const quickText = ref('')
const quickBox = ref<HTMLTextAreaElement | null>(null)
/** Khối dạng thẻ (ảnh, ghi chú, nút, hỏi–đáp) theo id — giữ nguyên đối tượng để chọn ảnh vẫn sửa đúng khối. */
const opaque = new Map<string, EditBlock>()
/** Mảng khối do chính chế độ này tạo ra: khác với `blocks.value` ⇒ bài vừa được nạp/khôi phục từ bên ngoài ⇒ dựng lại ô chữ. */
let mine: EditBlock[] | null = null

function seedQuick() {
  opaque.clear()
  for (const b of blocks.value) if (isOpaque(b)) opaque.set(b.id, toRaw(b))
  quickText.value = blocksToQuickText(blocks.value)
  mine = null
}

function setMode(next: Mode) {
  if (next === mode.value) return
  mode.value = next
  try { localStorage.setItem(MODE_KEY, next) } catch { /* bỏ qua: chỉ là ghi nhớ lựa chọn */ }
  if (next === 'quick') seedQuick()
}

function syncFromQuick() {
  const next = quickTextToBlocks(quickText.value, opaque, blocks.value.map((b) => toRaw(b)))
  mine = next
  blocks.value = next
}

watch(blocks, (value) => {
  if (mode.value === 'quick' && toRaw(value) !== mine) seedQuick()
})
if (mode.value === 'quick') seedQuick()

/** Chèn một khối ảnh vào ô chữ tại vị trí con trỏ rồi mở bảng chọn ảnh. */
function quickInsertImage() {
  const ta = quickBox.value
  const block = emptyBlock('image')
  opaque.set(block.id, block)
  const token = `[[khối ${block.id}: Ảnh — chưa chọn]]`
  const at = ta ? ta.selectionStart : quickText.value.length
  const head = quickText.value.slice(0, at).replace(/\n*$/, '')
  const tail = quickText.value.slice(at).replace(/^\n*/, '')
  quickText.value = `${head}${head ? '\n\n' : ''}${token}${tail ? '\n\n' : ''}${tail}`
  syncFromQuick()
  emit('pickImage', block.id)
}

/** Dán ảnh trực tiếp bằng Ctrl+V ngay trong ô "Viết nhanh". */
async function onQuickPaste(e: ClipboardEvent) {
  const clipboardImages = extractClipboardImages(e)
  if (!clipboardImages.length) return
  e.preventDefault()
  if (pastingImage.value) return

  const ta = quickBox.value
  const at = ta ? ta.selectionStart : quickText.value.length
  const items = await uploadAndPrepareClipboardFiles(clipboardImages)
  if (!items.length) return

  const tokens = items.map((item) => {
    const block = emptyBlock('image')
    block.mediaId = item.id
    block.alt = item.altDefault || 'Ảnh minh hoạ bài viết'
    opaque.set(block.id, block)
    return `[[khối ${block.id}: Ảnh — ${block.alt}]]`
  })
  const head = quickText.value.slice(0, at).replace(/\n*$/, '')
  const tail = quickText.value.slice(at).replace(/^\n*/, '')
  quickText.value = `${head}${head ? '\n\n' : ''}${tokens.join('\n\n')}${tail ? '\n\n' : ''}${tail}`
  syncFromQuick()
}
</script>

<template>
  <div class="block-editor" @paste="onContainerPaste">
    <div class="be-modebar" role="group" aria-label="Cách soạn nội dung">
      <button type="button" class="chip" :class="{ on: mode === 'blocks' }" :aria-pressed="mode === 'blocks'" @click="setMode('blocks')">▦ Soạn theo khối</button>
      <button type="button" class="chip" :class="{ on: mode === 'quick' }" :aria-pressed="mode === 'quick'" @click="setMode('quick')">✍ Viết nhanh</button>
      <span class="be-modehint">{{ mode === 'quick' ? 'Gõ liền mạch · nhấn Ctrl+V để dán thẳng ảnh đã copy (tự nén ≤ 2 MB).' : 'Enter tách đoạn · nhấn Ctrl+V để dán thẳng ảnh từ Clipboard (tự nén ≤ 2 MB).' }}</span>
    </div>

    <p v-if="pasteStatus" :class="pasteError ? 'adm-alert' : 'adm-ok'" class="be-paste-msg" role="status">{{ pasteStatus }}</p>

    <template v-if="mode === 'quick'">
      <div class="be-quick-tools">
        <button type="button" class="btn-outline" :disabled="pastingImage" @click="quickInsertImage">▣ Chèn ảnh tại con trỏ</button>
        <details class="be-cheat">
          <summary>Cách gõ</summary>
          <ul>
            <li><code>Ctrl+V</code> — dán trực tiếp ảnh copy từ màn hình / trình duyệt / tài liệu (tự chuyển WebP ≤ 2 MB)</li>
            <li><code>Enter</code> — đoạn mới · dòng kết thúc bằng <code>\</code> — xuống dòng trong cùng đoạn</li>
            <li><code>## Tiêu đề lớn</code> · <code>### Tiêu đề nhỏ</code></li>
            <li><code>- mục</code> gạch đầu dòng · <code>1. mục</code> đánh số (các dòng liền nhau là một danh sách; dòng trống để ngắt)</li>
            <li><code>&gt; trích dẫn</code> (dòng cuối <code>&gt; — Nguồn</code> là nguồn)</li>
            <li><code>**đậm**</code> · <code>*nghiêng*</code> · <code>[chữ](/duong-dan)</code> — hoặc bôi đen rồi Ctrl+B / Ctrl+I</li>
            <li><code>[[khối …]]</code> là ảnh/ghi chú/nút/hỏi–đáp: đừng sửa chữ trong đó; cắt dán dòng này để đổi chỗ, xoá dòng để bỏ khối, sửa nội dung ở chế độ Soạn theo khối</li>
          </ul>
        </details>
      </div>
      <textarea ref="quickBox" v-model="quickText" class="ce-input be-quick" spellcheck="true" aria-label="Nội dung bài viết"
        placeholder="Bắt đầu viết… Enter là sang đoạn mới, hoặc nhấn Ctrl+V để dán ảnh."
        @input="syncFromQuick" @paste="onQuickPaste" @keydown="(e) => !composing(e) && formatShortcut(e)" />
    </template>

    <template v-else>
    <p class="be-hint">Định dạng: <code>**đậm**</code> · <code>*nghiêng**</code> · <code>[chữ](/duong-dan)</code> · <code>Ctrl+V</code> dán ảnh trực tiếp (tự động nén ≤ 2 MB). Không dùng HTML.</p>

    <template v-for="(b, i) in blocks" :key="b.id">
      <div v-if="dropAt === i && dragFrom !== null" class="be-drop-line" aria-hidden="true" />
      <article class="be-block" :class="{ dragging: dragFrom === i }" :data-block="b.id" :draggable="armed === b.id"
        @dragstart="onDragStart(i, $event)" @dragover="onDragOver(i, $event)" @drop.prevent="onDrop" @dragend="endDrag">
        <header class="be-block-head">
          <span class="be-handle" title="Kéo để đổi chỗ" aria-hidden="true" @pointerdown="armed = b.id" @pointerup="armed = null">⋮⋮</span>
          <span class="be-type-icon" aria-hidden="true">{{ meta(b.type).icon }}</span>
          <strong>{{ meta(b.type).label }}</strong>
          <span class="be-index">#{{ i + 1 }}</span>
          <span class="be-actions">
            <button type="button" class="ce-icon-btn" :disabled="i === 0" :aria-label="`Đưa khối ${i + 1} lên`" @click="move(i, -1)">↑</button>
            <button type="button" class="ce-icon-btn" :disabled="i === blocks.length - 1" :aria-label="`Đưa khối ${i + 1} xuống`" @click="move(i, 1)">↓</button>
            <button type="button" class="ce-icon-btn danger" :aria-label="`Xoá khối ${i + 1}`" @click="remove(i)">✕</button>
          </span>
        </header>

        <div class="be-body">
          <div v-if="b.type === 'heading'" class="be-row be-row-heading">
            <select v-model.number="b.level" class="ce-input" aria-label="Cấp tiêu đề"><option :value="2">H2 — mục lớn</option><option :value="3">H3 — mục nhỏ</option></select>
            <input v-model="b.text" class="ce-input be-heading-input" :class="`lv${b.level}`" maxlength="200" placeholder="Nội dung tiêu đề" aria-label="Nội dung tiêu đề" />
          </div>

          <textarea v-else-if="b.type === 'paragraph'" v-model="b.text" class="ce-input be-para" rows="2" maxlength="5000" placeholder="Nội dung đoạn văn — Enter sang đoạn mới · Ctrl+V dán ảnh" aria-label="Nội dung đoạn văn"
            @keydown="onParaKeydown($event, i)" @paste="onParaPaste($event, i)" />

          <template v-else-if="b.type === 'list'">
            <label class="ce-check"><input v-model="b.ordered" type="checkbox" /> Danh sách đánh số</label>
            <textarea v-model="b.items" class="ce-input" rows="3" placeholder="Mỗi dòng một mục" aria-label="Các mục" />
          </template>

          <template v-else-if="b.type === 'image'">
            <div class="be-image" @dragover.prevent @drop="onImageBlockDrop($event, i)">
              <img v-if="b.mediaId && media[b.mediaId]" :src="media[b.mediaId]!.url" alt="" />
              <span v-else class="be-image-empty">Chưa chọn ảnh (kéo ảnh hoặc Ctrl+V)</span>
              <button type="button" class="btn-outline" @click="emit('pickImage', b.id)">{{ b.mediaId ? 'Đổi ảnh' : 'Chọn ảnh từ thư viện' }}</button>
            </div>
            <div class="be-row">
              <input v-model="b.alt" class="ce-input" maxlength="200" placeholder="Mô tả ảnh (bắt buộc — cho người khiếm thị và công cụ tìm kiếm)" aria-label="Mô tả ảnh" />
              <input v-model="b.caption" class="ce-input" maxlength="300" placeholder="Chú thích (tuỳ chọn)" aria-label="Chú thích" />
            </div>
          </template>

          <template v-else-if="b.type === 'callout'">
            <div class="be-tone" role="group" aria-label="Kiểu ghi chú">
              <button type="button" class="chip" :class="{ on: b.tone === 'info' }" @click="b.tone = 'info'">ℹ Thông tin</button>
              <button type="button" class="chip" :class="{ on: b.tone === 'warn' }" @click="b.tone = 'warn'">⚠ Cảnh báo</button>
            </div>
            <textarea v-model="b.text" class="ce-input" :class="`be-callout-${b.tone}`" rows="2" placeholder="Nội dung ghi chú" aria-label="Nội dung ghi chú" />
          </template>

          <template v-else-if="b.type === 'quote'">
            <textarea v-model="b.text" class="ce-input be-quote" rows="2" placeholder="Câu trích dẫn" aria-label="Câu trích dẫn" />
            <input v-model="b.cite" class="ce-input" maxlength="200" placeholder="Nguồn (tuỳ chọn)" aria-label="Nguồn" />
          </template>

          <div v-else-if="b.type === 'cta'" class="be-row">
            <input v-model="b.label" class="ce-input" maxlength="60" placeholder="Chữ trên nút (ví dụ: Đăng ký tư vấn)" aria-label="Chữ trên nút" />
            <input v-model="b.href" class="ce-input mono" maxlength="2000" placeholder="/lien-he hoặc https://…" aria-label="Đường dẫn" />
          </div>

          <template v-else-if="b.type === 'faq'">
            <input v-model="b.question" class="ce-input" maxlength="300" placeholder="Câu hỏi" aria-label="Câu hỏi" />
            <textarea v-model="b.text" class="ce-input" rows="2" placeholder="Câu trả lời" aria-label="Câu trả lời" />
          </template>
        </div>
      </article>

      <div class="be-insert">
        <button type="button" class="be-insert-btn" :aria-expanded="paletteAt === i" @click="paletteAt = paletteAt === i ? null : i">
          {{ paletteAt === i ? '× Đóng' : '+ Thêm khối' }}
        </button>
        <div v-if="paletteAt === i" class="be-palette" role="menu">
          <button v-for="t in BLOCK_TYPES" :key="t.type" type="button" class="be-palette-item" role="menuitem" @click="insert(t.type, i)">
            <span class="be-type-icon" aria-hidden="true">{{ t.icon }}</span>
            <span><strong>{{ t.label }}</strong><small>{{ t.hint }}</small></span>
          </button>
        </div>
      </div>
    </template>
    <div v-if="dropAt === blocks.length && dragFrom !== null" class="be-drop-line" aria-hidden="true" />

    <div v-if="!blocks.length" class="be-empty" tabindex="0">
      <p>Bài chưa có nội dung. Quen soạn như WordPress? <button type="button" class="btn-outline" @click="setMode('quick')">✍ Viết nhanh</button> — nhấn <code>Ctrl+V</code> để dán ảnh hoặc chọn khối đầu tiên:</p>
      <div class="be-palette static">
        <button v-for="t in BLOCK_TYPES" :key="t.type" type="button" class="be-palette-item" @click="insert(t.type, -1)">
          <span class="be-type-icon" aria-hidden="true">{{ t.icon }}</span>
          <span><strong>{{ t.label }}</strong><small>{{ t.hint }}</small></span>
        </button>
      </div>
    </div>
    </template>
  </div>
</template>

<style scoped>
.block-editor { display: grid; gap: 6px; }
.be-modebar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
.be-modebar .chip { padding: 6px 14px; font-size: 13px; }
.be-modehint { margin-left: 6px; font-size: 12px; color: var(--adm-ink-3); }
.be-paste-msg { margin: 0 0 6px; font-size: 13px; }
.be-quick-tools { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 6px; }
.be-cheat { flex: 1 1 280px; font-size: 12px; color: var(--adm-ink-2); }
.be-cheat summary { cursor: pointer; font-weight: 600; padding: 6px 0; }
.be-cheat ul { margin: 4px 0 0; padding-left: 18px; display: grid; gap: 4px; }
.be-cheat code, .be-hint code, .be-empty code { padding: 1px 5px; border-radius: 6px; background: var(--adm-grid); color: var(--adm-ink-2); }
.adm .be-quick { min-height: 22em; padding: 16px 18px; border-radius: 18px; font-size: 15px; line-height: 1.7; }
.adm .be-para { min-height: 3.2em; }
.be-hint { margin: 0 0 6px; font-size: 12px; color: var(--adm-ink-3); }
.be-block { display: grid; gap: 10px; padding: 12px 14px 14px; border: 1px solid var(--adm-line); border-radius: 18px; background: #fff; transition: box-shadow .2s, opacity .2s; }
.be-block:focus-within { border-color: color-mix(in srgb, var(--adm-accent) 45%, var(--adm-line)); box-shadow: 0 6px 18px rgba(0, 98, 255, .07); }
.be-block.dragging { opacity: .45; }
.be-block-head { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--adm-ink-2); }
.be-handle { cursor: grab; padding: 4px 2px; color: var(--adm-ink-3); letter-spacing: -2px; user-select: none; touch-action: none; }
.be-handle:active { cursor: grabbing; }
.be-type-icon { width: 26px; height: 26px; flex: none; display: inline-grid; place-items: center; border-radius: 8px; background: var(--adm-accent-wash); color: var(--adm-accent); font: 800 13px var(--font-heading); }
.be-index { color: var(--adm-ink-3); font-size: 12px; }
.be-actions { display: flex; gap: 4px; margin-left: auto; }
.be-actions .ce-icon-btn { width: 30px; height: 30px; font-size: 13px; }
.be-body { display: grid; gap: 8px; }
.be-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; }
.be-row-heading { grid-template-columns: 150px minmax(0, 1fr); }
.be-heading-input { font-family: var(--font-heading); font-weight: 700; }
.be-heading-input.lv2 { font-size: 18px; }
.be-heading-input.lv3 { font-size: 16px; }
.be-quote { font-style: italic; border-left: 4px solid var(--adm-axis); }
.be-callout-info { background: color-mix(in srgb, var(--adm-accent) 5%, #fff); }
.be-callout-warn { background: color-mix(in srgb, var(--adm-warning) 9%, #fff); }
.be-tone { display: flex; gap: 6px; }
.be-tone .chip { padding: 5px 12px; font-size: 12px; }
.be-image { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.be-image img { width: 140px; height: 90px; object-fit: cover; border-radius: 12px; }
.be-image-empty { display: grid; place-items: center; text-align: center; padding: 6px; width: 160px; height: 90px; border: 1px dashed var(--adm-axis); border-radius: 12px; font-size: 12px; color: var(--adm-ink-3); }
.be-insert { display: grid; justify-items: center; gap: 8px; padding: 2px 0; }
.be-insert-btn { padding: 3px 12px; border: 1px dashed transparent; border-radius: 999px; background: transparent; color: var(--adm-ink-3); font: 600 12px var(--font-body); cursor: pointer; opacity: .55; transition: opacity .15s, border-color .15s, color .15s; }
.be-insert:hover .be-insert-btn, .be-insert-btn:focus-visible, .be-insert-btn[aria-expanded='true'] { opacity: 1; border-color: var(--adm-axis); color: var(--adm-accent); }
.be-insert-btn:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.be-palette { width: 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 6px; padding: 8px; border: 1px solid var(--adm-line); border-radius: 16px; background: #fff; box-shadow: 0 12px 28px rgba(11, 26, 56, .1); animation: adm-rise .2s cubic-bezier(.2, .8, .2, 1) both; }
.be-palette.static { box-shadow: none; animation: none; }
.be-palette-item { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border: 0; border-radius: 12px; background: transparent; text-align: left; cursor: pointer; }
.be-palette-item:hover, .be-palette-item:focus-visible { background: var(--adm-accent-wash); outline: none; }
.be-palette-item strong { display: block; font-size: 13px; color: var(--adm-ink); }
.be-palette-item small { display: block; font-size: 11px; }
.be-drop-line { height: 3px; margin: 2px 12px; border-radius: 3px; background: var(--adm-accent); }
.be-empty { display: grid; gap: 8px; padding: 16px; border: 2px dashed var(--adm-axis); border-radius: 18px; background: #fff; }
.be-empty:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.be-empty p { margin: 0; font-weight: 600; color: var(--adm-ink-2); }
@media (max-width: 640px) { .be-row-heading { grid-template-columns: 1fr; } .be-handle { display: none; } }
</style>
