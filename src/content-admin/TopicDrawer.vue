<script setup lang="ts">
// Ngăn kéo tạo / sửa chủ đề (CT-UI) — dùng useModal (bẫy focus, Esc, chặn đóng khi đang lưu / có sửa đổi dở).
// Khi sửa: loại nội dung và slug cố định để không làm gãy URL cây chủ đề; danh sách chủ đề cha tự loại chính nó và con cháu (chống vòng).
import { computed, ref, watch } from 'vue'
import { ApiError, contentAdmin, type AdminTopic, type PostType, type TopicInput } from '../api'
import { useModal } from '../admin/useModal'
import { suggestSlug } from './blocks'
import { askConfirm } from './confirm'
import { TYPE_LABELS } from './meta'

const props = defineProps<{
  topic: AdminTopic | null
  defaultType: PostType
  defaultParentId?: string | null
  allTopics: AdminTopic[]
}>()

const emit = defineEmits<{
  saved: [topic: AdminTopic]
  deleted: [id: string]
  reloadConflict: []
  createChild: [parent: AdminTopic]
  close: []
}>()

const panel = ref<HTMLElement | null>(null)
const type = ref<PostType>(props.topic?.type ?? props.defaultType)
const name = ref(props.topic?.name ?? '')
const slug = ref(props.topic?.slug ?? '')
const slugTouched = ref(!!props.topic)
const parentId = ref<string | null>(props.topic ? props.topic.parentId : (props.defaultParentId ?? null))
const description = ref(props.topic?.description ?? '')
const sortOrder = ref<number>(props.topic?.sortOrder ?? 0)
const isActive = ref<boolean>(props.topic?.isActive ?? true)

const busy = ref(false)
const error = ref('')
const notice = ref('')
const conflict = ref(false)

const isNew = computed(() => !props.topic)

function snapshot() {
  return JSON.stringify({
    type: type.value,
    name: name.value.trim(),
    slug: slug.value.trim(),
    parentId: parentId.value,
    description: description.value.trim(),
    sortOrder: sortOrder.value,
    isActive: isActive.value,
  })
}

const initialSnapshot = ref(snapshot())
const isDirty = computed(() => snapshot() !== initialSnapshot.value)

watch(() => [props.topic, props.defaultType, props.defaultParentId] as const, () => {
  type.value = props.topic?.type ?? props.defaultType
  name.value = props.topic?.name ?? ''
  slug.value = props.topic?.slug ?? ''
  slugTouched.value = !!props.topic
  parentId.value = props.topic ? props.topic.parentId : (props.defaultParentId ?? null)
  description.value = props.topic?.description ?? ''
  sortOrder.value = props.topic?.sortOrder ?? 0
  isActive.value = props.topic?.isActive ?? true
  error.value = ''
  notice.value = ''
  conflict.value = false
  initialSnapshot.value = snapshot()
})

watch(name, (n) => {
  if (isNew.value && !slugTouched.value) slug.value = suggestSlug(n)
})

watch(type, () => {
  if (isNew.value) parentId.value = null
})

const { requestClose } = useModal(panel, {
  close: () => emit('close'),
  busy: () => busy.value,
  dirty: () => isDirty.value,
  discardMessage: 'Bỏ thay đổi chủ đề đang nhập và đóng?',
  onBlocked: () => (notice.value = 'Đang lưu, vui lòng đợi.'),
})

/** Tập ID bị cấm làm cha: chính chủ đề đang sửa và toàn bộ con cháu của nó. */
const forbiddenParentIds = computed(() => {
  const set = new Set<string>()
  if (!props.topic) return set
  const queue = [props.topic.id]
  while (queue.length) {
    const id = queue.shift()!
    set.add(id)
    for (const t of props.allTopics) {
      if (t.parentId === id && !set.has(t.id)) queue.push(t.id)
    }
  }
  return set
})

const parentOptions = computed(() => {
  const sameType = props.allTopics.filter((t) => t.type === type.value && !forbiddenParentIds.value.has(t.id))
  const byParent = new Map<string | null, AdminTopic[]>()
  for (const t of sameType) {
    const key = sameType.some((p) => p.id === t.parentId) ? t.parentId : null
    const list = byParent.get(key) ?? []
    list.push(t)
    byParent.set(key, list)
  }
  const out: { id: string; label: string }[] = []
  const walk = (pid: string | null, depth: number) => {
    const children = (byParent.get(pid) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'))
    for (const item of children) {
      const prefix = depth > 0 ? `${'— '.repeat(depth)}` : ''
      out.push({ id: item.id, label: `${prefix}${item.name}${item.isActive ? '' : ' (đang tắt)'}` })
      walk(item.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
})

const canSave = computed(() => !busy.value && name.value.trim().length > 0 && slug.value.trim().length > 0)

function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 409 && e.code === 'content.edit_conflict') {
      conflict.value = true
      return 'Chủ đề vừa được người khác sửa. Hãy tải lại danh sách mới nhất rồi sửa tiếp.'
    }
    if (e.status === 409 && e.code === 'content.topic_in_use') {
      return 'Chủ đề đang có chủ đề con hoặc bài viết — hãy chuyển chúng đi trước, hoặc bỏ chọn "Đang bật" để ẩn chủ đề thay vì xoá.'
    }
    const fields = Object.entries(e.problem?.errors ?? {}).map(([k, v]) => `${k}: ${v.join(' ')}`)
    return fields.length ? `${e.message} ${fields.join(' · ')}` : e.message
  }
  return 'Lỗi kết nối, vui lòng thử lại.'
}

async function save() {
  if (!canSave.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  conflict.value = false
  const payload: TopicInput = {
    type: type.value,
    slug: slug.value.trim(),
    name: name.value.trim(),
    description: description.value.trim() || null,
    parentId: parentId.value,
    sortOrder: Number.isFinite(sortOrder.value) ? sortOrder.value : 0,
    isActive: isActive.value,
  }
  try {
    const saved = props.topic
      ? await contentAdmin.updateTopic(props.topic.id, props.topic.version, payload)
      : await contentAdmin.createTopic(payload)
    initialSnapshot.value = snapshot()
    emit('saved', saved)
  } catch (e) {
    error.value = describeError(e)
  } finally {
    busy.value = false
  }
}

async function remove() {
  if (!props.topic || busy.value) return
  const ok = await askConfirm({
    title: 'Xoá chủ đề?',
    message: `Xoá chủ đề "${props.topic.name}"? Chủ đề còn bài viết hoặc chủ đề con sẽ được chặn xoá an toàn.`,
    confirmLabel: 'Xoá chủ đề',
    danger: true,
  })
  if (!ok) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await contentAdmin.deleteTopic(props.topic.id)
    emit('deleted', props.topic.id)
  } catch (e) {
    error.value = describeError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="ce-drawer-backdrop" @click.self="requestClose">
    <aside
      ref="panel"
      class="ce-drawer"
      role="dialog"
      aria-modal="true"
      :aria-label="isNew ? 'Tạo chủ đề mới' : `Sửa chủ đề ${topic!.name}`"
      tabindex="-1"
    >
      <header class="ce-drawer-head">
        <div>
          <span class="eyebrow-pill">{{ TYPE_LABELS[type] }}</span>
          <h2>{{ isNew ? 'Chủ đề mới' : topic!.name }}</h2>
        </div>
        <button type="button" class="ce-icon-btn" aria-label="Đóng" @click="requestClose">✕</button>
      </header>

      <p v-if="error" class="adm-alert td-msg" role="alert">
        <span>{{ error }}</span>
        <button v-if="conflict" type="button" class="btn-primary" @click="emit('reloadConflict')">Tải lại danh sách</button>
      </p>
      <p v-if="notice" class="adm-ok" role="status">{{ notice }}</p>

      <form class="td-card" @submit.prevent="save">
        <label v-if="isNew" class="ce-field">Loại nội dung
          <select v-model="type" class="ce-input">
            <option v-for="(label, key) in TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>

        <label class="ce-field">Tên chủ đề
          <input v-model="name" class="ce-input" maxlength="100" required placeholder="Ví dụ: Tư vấn triển khai" />
        </label>

        <label class="ce-field">Địa chỉ (slug)
          <input
            v-model="slug"
            class="ce-input mono"
            maxlength="150"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            :disabled="!isNew"
            required
            placeholder="tu-van-trien-khai"
            @input="slugTouched = true"
          />
          <small>{{ isNew ? 'Chữ thường không dấu, số và dấu gạch ngang; cố định sau khi tạo để giữ đường dẫn.' : 'Slug cố định để không làm gãy đường dẫn các bài thuộc chủ đề này.' }}</small>
        </label>

        <label class="ce-field">Chủ đề cha
          <select v-model="parentId" class="ce-input">
            <option :value="null">— Là chủ đề gốc (cấp 1) —</option>
            <option v-for="opt in parentOptions" :key="opt.id" :value="opt.id">{{ opt.label }}</option>
          </select>
        </label>

        <label class="ce-field">Mô tả ngắn <small>Tuỳ chọn, tối đa 500 ký tự.</small>
          <textarea v-model="description" class="ce-input" rows="3" maxlength="500" placeholder="Giới thiệu ngắn hiển thị trên trang danh mục…" />
        </label>

        <div class="td-row">
          <label class="ce-field">Thứ tự hiển thị
            <input v-model.number="sortOrder" class="ce-input" type="number" />
          </label>
          <label class="ce-check td-active">
            <input v-model="isActive" type="checkbox" />
            <span>Đang bật trên website</span>
          </label>
        </div>

        <div class="ce-toolbar-row td-actions">
          <button type="submit" class="btn-primary" :disabled="!canSave">{{ busy ? 'Đang lưu…' : (isNew ? 'Tạo chủ đề' : 'Lưu thay đổi') }}</button>
          <button v-if="!isNew" type="button" class="btn-outline" :disabled="busy" @click="emit('createChild', topic!)">+ Thêm chủ đề con</button>
          <button v-if="!isNew" type="button" class="btn-outline danger td-del" :disabled="busy" @click="remove">Xoá</button>
        </div>
      </form>
    </aside>
  </div>
</template>

<style scoped>
.td-card { display: grid; gap: 14px; padding: 18px; border: 1px solid var(--adm-line); border-radius: 20px; background: #fff; }
.td-row { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 14px; align-items: end; }
.td-active { padding-bottom: 10px; }
.td-actions { margin-top: 4px; }
.td-del { margin-left: auto; }
.td-msg { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.td-msg > span { flex: 1 1 240px; }
@media (max-width: 480px) {
  .td-row { grid-template-columns: 1fr; }
  .td-active { padding-bottom: 0; }
}
</style>
