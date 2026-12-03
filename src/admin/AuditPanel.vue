<script setup lang="ts">
// Nhật ký thao tác admin (server PR-23): ai làm gì, lúc nào, trước/sau ra sao. Chỉ đọc — server ghi nhật ký
// trong cùng transaction với thao tác nên không có thao tác nào "lọt" nhật ký.
import { computed, onMounted, ref, watch } from 'vue'
import PaginationBar from '../components/PaginationBar.vue'
import { adminApi, ApiError, AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, type AdminActionView, type Paged } from '../api'
import { changeLines } from './auditFormat'
import { dateTime } from './format'

const props = defineProps<{ initialEntityType?: string; initialEntityId?: string }>()

const entityType = ref(props.initialEntityType ?? '')
const entityId = ref(props.initialEntityId ?? '')
const action = ref('')
const page = ref(1)
const pageSize = ref(20)
const data = ref<Paged<AdminActionView> | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

const ENTITY_CHIPS = [{ value: '', label: 'Tất cả' }, ...Object.entries(AUDIT_ENTITY_LABELS).map(([value, label]) => ({ value, label }))]

/** Chỉ hiện các thao tác thuộc loại đối tượng đang chọn (vd. chọn "Gói" ⇒ chỉ variant.*). */
const actions = computed(() =>
  Object.entries(AUDIT_ACTION_LABELS)
    .filter(([key]) => !entityType.value || key.startsWith(`${entityType.value}.`))
    .map(([value, label]) => ({ value, label })),
)

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await adminApi.audit({
      entityType: entityType.value || undefined,
      entityId: entityId.value || undefined,
      action: action.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = e instanceof ApiError ? e.message : 'Không tải được nhật ký.'
  } finally {
    if (my === seq) loading.value = false
  }
}
onMounted(load)
watch(entityType, () => {
  // Đổi loại đối tượng ⇒ bỏ thao tác không còn thuộc loại đó và bỏ lọc theo một đối tượng cụ thể.
  if (action.value && !actions.value.some((a) => a.value === action.value)) action.value = ''
  entityId.value = ''
})
watch([entityType, entityId, action, pageSize], () => {
  if (page.value !== 1) page.value = 1
  else load()
})
watch(page, load)

const ENTITY_NAMES = AUDIT_ENTITY_LABELS
const label = (a: string) => AUDIT_ACTION_LABELS[a] ?? a
</script>

<template>
  <section aria-labelledby="audit-title">
    <div class="panel-intro">
      <h2 id="audit-title">Nhật ký quản trị</h2>
      <p>Mọi thao tác khoá tài khoản, sửa sản phẩm/giá, tải file đều được ghi lại kèm người làm và giá trị trước/sau.</p>
    </div>
    <div class="filter-row">
      <div class="chips" role="radiogroup" aria-label="Lọc theo loại đối tượng">
        <button v-for="c in ENTITY_CHIPS" :key="c.value" type="button" role="radio" class="chip" :class="{ on: entityType === c.value }" :aria-checked="entityType === c.value" @click="entityType = c.value">
          {{ c.label }}
        </button>
      </div>
      <label class="select">
        <span class="sr-only">Lọc theo thao tác</span>
        <select v-model="action">
          <option value="">Mọi thao tác</option>
          <option v-for="a in actions" :key="a.value" :value="a.value">{{ a.label }}</option>
        </select>
      </label>
    </div>
    <p v-if="entityId" class="scope">
      Đang xem nhật ký của một {{ (ENTITY_NAMES[entityType] ?? 'đối tượng').toLowerCase() }} cụ thể
      <span class="mono">({{ entityId.slice(0, 8) }}…)</span>
      <button type="button" class="btn-ghost small-btn" @click="entityId = ''">Xem tất cả</button>
    </p>
    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && data }">
      <div class="table-scroll">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Lúc</th>
              <th>Người làm</th>
              <th>Thao tác</th>
              <th>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in data?.items ?? []" :key="a.id">
              <td class="nowrap">{{ dateTime(a.createdAt) }}</td>
              <td>{{ a.actorName ?? 'Hệ thống' }}</td>
              <td>
                <span class="cell-title">{{ label(a.action) }}</span>
                <span class="cell-sub">{{ ENTITY_NAMES[a.entityType] ?? a.entityType }} · <span class="mono">{{ a.entityId.slice(0, 8) }}</span></span>
              </td>
              <td>
                <ul v-if="changeLines(a).length" class="changes">
                  <li v-for="(line, i) in changeLines(a)" :key="i">{{ line }}</li>
                </ul>
                <p v-if="a.reason" class="reason">Lý do: {{ a.reason }}</p>
              </td>
            </tr>
            <tr v-if="data && data.items.length === 0"><td colspan="4" class="empty-cell">Chưa có thao tác nào khớp bộ lọc.</td></tr>
            <tr v-if="!data && loading"><td colspan="4" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="data && data.total > 0" class="pager">
        <PaginationBar v-model:current-page="page" v-model:page-size="pageSize" :total-items="data.total" :page-size-options="[20, 50, 100]" item-label="thao tác" theme="light" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.filter-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.select select { border: 1px solid var(--adm-line); border-radius: 999px; padding: 9px 14px; font: 14px var(--font-body); background: #fff; color: var(--adm-ink); }
.select select:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 1px; }
.scope { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 12px; font-size: 14px; color: var(--adm-ink-2); }
.small-btn { padding: 6px 12px; font-size: 13px; }
.pager { padding: 12px 16px; border-top: 1px solid var(--adm-line); }
.nowrap { white-space: nowrap; }
.changes { margin: 0; padding: 0; list-style: none; display: grid; gap: 2px; font-size: 13px; }
.reason { margin: 4px 0 0; font-size: 13px; color: var(--adm-ink-2); }
</style>
