<script setup lang="ts">
// Sản phẩm & giá (server PR-24): danh sách sản phẩm kèm khoảng giá, số gói, tồn key. Bấm một dòng ⇒ ngăn sửa
// sản phẩm/gói/giá. Giá do server quyết; web chỉ gửi và hiển thị lại kết quả server trả.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PaginationBar from '../components/PaginationBar.vue'
import { ApiError, catalogAdminApi, type AdminCategoryOption, type AdminProductRow, type Paged } from '../api'
import ProductEditor from './ProductEditor.vue'
import { dateTime, num, vnd } from './format'

const emit = defineEmits<{ (e: 'changed'): void }>()

const q = ref('')
const qApplied = ref('')
const categoryId = ref('')
const active = ref<'' | 'true' | 'false'>('')
const page = ref(1)
const pageSize = ref(20)
const data = ref<Paged<AdminProductRow> | null>(null)
const categories = ref<AdminCategoryOption[]>([])
const loading = ref(false)
const error = ref('')
/** undefined = đóng; null = tạo mới; string = sửa sản phẩm có id này. */
const editing = ref<string | null | undefined>(undefined)
let timer = 0
let seq = 0

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await catalogAdminApi.products({
      q: qApplied.value || undefined,
      categoryId: categoryId.value || undefined,
      active: active.value === '' ? undefined : active.value === 'true',
      page: page.value,
      pageSize: pageSize.value,
    })
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = e instanceof ApiError ? e.message : 'Không tải được danh sách sản phẩm.'
  } finally {
    if (my === seq) loading.value = false
  }
}

async function loadCategories() {
  try {
    categories.value = await catalogAdminApi.categories()
  } catch {
    /* bộ lọc danh mục chỉ là phụ; form sửa sẽ báo lỗi riêng nếu cần */
  }
}

onMounted(() => {
  load()
  loadCategories()
})
onBeforeUnmount(() => clearTimeout(timer))
watch(q, (value) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => (qApplied.value = value.trim()), 300)
})
watch([qApplied, categoryId, active, pageSize], () => {
  if (page.value !== 1) page.value = 1
  else load()
})
watch(page, load)

/** Danh mục con hiện dưới danh mục cha ("Phần mềm › Diệt virus"). */
const categoryOptions = computed(() => {
  const byId = new Map(categories.value.map((c) => [c.id, c]))
  return categories.value
    .map((c) => {
      const parent = c.parentId ? byId.get(c.parentId) : undefined
      return { id: c.id, label: `${parent ? `${parent.name} › ` : ''}${c.name}${c.isActive ? '' : ' (đang ẩn)'}` }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
})

const ACTIVE_CHIPS = [
  { value: '' as const, label: 'Tất cả' },
  { value: 'true' as const, label: 'Đang bán' },
  { value: 'false' as const, label: 'Đã ẩn' },
]

function priceRange(p: AdminProductRow) {
  if (p.minPriceVnd === null || p.maxPriceVnd === null) return '—'
  return p.minPriceVnd === p.maxPriceVnd ? vnd(p.minPriceVnd) : `${vnd(p.minPriceVnd)} – ${vnd(p.maxPriceVnd)}`
}

function onChanged() {
  load()
  emit('changed')
}

/** Vừa tạo sản phẩm ⇒ giữ ngăn mở ở chế độ sửa để thêm gói ngay. */
function onCreated(id: string) {
  editing.value = id
  onChanged()
}
</script>

<template>
  <section aria-labelledby="prod-title">
    <div class="panel-head">
      <div class="panel-intro">
        <h2 id="prod-title">Sản phẩm & giá</h2>
        <p>Thêm/sửa sản phẩm, gói bán và giá. Mọi thay đổi giá được ghi nhật ký; giá đổi hơn 50% phải xác nhận lại.</p>
      </div>
      <button type="button" class="btn-primary" @click="editing = null">+ Sản phẩm mới</button>
    </div>

    <div class="filter-row">
      <div class="chips" role="radiogroup" aria-label="Lọc theo trạng thái bán">
        <button v-for="c in ACTIVE_CHIPS" :key="c.value" type="button" role="radio" class="chip" :class="{ on: active === c.value }" :aria-checked="active === c.value" @click="active = c.value">
          {{ c.label }}
        </button>
      </div>
      <div class="right">
        <label class="select">
          <span class="sr-only">Lọc theo danh mục</span>
          <select v-model="categoryId">
            <option value="">Mọi danh mục</option>
            <option v-for="c in categoryOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
          </select>
        </label>
        <label class="search">
          <span class="sr-only">Tìm sản phẩm</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input v-model="q" type="search" placeholder="Tên, slug hoặc hãng" maxlength="100" />
        </label>
      </div>
    </div>
    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>

    <div class="adm-card flush" :class="{ refetch: loading && data }">
      <div class="table-scroll">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Sản phẩm</th>
              <th>Danh mục</th>
              <th class="num">Giá</th>
              <th class="num">Gói đang bán</th>
              <th class="num">Key sẵn</th>
              <th>Trạng thái</th>
              <th>Sửa lần cuối</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in data?.items ?? []" :key="p.id" class="clickable" tabindex="0" @click="editing = p.id" @keydown.enter="editing = p.id">
              <td>
                <span class="cell-title">{{ p.name }}</span>
                <span class="cell-sub mono">{{ p.slug }}<template v-if="p.brand"> · {{ p.brand }}</template></span>
              </td>
              <td>{{ p.categoryName }}</td>
              <td class="num strong">{{ priceRange(p) }}</td>
              <td class="num">{{ p.activeVariantCount }}/{{ p.variantCount }}</td>
              <td class="num">{{ num(p.availableKeys) }}</td>
              <td><span class="state" :class="p.isActive ? 'on' : 'off'">{{ p.isActive ? 'Đang bán' : 'Đã ẩn' }}</span></td>
              <td>{{ dateTime(p.updatedAt) }}</td>
            </tr>
            <tr v-if="data && data.items.length === 0"><td colspan="7" class="empty-cell">Không có sản phẩm nào khớp bộ lọc.</td></tr>
            <tr v-if="!data && loading"><td colspan="7" class="empty-cell">Đang tải…</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="data && data.total > 0" class="pager">
        <PaginationBar v-model:current-page="page" v-model:page-size="pageSize" :total-items="data.total" :page-size-options="[10, 20, 50]" item-label="sản phẩm" theme="light" />
      </div>
    </div>

    <ProductEditor
      v-if="editing !== undefined"
      :key="editing ?? 'new'"
      :product-id="editing"
      :categories="categories"
      @close="editing = undefined"
      @changed="onChanged"
      @created="onCreated"
      @deleted="editing = undefined; onChanged()"
    />
  </section>
</template>

<style scoped>
.panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.filter-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.right { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.select select { border: 1px solid var(--adm-line); border-radius: 999px; padding: 9px 14px; font: 14px var(--font-body); background: #fff; color: var(--adm-ink); max-width: 260px; }
.select select:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 1px; }
.pager { padding: 12px 16px; border-top: 1px solid var(--adm-line); }
.state { font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--adm-line); }
.state.on { color: var(--adm-good); border-color: color-mix(in srgb, var(--adm-good) 40%, #fff); }
.state.off { color: var(--adm-ink-3); background: var(--adm-canvas); }
</style>
