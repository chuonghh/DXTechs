<script setup lang="ts">
// Quản lý cây chủ đề (CT-UI, ADR-015): lọc theo loại nội dung, hiển thị phân cấp cha → con kèm đường dẫn slug,
// mở ngăn kéo tạo / sửa / bật-tắt / xoá (chống ghi đè bằng ETag/If-Match, chặn vòng cha–con và chặn xoá chủ đề đang có bài).
import { computed, onMounted, ref, watch } from 'vue'
import { ApiError, contentAdmin, type AdminTopic, type PostType } from '../api'
import ContentStatusPill from './ContentStatusPill.vue'
import { TYPE_LABELS } from './meta'
import TopicDrawer from './TopicDrawer.vue'
import { useContentStore } from '../stores/content'

interface TopicTreeRow {
  topic: AdminTopic
  depth: number
  chainSlug: string
  childCount: number
  ancestorInactive: boolean
}

const ACTIVE_PILL = { label: 'Đang bật', icon: '✓', color: '#13955a' }
const INACTIVE_PILL = { label: 'Đang tắt', icon: '–', color: '#5a6e8c' }
const INHERITED_OFF_PILL = { label: 'Ẩn theo cha', icon: '↳', color: '#c98500' }

const type = ref<PostType | ''>('')
const items = ref<AdminTopic[]>([])
const loading = ref(false)
const error = ref('')
const message = ref('')
const drawer = ref<null | { topic: AdminTopic | null; defaultType: PostType; defaultParentId?: string | null }>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    // Luôn tải đủ các loại để ngăn kéo tạo mới đổi loại nội dung vẫn có danh sách chủ đề cha; lọc hiển thị ở client (vài chục dòng).
    items.value = await contentAdmin.topics()
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách chủ đề.'
  } finally {
    loading.value = false
  }
}

const rows = computed<TopicTreeRow[]>(() => {
  const source = type.value ? items.value.filter((t) => t.type === type.value) : items.value
  const types = type.value ? [type.value] : (Object.keys(TYPE_LABELS) as PostType[])
  const out: TopicTreeRow[] = []

  for (const postType of types) {
    const group = source.filter((t) => t.type === postType)
    if (!group.length) continue
    const ids = new Set(group.map((t) => t.id))
    const byParent = new Map<string | null, AdminTopic[]>()
    for (const t of group) {
      const pid = t.parentId && ids.has(t.parentId) ? t.parentId : null
      const list = byParent.get(pid) ?? []
      list.push(t)
      byParent.set(pid, list)
    }
    const walk = (pid: string | null, depth: number, prefix: string, parentOff: boolean) => {
      const children = (byParent.get(pid) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'))
      for (const topic of children) {
        const chainSlug = `${prefix}/${topic.slug}`
        const directChildren = byParent.get(topic.id)?.length ?? 0
        out.push({ topic, depth, chainSlug, childCount: directChildren, ancestorInactive: parentOff })
        walk(topic.id, depth + 1, chainSlug, parentOff || !topic.isActive)
      }
    }
    walk(null, 0, '', false)
  }

  return out
})

function statusPill(row: TopicTreeRow) {
  if (!row.topic.isActive) return INACTIVE_PILL
  if (row.ancestorInactive) return INHERITED_OFF_PILL
  return ACTIVE_PILL
}

function openCreate(defaultParent?: AdminTopic) {
  message.value = ''
  drawer.value = {
    topic: null,
    defaultType: defaultParent?.type ?? (type.value || 'solution'),
    defaultParentId: defaultParent?.id ?? null,
  }
}

function openEdit(topic: AdminTopic) {
  message.value = ''
  drawer.value = { topic, defaultType: topic.type }
}

function onSaved(saved: AdminTopic) {
  const exists = items.value.some((t) => t.id === saved.id)
  items.value = exists ? items.value.map((t) => (t.id === saved.id ? saved : t)) : [...items.value, saved]
  drawer.value = null
  useContentStore().invalidate('all')
  message.value = exists ? `Đã cập nhật chủ đề "${saved.name}".` : `Đã tạo chủ đề "${saved.name}".`
}

function onDeleted(id: string) {
  const removed = items.value.find((t) => t.id === id)
  items.value = items.value.filter((t) => t.id !== id)
  drawer.value = null
  useContentStore().invalidate('all')
  message.value = removed ? `Đã xoá chủ đề "${removed.name}".` : 'Đã xoá chủ đề.'
}

async function onReloadConflict() {
  drawer.value = null
  await load()
  message.value = 'Đã tải lại danh sách chủ đề mới nhất.'
}

watch(type, () => { message.value = '' })
onMounted(() => void load())
</script>

<template>
  <section class="topics-panel">
    <div class="panel-intro">
      <h2>Chủ đề nội dung</h2>
      <p>Phân loại bài viết và dựng cây điều hướng cho Giải pháp, Đào tạo, Tài nguyên, Tin tức. Khi ngừng dùng một chủ đề đã có bài, hãy tắt trạng thái thay vì xoá để giữ lịch sử.</p>
    </div>

    <div class="tp-toolbar">
      <div class="ce-toolbar-row" role="group" aria-label="Lọc chủ đề theo loại">
        <button type="button" class="chip" :class="{ on: type === '' }" :aria-pressed="type === ''" @click="type = ''">Tất cả</button>
        <button v-for="(label, key) in TYPE_LABELS" :key="key" type="button" class="chip" :class="{ on: type === key }" :aria-pressed="type === key" @click="type = key">{{ label }}</button>
      </div>
      <button type="button" class="btn-primary" @click="openCreate()">+ Chủ đề mới</button>
    </div>

    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
    <p v-else-if="message" class="adm-ok" role="status">{{ message }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && rows.length }">
      <div class="table-scroll">
        <table class="adm-table tp-table">
          <thead>
            <tr>
              <th>Tên chủ đề</th>
              <th>Loại</th>
              <th>Thứ tự</th>
              <th>Trạng thái</th>
              <th class="tp-col-act" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.topic.id"
              class="clickable"
              tabindex="0"
              @click="openEdit(row.topic)"
              @keydown.enter="openEdit(row.topic)"
            >
              <td data-label="Tên chủ đề">
                <div class="tp-tree-cell" :style="{ '--depth': row.depth }">
                  <span v-if="row.depth > 0" class="tp-branch" aria-hidden="true">↳</span>
                  <div>
                    <span class="cell-title">{{ row.topic.name }}</span>
                    <span class="cell-sub mono">{{ row.chainSlug }}<template v-if="row.childCount"> · {{ row.childCount }} mục con</template></span>
                    <span v-if="row.topic.description" class="cell-sub tp-desc">{{ row.topic.description }}</span>
                  </div>
                </div>
              </td>
              <td data-label="Loại">{{ TYPE_LABELS[row.topic.type] }}</td>
              <td data-label="Thứ tự" class="mono">{{ row.topic.sortOrder }}</td>
              <td data-label="Trạng thái">
                <ContentStatusPill :meta="statusPill(row)" />
              </td>
              <td class="tp-col-act" @click.stop>
                <button type="button" class="ce-link" @click="openCreate(row.topic)">+ Mục con</button>
              </td>
            </tr>
            <tr v-if="!rows.length && !loading">
              <td colspan="5" class="empty-cell">
                Chưa có chủ đề nào ở mục này.
                <button type="button" class="ce-link" @click="openCreate()">Tạo chủ đề đầu tiên</button>
              </td>
            </tr>
            <tr v-if="!rows.length && loading"><td colspan="5" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <TopicDrawer
      v-if="drawer"
      :topic="drawer.topic"
      :default-type="drawer.defaultType"
      :default-parent-id="drawer.defaultParentId"
      :all-topics="items"
      @saved="onSaved"
      @deleted="onDeleted"
      @reload-conflict="onReloadConflict"
      @create-child="(parent) => openCreate(parent)"
      @close="drawer = null"
    />
  </section>
</template>

<style scoped>
.topics-panel { display: grid; gap: 14px; }
.tp-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: center; }
.tp-tree-cell { display: flex; align-items: flex-start; gap: 8px; padding-left: calc(var(--depth, 0) * 20px); }
.tp-branch { color: var(--adm-ink-3); font-weight: 700; line-height: 1.4; }
.tp-desc { max-width: 480px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tp-col-act { text-align: right; white-space: nowrap; }
@media (max-width: 760px) {
  .tp-table thead { display: none; }
  .tp-table tr { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; padding: 12px 16px; border-bottom: 1px solid var(--adm-line); }
  .tp-table td { padding: 0; border: 0; }
  .tp-table td:first-child { grid-column: 1 / -1; }
  .tp-table td.empty-cell { grid-column: 1 / -1; padding: 20px 0; }
}
</style>
