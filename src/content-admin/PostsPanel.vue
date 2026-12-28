<script setup lang="ts">
// Danh sách bài (CT-UI): thẻ số liệu bấm-để-lọc (gồm cả hàng đợi Chờ duyệt AI), chip loại bài, ô tìm,
// hiển thị nhãn nguồn AI + điểm đạt chuẩn số chữ/SEO, kèm nút Duyệt nhanh 1 chạm cho bài chờ duyệt.
import { computed, onMounted, ref, watch } from 'vue'
import { ApiError, contentAdmin, type AdminContentSummary, type AdminPostRow, type PostStatusFilter, type PostType } from '../api'
import BulkPublishDrawer from './BulkPublishDrawer.vue'
import ContentStatusPill from './ContentStatusPill.vue'
import { dateTime, DISPLAY_STATUS, displayStatus, relative, SOURCE_META, TYPE_LABELS, type DisplayStatus } from './meta'
import { useContentStore } from '../stores/content'

const props = defineProps<{ summary: AdminContentSummary | null }>()
const emit = defineEmits<{ open: [id: string]; create: [type: PostType]; changed: []; openAi: [] }>()

const type = ref<PostType | ''>('')
const status = ref<PostStatusFilter | ''>('')
const q = ref('')
const rows = ref<AdminPostRow[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const approvingId = ref<string | null>(null)
const error = ref('')
const notice = ref('')
const createMenu = ref<HTMLDetailsElement | null>(null)
const bulkOpen = ref(false)

function onBulkCompleted() {
  void load()
  emit('changed')
}

const STATS: { id: DisplayStatus; hint: string }[] = [
  { id: 'pending_review', hint: 'AI viết · chờ kiểm duyệt' },
  { id: 'draft', hint: 'chưa đăng' },
  { id: 'scheduled', hint: 'chờ tới giờ' },
  { id: 'live', hint: 'trên website' },
  { id: 'archived', hint: 'đã gỡ' },
]

function statCount(id: DisplayStatus): number | null {
  if (!props.summary) return null
  if (id === 'pending_review') return props.summary.pendingReview ?? 0
  return props.summary[id] ?? null
}

const filtered = computed(() => !!(type.value || status.value || q.value.trim()))

async function load(more = false) {
  loading.value = true
  error.value = ''
  try {
    const page = await contentAdmin.listPosts({
      type: type.value || undefined,
      status: status.value || undefined,
      q: q.value.trim() || undefined,
      cursor: more ? cursor.value ?? undefined : undefined,
      limit: 30,
    })
    rows.value = more ? [...rows.value, ...page.items] : page.items
    cursor.value = page.nextCursor
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách bài.'
  } finally {
    loading.value = false
  }
}

async function quickApprove(row: AdminPostRow) {
  if (approvingId.value) return
  approvingId.value = row.id
  error.value = ''
  notice.value = ''
  try {
    const full = await contentAdmin.getPost(row.id)
    await contentAdmin.approve(full.id, full.version)
    useContentStore().invalidate('all')
    notice.value = `Đã duyệt & đăng bài "${row.title}" lên website.`
    await load()
    emit('changed')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không duyệt nhanh được bài viết.'
  } finally {
    approvingId.value = null
  }
}

function scoreTone(score: number | null | undefined): string {
  if (score == null) return ''
  return score >= 80 ? 'good' : score >= 60 ? 'fair' : 'low'
}

function toggleStatus(id: DisplayStatus) {
  status.value = status.value === id ? '' : id
}

function create(t: PostType) {
  if (createMenu.value) createMenu.value.open = false
  emit('create', t)
}

function reset() {
  type.value = ''
  status.value = ''
  q.value = ''
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(q, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void load(), 300)
})
watch([type, status], () => void load())
onMounted(() => void load())
defineExpose({ reload: () => load() })
</script>

<template>
  <section class="posts-panel">
    <div class="pp-stats">
      <button v-for="(s, i) in STATS" :key="s.id" type="button" class="pp-stat rise"
        :class="{ on: status === s.id, highlight: s.id === 'pending_review' && (statCount('pending_review') ?? 0) > 0 }"
        :style="{ '--d': `${i * 45}ms`, '--c': DISPLAY_STATUS[s.id].color }" :aria-pressed="status === s.id" @click="toggleStatus(s.id)">
        <span class="pp-stat-label"><i aria-hidden="true">{{ DISPLAY_STATUS[s.id].icon }}</i>{{ DISPLAY_STATUS[s.id].label }}</span>
        <strong>{{ statCount(s.id) ?? '—' }}</strong>
        <small>{{ status === s.id ? 'đang lọc · bấm để bỏ' : s.hint }}</small>
      </button>
    </div>

    <div class="pp-toolbar">
      <div class="ce-toolbar-row" role="group" aria-label="Lọc theo loại">
        <button type="button" class="chip" :class="{ on: type === '' }" :aria-pressed="type === ''" @click="type = ''">Tất cả</button>
        <button v-for="(l, t) in TYPE_LABELS" :key="t" type="button" class="chip" :class="{ on: type === t }" :aria-pressed="type === t" @click="type = t">{{ l }}</button>
      </div>
      <div class="ce-toolbar-row pp-toolbar-right">
        <label class="search">
          <span aria-hidden="true">⌕</span>
          <input v-model="q" type="search" placeholder="Tìm tiêu đề, nội dung (không dấu cũng được)" aria-label="Tìm bài" />
        </label>
        <button type="button" class="btn-outline" @click="emit('openAi')">✦ Tự động AI &amp; Tiêu chuẩn</button>
        <button type="button" class="btn-outline" @click="bulkOpen = true">⚡ Đăng hàng loạt</button>
        <details ref="createMenu" class="ce-menu">
          <summary class="btn-primary">+ Bài mới</summary>
          <div class="ce-menu-panel" role="menu">
            <button v-for="(l, t) in TYPE_LABELS" :key="t" type="button" class="ce-menu-item" role="menuitem" @click="create(t)">{{ l }}</button>
          </div>
        </details>
      </div>
    </div>

    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
    <p v-else-if="notice" class="adm-ok" role="status">{{ notice }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && rows.length }">
      <div class="table-scroll">
        <table class="adm-table pp-table">
          <thead><tr><th>Tiêu đề</th><th>Loại</th><th>Chuẩn</th><th>Trạng thái</th><th>Sửa lần cuối</th></tr></thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id" class="clickable" tabindex="0" @click="emit('open', row.id)" @keydown.enter="emit('open', row.id)">
              <td data-label="Tiêu đề">
                <span class="cell-title">
                  <span v-if="row.source && SOURCE_META[row.source]?.ai" class="pp-ai-tag">{{ SOURCE_META[row.source].short }}</span>
                  {{ row.title }}
                  <span v-if="row.isFeatured" class="pp-star" title="Nổi bật trên trang chủ" aria-label="nổi bật"> ★</span>
                </span>
                <span class="cell-sub mono">
                  /{{ row.slug }}{{ row.parentId ? ' · hạng mục con' : '' }}{{ row.targetKeyword ? ` · từ khoá: ${row.targetKeyword}` : '' }}
                </span>
              </td>
              <td data-label="Loại">{{ TYPE_LABELS[row.type] }}</td>
              <td data-label="Chuẩn">
                <span v-if="row.qualityScore != null" class="pp-score" :class="scoreTone(row.qualityScore)">{{ row.qualityScore }}/100</span>
                <span v-else class="ce-muted">—</span>
              </td>
              <td data-label="Trạng thái">
                <div class="pp-status-cell">
                  <ContentStatusPill :meta="DISPLAY_STATUS[displayStatus(row)]" />
                  <button
                    v-if="row.status === 'pending_review'"
                    type="button"
                    class="pp-approve-btn"
                    :disabled="approvingId === row.id"
                    title="Duyệt và đăng ngay lên website"
                    @click.stop="quickApprove(row)"
                  >
                    {{ approvingId === row.id ? 'Đang duyệt…' : '✓ Duyệt đăng' }}
                  </button>
                </div>
                <span v-if="displayStatus(row) === 'scheduled'" class="cell-sub">{{ dateTime(row.publishedAt) }}</span>
              </td>
              <td data-label="Sửa lần cuối" :title="dateTime(row.updatedAt)">{{ relative(row.updatedAt) }}</td>
            </tr>
            <tr v-if="!rows.length && !loading">
              <td colspan="5" class="empty-cell">
                Không có bài nào khớp bộ lọc.
                <button v-if="filtered" type="button" class="ce-link" @click="reset">Xoá bộ lọc</button>
              </td>
            </tr>
            <tr v-if="!rows.length && loading"><td colspan="5" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <button v-if="cursor" type="button" class="btn-outline pp-more" :disabled="loading" @click="load(true)">{{ loading ? 'Đang tải…' : 'Tải thêm' }}</button>
    <BulkPublishDrawer v-if="bulkOpen" @close="bulkOpen = false" @completed="onBulkCompleted" />
  </section>
</template>

<style scoped>
.posts-panel { display: grid; gap: 16px; }
.pp-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.pp-stat { display: grid; gap: 4px; padding: 16px 18px; border: 1px solid var(--adm-line); border-radius: 22px; background: #fff; text-align: left; cursor: pointer; transition: border-color .2s, box-shadow .2s, transform .15s; }
.pp-stat:hover { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(11, 26, 56, .06); }
.pp-stat:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.pp-stat.highlight { border-color: color-mix(in srgb, var(--c) 45%, var(--adm-line)); background: color-mix(in srgb, var(--c) 4%, #fff); }
.pp-stat.on { border-color: var(--c); box-shadow: inset 0 0 0 1px var(--c); background: color-mix(in srgb, var(--c) 7%, #fff); }
.pp-stat-label { display: flex; align-items: center; gap: 8px; font: 600 13px var(--font-body); color: var(--adm-ink-2); }
.pp-stat-label i { width: 20px; height: 20px; display: grid; place-items: center; border-radius: 50%; background: var(--c); color: #fff; font: normal 10px var(--font-body); }
.pp-stat strong { font: 800 32px/1.1 var(--font-heading); color: var(--adm-ink); font-variant-numeric: tabular-nums; }
.pp-stat small { font-size: 12px; color: var(--adm-ink-3); }
.pp-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: center; }
.pp-toolbar-right { flex: 1 1 420px; justify-content: flex-end; }
.pp-toolbar-right .search { flex: 1 1 240px; max-width: 360px; }
.pp-star { color: var(--adm-warning); }
.pp-ai-tag { display: inline-block; margin-right: 6px; padding: 1px 7px; border-radius: 999px; background: #ede9fe; color: #6d28d9; font-size: 11px; font-weight: 700; vertical-align: middle; }
.pp-score { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
.pp-score.good { background: #dcfce7; color: #166534; }
.pp-score.fair { background: #fef3c7; color: #92400e; }
.pp-score.low { background: #fee2e2; color: #991b1b; }
.pp-status-cell { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pp-approve-btn { padding: 4px 10px; border-radius: 999px; border: 1px solid #16a34a; background: #f0fdf4; color: #15803d; font: 700 11px var(--font-body); cursor: pointer; transition: background .15s, color .15s; }
.pp-approve-btn:hover:not(:disabled) { background: #16a34a; color: #fff; }
.pp-more { justify-self: center; }
@media (max-width: 1080px) { .pp-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 700px) {
  .pp-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pp-toolbar-right { justify-content: stretch; }
  .pp-toolbar-right .search { max-width: none; }
  .pp-table thead { display: none; }
  .pp-table tr { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; padding: 12px 16px; border-bottom: 1px solid var(--adm-line); }
  .pp-table td { padding: 0; border: 0; }
  .pp-table td:first-child { grid-column: 1 / -1; }
  .pp-table td.empty-cell { grid-column: 1 / -1; padding: 20px 0; }
}
</style>
