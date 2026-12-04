<script setup lang="ts">
// Soạn thân bài theo khối (CT-C2, giao diện CT-UI). Mỗi khối một thẻ: kéo ⋮⋮ để đổi chỗ (hoặc ↑ ↓ bằng bàn phím), xoá,
// chèn khối mới ở giữa qua bảng chọn có biểu tượng. Giữ cú pháp gọn **đậm** *nghiêng* [chữ](link) — không WYSIWYG/HTML (ADR-015).
import { ref } from 'vue'
import type { MediaItem } from '../api'
import { BLOCK_TYPES, emptyBlock, type BlockType, type EditBlock } from './blocks'

const blocks = defineModel<EditBlock[]>({ required: true })
defineProps<{ media: Record<string, MediaItem> }>()
const emit = defineEmits<{ pickImage: [blockId: string] }>()

/** Vị trí đang mở bảng chọn khối: chèn SAU khối có chỉ số này (-1 = đầu bài). */
const paletteAt = ref<number | null>(null)
/** Chỉ cho kéo khi nhấn vào tay cầm — kéo cả thẻ sẽ cản việc bôi đen chữ trong ô nhập. */
const armed = ref<string | null>(null)
const dragFrom = ref<number | null>(null)
const dropAt = ref<number | null>(null)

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
</script>

<template>
  <div class="block-editor">
    <p class="be-hint">Định dạng trong đoạn chữ: <code>**đậm**</code> · <code>*nghiêng*</code> · <code>[chữ](/duong-dan)</code> hoặc <code>[chữ](https://…)</code>. Không dùng HTML.</p>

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

          <textarea v-else-if="b.type === 'paragraph'" v-model="b.text" class="ce-input" rows="3" maxlength="5000" placeholder="Nội dung đoạn văn" aria-label="Nội dung đoạn văn" />

          <template v-else-if="b.type === 'list'">
            <label class="ce-check"><input v-model="b.ordered" type="checkbox" /> Danh sách đánh số</label>
            <textarea v-model="b.items" class="ce-input" rows="3" placeholder="Mỗi dòng một mục" aria-label="Các mục" />
          </template>

          <template v-else-if="b.type === 'image'">
            <div class="be-image">
              <img v-if="b.mediaId && media[b.mediaId]" :src="media[b.mediaId]!.url" alt="" />
              <span v-else class="be-image-empty">Chưa chọn ảnh</span>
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

    <div v-if="!blocks.length" class="be-empty">
      <p>Bài chưa có nội dung — chọn khối đầu tiên:</p>
      <div class="be-palette static">
        <button v-for="t in BLOCK_TYPES" :key="t.type" type="button" class="be-palette-item" @click="insert(t.type, -1)">
          <span class="be-type-icon" aria-hidden="true">{{ t.icon }}</span>
          <span><strong>{{ t.label }}</strong><small>{{ t.hint }}</small></span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.block-editor { display: grid; gap: 6px; }
.be-hint { margin: 0 0 6px; font-size: 12px; color: var(--adm-ink-3); }
.be-hint code { padding: 1px 5px; border-radius: 6px; background: var(--adm-grid); color: var(--adm-ink-2); }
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
.be-image-empty { display: grid; place-items: center; width: 140px; height: 90px; border: 1px dashed var(--adm-axis); border-radius: 12px; font-size: 12px; color: var(--adm-ink-3); }
.be-insert { display: grid; justify-items: center; gap: 8px; padding: 2px 0; }
.be-insert-btn { padding: 3px 12px; border: 1px dashed transparent; border-radius: 999px; background: transparent; color: var(--adm-ink-3); font: 600 12px var(--font-body); cursor: pointer; opacity: .55; transition: opacity .15s, border-color .15s, color .15s; }
.be-insert:hover .be-insert-btn, .be-insert-btn:focus-visible, .be-insert-btn[aria-expanded='true'] { opacity: 1; border-color: var(--adm-axis); color: var(--adm-accent); }
.be-insert-btn:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.be-palette { width: 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 6px; padding: 8px; border: 1px solid var(--adm-line); border-radius: 16px; background: #fff; box-shadow: 0 12px 28px rgba(11, 26, 56, .1); animation: adm-rise .2s cubic-bezier(.2, .8, .2, 1) both; }
.be-palette.static { box-shadow: none; animation: none; }
.be-palette-item { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border: 0; border-radius: 12px; background: transparent; text-align: left; cursor: pointer; }
.be-palette-item:hover, .be-palette-item:focus-visible { background: var(--adm-accent-wash); outline: none; }
.be-palette-item strong { display: block; font-size: 13px; color: var(--adm-ink); }
.be-palette-item small { display: block; font-size: 11px; color: var(--adm-ink-3); }
.be-drop-line { height: 3px; margin: 2px 12px; border-radius: 3px; background: var(--adm-accent); }
.be-empty { display: grid; gap: 8px; padding: 16px; border: 2px dashed var(--adm-axis); border-radius: 18px; background: #fff; }
.be-empty p { margin: 0; font-weight: 600; color: var(--adm-ink-2); }
@media (max-width: 640px) { .be-row-heading { grid-template-columns: 1fr; } .be-handle { display: none; } }
</style>
