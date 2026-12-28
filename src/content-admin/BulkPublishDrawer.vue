<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ApiError, contentAdmin, type PostType } from '../api'
import { useModal } from '../admin/useModal'
import { PUBLIC_PATH, TYPE_LABELS } from './meta'
import {
  buildBatchAiPrompt,
  parseBatchArticles,
  SAMPLE_BATCH_MARKDOWN,
  type ParsedBatchArticle,
} from './seoAi'
import { useContentStore } from '../stores/content'

const emit = defineEmits<{ close: []; completed: [count: number] }>()

type PublishMode = 'publish' | 'schedule' | 'draft'
type RowState = 'pending' | 'creating' | 'publishing' | 'done' | 'error'

interface BatchRow extends ParsedBatchArticle {
  selected: boolean
  state: RowState
  statusText: string
  publishedSlug?: string
  postId?: string
}

const panel = ref<HTMLElement | null>(null)
const running = ref(false)
const rawInput = ref('')
const keywordsText = ref('Hệ thống ERP cho doanh nghiệp sản xuất\nHệ thống MES quản lý xưởng\nTự động hóa chăm sóc khách hàng Fanpage bằng AI')
const promptCopied = ref(false)

const postType = ref<PostType>('news')
const publishMode = ref<PublishMode>('publish')
const scheduleStart = ref(defaultScheduleStart())
const scheduleGapHours = ref(12)
const autoUniqueSlug = ref(true)
const markFeatured = ref(false)

const rows = ref<BatchRow[]>([])
const expandedId = ref<string | null>(null)
const processedCount = ref(0)
const successCount = ref(0)

function defaultScheduleStart(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000)
  d.setMinutes(0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

watch(rawInput, (val) => {
  if (running.value) return
  const parsed = parseBatchArticles(val)
  rows.value = parsed.map((item) => ({
    ...item,
    selected: true,
    state: 'pending',
    statusText: 'Sẵn sàng',
  }))
  processedCount.value = 0
  successCount.value = 0
})

const selectedRows = computed(() => rows.value.filter((r) => r.selected))
const averageScore = computed(() => {
  if (!selectedRows.value.length) return 0
  const sum = selectedRows.value.reduce((acc, r) => acc + r.report.score, 0)
  return Math.round(sum / selectedRows.value.length)
})

const { requestClose } = useModal(panel, {
  close: () => emit('close'),
  busy: () => running.value,
  dirty: () => !!rawInput.value.trim() && successCount.value === 0,
  discardMessage: 'Nội dung hàng loạt chưa được tạo. Đóng hộp thoại?',
})

async function copyAiPrompt() {
  const prompt = buildBatchAiPrompt(keywordsText.value)
  try {
    await navigator.clipboard.writeText(prompt)
    promptCopied.value = true
    setTimeout(() => {
      promptCopied.value = false
    }, 2500)
  } catch {
    promptCopied.value = false
  }
}

function loadSampleBatch() {
  rawInput.value = SAMPLE_BATCH_MARKDOWN
}

function clearAll() {
  if (running.value) return
  rawInput.value = ''
  rows.value = []
  expandedId.value = null
}

function toggleSelectAll(checked: boolean) {
  rows.value.forEach((r) => {
    if (r.state !== 'done') r.selected = checked
  })
}

function formatError(err: unknown): string {
  if (err instanceof ApiError) {
    const fieldErrors = Object.values(err.problem?.errors ?? {}).flat().join(' ')
    return fieldErrors ? `${err.message} ${fieldErrors}` : err.message
  }
  return 'Lỗi kết nối khi gọi API.'
}

async function createWithSlugRetry(row: BatchRow) {
  const payload = { ...row.input, isFeatured: markFeatured.value || row.input.isFeatured }
  const baseSlug = row.slug.trim() || `bai-viet-${Date.now()}`
  try {
    return await contentAdmin.createPost(postType.value, baseSlug, payload)
  } catch (err) {
    const isDuplicateSlug =
      err instanceof ApiError && (err.status === 409 || /slug|tồn tại|duplicate/i.test(formatError(err)))
    if (autoUniqueSlug.value && isDuplicateSlug) {
      const uniqueSlug = `${baseSlug.slice(0, 136)}-${Date.now().toString(36).slice(-4)}`
      row.slug = uniqueSlug
      return await contentAdmin.createPost(postType.value, uniqueSlug, payload)
    }
    throw err
  }
}

async function runBatch() {
  const targets = rows.value.filter((r) => r.selected && r.state !== 'done')
  if (!targets.length || running.value) return

  running.value = true
  processedCount.value = 0
  let createdInRun = 0

  const startMs = scheduleStart.value ? new Date(scheduleStart.value).getTime() : Date.now()
  const gapMs = Math.max(1, Number(scheduleGapHours.value) || 12) * 3600 * 1000

  for (let idx = 0; idx < targets.length; idx++) {
    const row = targets[idx]!
    row.state = 'creating'
    row.statusText = 'Đang tạo bài...'
    try {
      const created = await createWithSlugRetry(row)
      row.postId = created.id
      row.publishedSlug = created.slug

      if (publishMode.value === 'publish') {
        row.state = 'publishing'
        row.statusText = 'Đang xuất bản...'
        const published = await contentAdmin.publish(created.id, created.version)
        row.publishedSlug = published.slug
        row.statusText = 'Đã đăng'
      } else if (publishMode.value === 'schedule') {
        row.state = 'publishing'
        row.statusText = 'Đang hẹn giờ...'
        const publishIso = new Date(startMs + idx * gapMs).toISOString()
        const scheduled = await contentAdmin.publish(created.id, created.version, publishIso)
        row.publishedSlug = scheduled.slug
        row.statusText = `Hẹn ${new Date(publishIso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}`
      } else {
        row.statusText = 'Đã lưu nháp'
      }

      row.state = 'done'
      createdInRun++
      successCount.value++
    } catch (err) {
      row.state = 'error'
      row.statusText = formatError(err)
    } finally {
      processedCount.value++
    }
  }

  running.value = false
  if (createdInRun > 0) {
    useContentStore().invalidate('all')
    emit('completed', createdInRun)
  }
}
</script>

<template>
  <div class="ce-drawer-backdrop" @click.self="requestClose">
    <aside ref="panel" class="ce-drawer wide bulk-drawer" role="dialog" aria-modal="true" aria-label="Đăng bài hàng loạt chuẩn SEO AI" tabindex="-1">
      <header class="ce-drawer-head">
        <div>
          <span class="eyebrow-pill">SEO &amp; AI Search (GEO) · Xuất bản hàng loạt</span>
          <h2>Viết &amp; đăng hàng loạt bài chuẩn SEO AI</h2>
        </div>
        <button type="button" class="ce-icon-btn" aria-label="Đóng" :disabled="running" @click="requestClose">✕</button>
      </header>

      <!-- BƯỚC 1: TỪ KHOÁ & SINH PROMPT CHO AI -->
      <section class="bulk-box">
        <div class="bulk-box-head">
          <div>
            <h3>1. Danh sách từ khóa mục tiêu (Google &amp; AI Search)</h3>
            <p class="ce-muted ce-small">Nhập các từ khóa bạn muốn khách hàng tra Google hoặc hỏi AI (ChatGPT, Gemini, Perplexity) sẽ thấy DXTechs, rồi chép Prompt giao AI viết hàng loạt.</p>
          </div>
          <div class="bulk-btn-group">
            <button type="button" class="btn-outline" @click="copyAiPrompt">
              {{ promptCopied ? '✓ Đã chép Prompt' : 'Chép Prompt viết hàng loạt bằng AI' }}
            </button>
            <button type="button" class="btn-outline" :disabled="running" @click="loadSampleBatch">
              Nạp 3 bài mẫu SEO AI
            </button>
          </div>
        </div>
        <textarea
          v-model="keywordsText"
          class="ce-input bulk-keywords"
          rows="3"
          placeholder="Mỗi dòng một từ khóa: Hệ thống ERP cho nhà máy, Phần mềm MES sản xuất, Tự động hóa Fanpage AI..."
        />
      </section>

      <!-- BƯỚC 2: DÁN NỘI DUNG HÀNG LOẠT -->
      <section class="bulk-box">
        <div class="bulk-box-head">
          <div>
            <h3>2. Dán nội dung hàng loạt (Markdown ngăn bằng <code>===</code> hoặc JSON)</h3>
            <p class="ce-muted ce-small">Hỗ trợ tự nhận diện tiêu đề <code>title:</code>, <code>slug:</code>, <code>excerpt:</code>, <code>seoTitle:</code>, <code>seoDescription:</code>, <code>keyPoints:</code>, tiêu đề <code>##</code>, hộp <code>[!TIP]</code>, cặp hỏi-đáp <code>Q: / A:</code> (tạo FAQ Schema) và <code>[CTA: Nhãn](/link)</code>.</p>
          </div>
          <button v-if="rawInput" type="button" class="ce-link danger" :disabled="running" @click="clearAll">Xoá nội dung</button>
        </div>
        <textarea
          v-model="rawInput"
          class="ce-input mono bulk-raw"
          rows="8"
          :disabled="running"
          placeholder="Dán các bài viết AI vừa tạo (ngăn cách mỗi bài bằng ===) hoặc bấm 'Nạp 3 bài mẫu SEO AI' ở trên để xem cấu trúc chuẩn..."
        />
      </section>

      <!-- BƯỚC 3: CẤU HÌNH ĐĂNG & DANH SÁCH XEM TRƯỚC -->
      <section v-if="rows.length" class="bulk-box">
        <div class="bulk-config-grid">
          <label class="ce-field">Loại nội dung
            <select v-model="postType" class="ce-input" :disabled="running">
              <option v-for="(lbl, t) in TYPE_LABELS" :key="t" :value="t">{{ lbl }}</option>
            </select>
          </label>
          <label class="ce-field">Chế độ xuất bản
            <select v-model="publishMode" class="ce-input" :disabled="running">
              <option value="publish">Đăng ngay lập tức</option>
              <option value="schedule">Rải lịch đăng tự động</option>
              <option value="draft">Lưu tất cả làm bản nháp</option>
            </select>
          </label>
          <label v-if="publishMode === 'schedule'" class="ce-field">Bắt đầu từ
            <input v-model="scheduleStart" type="datetime-local" class="ce-input" :disabled="running" />
          </label>
          <label v-if="publishMode === 'schedule'" class="ce-field">Cách nhau (giờ/bài)
            <input v-model.number="scheduleGapHours" type="number" min="1" max="168" class="ce-input" :disabled="running" />
          </label>
        </div>

        <div class="bulk-toggles">
          <label class="ce-check">
            <input v-model="autoUniqueSlug" type="checkbox" :disabled="running" />
            <span>Tự thêm hậu tố nếu trùng slug trên hệ thống</span>
          </label>
          <label class="ce-check">
            <input v-model="markFeatured" type="checkbox" :disabled="running" />
            <span>Đánh dấu nổi bật trang chủ</span>
          </label>
        </div>

        <div class="bulk-summary-bar">
          <label class="ce-check">
            <input
              type="checkbox"
              :checked="selectedRows.length === rows.length && rows.length > 0"
              :disabled="running"
              @change="toggleSelectAll(($event.target as HTMLInputElement).checked)"
            />
            <span>Đã chọn <strong>{{ selectedRows.length }}/{{ rows.length }}</strong> bài</span>
          </label>
          <span class="seo-pill" :class="averageScore >= 80 ? 'good' : averageScore >= 55 ? 'fair' : 'low'">
            Điểm SEO AI trung bình: {{ averageScore }}/100
          </span>
        </div>

        <div class="bulk-list">
          <article v-for="row in rows" :key="row.id" class="bulk-row" :class="`state-${row.state}`">
            <div class="bulk-row-top">
              <input v-model="row.selected" type="checkbox" :disabled="running || row.state === 'done'" aria-label="Chọn bài viết" />
              <div class="bulk-row-info">
                <strong>{{ row.input.title }}</strong>
                <div class="bulk-slug-line">
                  <span class="mono">{{ PUBLIC_PATH[postType] ?? '/' }}</span>
                  <input v-model="row.slug" class="bulk-slug-input mono" :disabled="running || row.state === 'done'" aria-label="Slug bài viết" />
                </div>
                <div class="bulk-row-metrics">
                  <span v-if="row.input.label" class="bulk-tag">{{ row.input.label }}</span>
                  <span>{{ row.input.blocks.filter(b => b.type === 'heading').length }} H2</span>
                  <span>·</span>
                  <span>{{ row.input.blocks.filter(b => b.type === 'faq').length }} FAQ</span>
                  <span>·</span>
                  <span>{{ row.input.keyPoints.length }} ý chính</span>
                </div>
              </div>
              <div class="bulk-row-right">
                <span class="seo-pill" :class="row.report.level">{{ row.report.score }}/100</span>
                <span class="bulk-status-text" :class="`is-${row.state}`">{{ row.statusText }}</span>
                <a
                  v-if="row.state === 'done' && publishMode === 'publish' && PUBLIC_PATH[postType] && row.publishedSlug"
                  class="ce-link"
                  :href="`${PUBLIC_PATH[postType]}${row.publishedSlug}`"
                  target="_blank"
                  rel="noopener"
                >Xem ↗</a>
                <button
                  type="button"
                  class="ce-link"
                  @click="expandedId = expandedId === row.id ? null : row.id"
                >{{ expandedId === row.id ? 'Thu gọn' : 'Chi tiết SEO' }}</button>
              </div>
            </div>

            <div v-if="expandedId === row.id" class="bulk-row-detail">
              <p v-if="row.warnings.length" class="bulk-warn">{{ row.warnings.join(' · ') }}</p>
              <ul class="seo-checklist">
                <li v-for="chk in row.report.checks" :key="chk.id" :class="{ ok: chk.passed }">
                  <span>{{ chk.passed ? '✓' : '○' }}</span>
                  <span>{{ chk.label }}</span>
                  <small>{{ chk.detail }}</small>
                </li>
              </ul>
            </div>
          </article>
        </div>

        <footer class="bulk-footer">
          <div v-if="running || processedCount > 0" class="bulk-progress">
            Tiến độ: <strong>{{ processedCount }} / {{ selectedRows.length || processedCount }}</strong>
            (Thành công: <strong>{{ successCount }}</strong>)
          </div>
          <button
            type="button"
            class="btn-primary"
            :disabled="running || !selectedRows.some(r => r.state !== 'done')"
            @click="runBatch"
          >
            {{
              running
                ? 'Đang xử lý hàng loạt...'
                : publishMode === 'draft'
                  ? `Tạo ${selectedRows.filter(r => r.state !== 'done').length} bản nháp`
                  : publishMode === 'schedule'
                    ? `Tạo & Rải lịch ${selectedRows.filter(r => r.state !== 'done').length} bài`
                    : `Tạo & Đăng ngay ${selectedRows.filter(r => r.state !== 'done').length} bài`
            }}
          </button>
        </footer>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.bulk-drawer { display: flex; flex-direction: column; gap: 16px; }
.bulk-box { display: grid; gap: 12px; padding: 16px; border: 1px solid var(--adm-line); border-radius: 16px; background: #fff; }
.bulk-box-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 10px; }
.bulk-box-head h3 { margin: 0 0 4px; font: 700 15px var(--font-heading); color: var(--adm-ink); }
.bulk-btn-group { display: flex; flex-wrap: wrap; gap: 8px; }
.bulk-keywords, .bulk-raw { font-size: 13px; line-height: 1.5; }
.bulk-config-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
.bulk-toggles { display: flex; flex-wrap: wrap; gap: 16px; }
.bulk-summary-bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding-top: 8px; border-top: 1px solid var(--adm-line); }
.bulk-list { display: grid; gap: 10px; max-height: 360px; overflow-y: auto; padding-right: 4px; }
.bulk-row { border: 1px solid var(--adm-line); border-radius: 14px; padding: 12px 14px; background: #fbfcfe; display: grid; gap: 10px; }
.bulk-row.state-done { border-color: #bbf7d0; background: #f0fdf4; }
.bulk-row.state-error { border-color: #fecaca; background: #fef2f2; }
.bulk-row-top { display: flex; align-items: flex-start; gap: 12px; }
.bulk-row-top input[type="checkbox"] { margin-top: 4px; width: 16px; height: 16px; accent-color: var(--adm-accent); }
.bulk-row-info { flex: 1; min-width: 0; display: grid; gap: 4px; }
.bulk-row-info strong { font: 700 14px/1.35 var(--font-heading); color: var(--adm-ink); }
.bulk-slug-line { display: flex; align-items: center; gap: 2px; font-size: 12px; color: var(--adm-ink-3); }
.bulk-slug-input { flex: 1; min-width: 120px; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 2px 6px; background: #fff; font-size: 12px; color: var(--adm-ink-2); }
.bulk-row-metrics { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--adm-ink-3); }
.bulk-tag { padding: 1px 8px; border-radius: 999px; background: #eff6ff; color: #0066cc; font-weight: 700; font-size: 10.5px; }
.bulk-row-right { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
.bulk-status-text { font-size: 12px; font-weight: 600; color: var(--adm-ink-2); }
.bulk-status-text.is-done { color: #15803d; }
.bulk-status-text.is-error { color: #dc2626; max-width: 210px; text-align: right; }
.bulk-row-detail { padding-top: 8px; border-top: 1px dashed var(--adm-line); }
.bulk-warn { margin: 0 0 8px; font-size: 12px; color: #b45309; font-weight: 600; }
.seo-pill { display: inline-flex; align-items: center; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
.seo-pill.good { background: #dcfce7; color: #166534; }
.seo-pill.fair { background: #fef3c7; color: #92400e; }
.seo-pill.low { background: #fee2e2; color: #991b1b; }
.seo-checklist { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; font-size: 12px; color: var(--adm-ink-2); }
.seo-checklist li { display: flex; align-items: center; gap: 6px; }
.seo-checklist li.ok { color: #15803d; }
.seo-checklist li small { margin-left: auto; color: var(--adm-ink-3); }
.bulk-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding-top: 8px; border-top: 1px solid var(--adm-line); }
.bulk-progress { font-size: 13px; color: var(--adm-ink-2); }
</style>
