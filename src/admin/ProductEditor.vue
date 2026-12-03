<script setup lang="ts">
// Ngăn sửa một sản phẩm (server PR-24): thông tin sản phẩm, các gói bán và giá, lịch sử giá.
// - Khoá lạc quan: mọi lần sửa gửi kèm `version` đọc lúc mở; người lưu sau nhận 409 ⇒ tải lại bản mới nhất,
//   GIỮ nháp của người dùng trong `lostDraft` để họ chủ động áp lại (không âm thầm ghi đè thay đổi của người khác).
// - Giá đổi > 50 %: hỏi xác nhận TRƯỚC khi gửi (cùng công thức với server); nếu server vẫn trả 422
//   catalog.price_change_large (vd. giá cũ vừa đổi) thì hiện đúng hộp xác nhận đó rồi gửi lại với confirmLargeChange.
// - Server luôn kiểm tra lại toàn bộ; form chỉ kiểm tra sớm để báo lỗi nhanh.
import { computed, onMounted, reactive, ref } from 'vue'
import {
  ApiError,
  adminApi,
  catalogAdminApi,
  CATALOG_RULES,
  DELIVERY_TYPE_LABELS,
  isLargePriceChange,
  LICENSE_TYPE_LABELS,
  PLATFORM_LABELS,
  PLATFORMS,
  type AdminActionView,
  type AdminCategoryOption,
  type AdminProductDetail,
  type AdminVariantView,
  type DeliveryType,
  type LicenseType,
  type Platform,
  type ProductInput,
  type VariantInput,
} from '../api'
import { dateTime, num, vnd } from './format'
import { useModal } from './useModal'

const props = defineProps<{ productId: string | null; categories: AdminCategoryOption[] }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'changed'): void
  (e: 'created', id: string): void
  (e: 'deleted'): void
}>()

const isNew = computed(() => props.productId === null)
const detail = ref<AdminProductDetail | null>(null)
const loadError = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const fields = ref<Record<string, string>>({})
const panel = ref<HTMLElement | null>(null)

// ---------- Form sản phẩm ----------

interface ProductForm {
  categoryId: string
  slug: string
  name: string
  shortDescription: string
  description: string
  brand: string
  licenseType: LicenseType
  platforms: Platform[]
  featuresText: string
  imageUrl: string
  badge: string
}

const emptyProduct = (): ProductForm => ({
  categoryId: '',
  slug: '',
  name: '',
  shortDescription: '',
  description: '',
  brand: '',
  licenseType: 'subscription',
  platforms: [],
  featuresText: '',
  imageUrl: '',
  badge: '',
})

const form = reactive<ProductForm>(emptyProduct())
/** Ảnh chụp form lúc nạp — so để biết có thay đổi chưa lưu. */
let saved = JSON.stringify(emptyProduct())
/** Nháp bị "mất" do 409 — người dùng có thể áp lại. */
const lostDraft = ref<ProductForm | null>(null)

function fromDetail(d: AdminProductDetail): ProductForm {
  return {
    categoryId: d.categoryId,
    slug: d.slug,
    name: d.name,
    shortDescription: d.shortDescription ?? '',
    description: d.description ?? '',
    brand: d.brand ?? '',
    licenseType: d.licenseType,
    platforms: [...d.platforms],
    featuresText: d.features.join('\n'),
    imageUrl: d.imageUrl ?? '',
    badge: d.badge ?? '',
  }
}

function setForm(f: ProductForm) {
  Object.assign(form, { ...f, platforms: [...f.platforms] })
}

function applyDetail(d: AdminProductDetail, resetForm = true) {
  detail.value = d
  if (resetForm) {
    setForm(fromDetail(d))
    saved = JSON.stringify(fromDetail(d))
  }
}

const productDirty = computed(() => JSON.stringify(form) !== saved)

const blank = (s: string) => (s.trim() === '' ? null : s.trim())

function toInput(): ProductInput {
  return {
    categoryId: form.categoryId,
    slug: isNew.value ? blank(form.slug) : undefined,
    name: form.name.trim(),
    shortDescription: blank(form.shortDescription),
    description: blank(form.description),
    brand: blank(form.brand),
    licenseType: form.licenseType,
    platforms: form.platforms,
    features: form.featuresText
      .split('\n')
      .map((f) => f.trim())
      .filter(Boolean),
    imageUrl: blank(form.imageUrl),
    badge: blank(form.badge),
    version: detail.value?.version,
  }
}

/** Kiểm tra sớm vài lỗi hay gặp; còn lại để server trả về theo từng ô. */
function checkProduct(): Record<string, string> {
  const f: Record<string, string> = {}
  if (!form.categoryId) f.categoryId = 'Chọn danh mục.'
  if (!form.name.trim()) f.name = 'Nhập tên sản phẩm.'
  const img = form.imageUrl.trim()
  if (img && !CATALOG_RULES.imagePattern.test(img)) f.imageUrl = 'Ảnh phải là đường dẫn nội bộ /media/… hoặc /products/… (không dùng link ngoài).'
  return f
}

// ---------- Nạp dữ liệu ----------

async function load(resetForm = true) {
  if (!props.productId) return
  loadError.value = ''
  try {
    applyDetail(await catalogAdminApi.product(props.productId), resetForm)
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : 'Không tải được sản phẩm.'
  }
}
onMounted(() => load())

// ---------- Xử lý lỗi chung ----------

/** Lỗi theo ô của ValidationProblem: key server viết thường chữ đầu ("priceVnd"). */
function fieldErrors(e: ApiError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, messages] of Object.entries(e.problem?.errors ?? {})) {
    out[key.charAt(0).toLowerCase() + key.slice(1)] = messages.join(' ')
  }
  return out
}

function isConcurrency(e: ApiError) {
  return e.status === 409 && (e.code === 'catalog.product_changed' || e.code === 'catalog.variant_changed' || e.code === 'catalog.conflict')
}

/** Chạy một thao tác ghi; trả true nếu thành công. */
async function mutate(work: () => Promise<void>, onConflict?: () => void): Promise<boolean> {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  notice.value = ''
  fields.value = {}
  try {
    await work()
    return true
  } catch (e) {
    if (!(e instanceof ApiError)) {
      error.value = 'Không kết nối được máy chủ. Vui lòng thử lại.'
      return false
    }
    fields.value = fieldErrors(e)
    error.value = Object.keys(fields.value).length ? 'Vui lòng sửa các ô được đánh dấu.' : e.message
    if (isConcurrency(e)) {
      onConflict?.()
      await load(false)
    } else if (e.status === 404) {
      await load(false)
    }
    return false
  } finally {
    busy.value = false
  }
}

// ---------- Lưu sản phẩm ----------

async function saveProduct() {
  const early = checkProduct()
  if (Object.keys(early).length) {
    fields.value = early
    error.value = 'Vui lòng sửa các ô được đánh dấu.'
    return
  }
  const input = toInput()
  await mutate(
    async () => {
      if (isNew.value) {
        const created = await catalogAdminApi.createProduct(input)
        saved = JSON.stringify(fromDetail(created))
        setForm(fromDetail(created))
        busy.value = false
        emit('created', created.id)
        return
      }
      applyDetail(await catalogAdminApi.updateProduct(props.productId!, input))
      lostDraft.value = null
      notice.value = 'Đã lưu thông tin sản phẩm.'
      emit('changed')
    },
    () => {
      // Người khác vừa lưu trước ⇒ giữ nháp để người dùng chủ động áp lại sau khi xem bản mới.
      lostDraft.value = JSON.parse(JSON.stringify(form)) as ProductForm
      error.value = 'Sản phẩm vừa được người khác sửa. Form đã hiển thị bản mới nhất — nội dung bạn nhập CHƯA được lưu.'
    },
  )
  if (lostDraft.value && detail.value) {
    // load(false) chỉ cập nhật detail; nạp bản mới vào form để người dùng thấy đúng dữ liệu hiện tại.
    applyDetail(detail.value)
  }
}

function restoreDraft() {
  if (!lostDraft.value) return
  setForm(lostDraft.value)
  lostDraft.value = null
  notice.value = 'Đã áp lại nội dung bạn nhập lên bản mới nhất. Kiểm tra rồi bấm Lưu.'
}

async function toggleProduct() {
  const d = detail.value
  if (!d) return
  if (d.isActive && !window.confirm(`Ẩn "${d.name}" khỏi trang bán? Đơn đã tạo vẫn thanh toán được.`)) return
  const ok = await mutate(async () => applyDetail(await catalogAdminApi.setProductActive(d.id, !d.isActive), !productDirty.value))
  if (ok) {
    notice.value = d.isActive ? 'Đã ẩn sản phẩm khỏi trang bán.' : 'Sản phẩm đã hiện lại trên trang bán.'
    emit('changed')
  }
}

async function deleteProduct() {
  const d = detail.value
  if (!d) return
  if (!window.confirm(`Xoá "${d.name}" và mọi gói của nó?\nChỉ xoá được khi không còn key trong kho và không có đơn chờ thanh toán.`)) return
  const ok = await mutate(async () => catalogAdminApi.deleteProduct(d.id))
  if (ok) emit('deleted')
}

// ---------- Gói & giá ----------

interface VariantForm {
  /** null = thêm gói mới. */
  id: string | null
  sku: string
  name: string
  termMonths: string
  seats: string
  priceVnd: string
  compareAtPriceVnd: string
  deliveryType: DeliveryType
  sortOrder: string
  version?: number
  oldPrice?: number
}

const variant = ref<VariantForm | null>(null)
let variantSaved = ''
/** Đang chờ người dùng xác nhận đổi giá lớn. */
const confirmPrice = ref<{ from: number; to: number } | null>(null)

function openVariant(v?: AdminVariantView) {
  if (variantDirty.value && !window.confirm('Bỏ thay đổi ở gói đang sửa?')) return
  confirmPrice.value = null
  fields.value = {}
  error.value = ''
  variant.value = v
    ? {
        id: v.id,
        sku: v.sku,
        name: v.name,
        termMonths: v.termMonths === null ? '' : String(v.termMonths),
        seats: String(v.seats),
        priceVnd: String(v.priceVnd),
        compareAtPriceVnd: v.compareAtPriceVnd === null ? '' : String(v.compareAtPriceVnd),
        deliveryType: v.deliveryType,
        sortOrder: String(v.sortOrder),
        version: v.version,
        oldPrice: v.priceVnd,
      }
    : { id: null, sku: '', name: '', termMonths: '12', seats: '1', priceVnd: '', compareAtPriceVnd: '', deliveryType: 'license_key', sortOrder: '' }
  variantSaved = JSON.stringify(variant.value)
}

const variantDirty = computed(() => variant.value !== null && JSON.stringify(variant.value) !== variantSaved)

function closeVariant() {
  if (variantDirty.value && !window.confirm('Bỏ thay đổi ở gói đang sửa?')) return
  variant.value = null
  confirmPrice.value = null
}

// Ô số dùng type="text" + inputmode="numeric" (không phải type="number"): v-model trên type="number" tự đổi sang
// kiểu number (làm hỏng .trim()), và con lăn chuột có thể âm thầm đổi giá khi trỏ chuột nằm trên ô — rủi ro thật với ô giá.
// Bỏ dấu chấm/phẩy/khoảng trắng người dùng gõ kiểu "990.000".
const digits = (x: unknown) => String(x ?? '').replace(/[\s.,_]/g, '')
const intOrNull = (x: unknown) => (digits(x) === '' ? null : Number(digits(x)))

function variantInput(v: VariantForm, confirmLargeChange: boolean): VariantInput {
  return {
    sku: v.sku.trim().toUpperCase(),
    name: v.name.trim(),
    termMonths: intOrNull(v.termMonths),
    seats: intOrNull(v.seats) ?? 1,
    priceVnd: Number(digits(v.priceVnd)),
    compareAtPriceVnd: intOrNull(v.compareAtPriceVnd),
    deliveryType: v.deliveryType,
    sortOrder: intOrNull(v.sortOrder),
    version: v.version,
    confirmLargeChange,
  }
}

function checkVariant(v: VariantForm): Record<string, string> {
  const f: Record<string, string> = {}
  const sku = v.sku.trim().toUpperCase()
  if (!CATALOG_RULES.skuPattern.test(sku)) f.sku = 'SKU 3–40 ký tự: chữ IN HOA, số, dấu gạch ngang; không bắt đầu bằng "-".'
  if (!v.name.trim()) f.name = 'Nhập tên gói.'
  const price = intOrNull(v.priceVnd) ?? NaN
  if (!Number.isInteger(price) || price < CATALOG_RULES.minPriceVnd || price > CATALOG_RULES.maxPriceVnd) {
    f.priceVnd = `Giá là số nguyên ${num(CATALOG_RULES.minPriceVnd)}–${num(CATALOG_RULES.maxPriceVnd)} ₫.`
  }
  const compare = intOrNull(v.compareAtPriceVnd)
  if (compare !== null && (!Number.isInteger(compare) || compare <= price)) f.compareAtPriceVnd = 'Giá gạch phải lớn hơn giá bán (hoặc để trống).'
  const term = intOrNull(v.termMonths)
  if (term !== null && (!Number.isInteger(term) || term < 1 || term > CATALOG_RULES.maxTermMonths)) {
    f.termMonths = `Thời hạn 1–${CATALOG_RULES.maxTermMonths} tháng, để trống nếu vĩnh viễn.`
  }
  const seats = intOrNull(v.seats) ?? 1
  if (!Number.isInteger(seats) || seats < 1 || seats > CATALOG_RULES.maxSeats) f.seats = `Số người dùng 1–${num(CATALOG_RULES.maxSeats)}.`
  return f
}

async function saveVariant(confirmLargeChange = false) {
  const v = variant.value
  const d = detail.value
  if (!v || !d) return
  const early = checkVariant(v)
  if (Object.keys(early).length) {
    fields.value = early
    error.value = 'Vui lòng sửa các ô được đánh dấu.'
    return
  }
  const newPrice = Number(digits(v.priceVnd))
  // Hỏi trước khi gửi — tránh gõ thừa/thiếu một số 0 (990.000 ⇒ 9.900.000).
  if (!confirmLargeChange && v.id && v.oldPrice !== undefined && isLargePriceChange(v.oldPrice, newPrice)) {
    confirmPrice.value = { from: v.oldPrice, to: newPrice }
    return
  }
  // Cờ đặt bên trong closure — dùng object để TypeScript không "thu hẹp" kiểu sai sau await.
  const outcome = { needConfirm: false, conflict: false }
  const ok = await mutate(
    async () => {
      try {
        const res = v.id
          ? await catalogAdminApi.updateVariant(v.id, variantInput(v, confirmLargeChange))
          : await catalogAdminApi.createVariant(d.id, variantInput(v, false))
        applyDetail(res, !productDirty.value)
      } catch (e) {
        if (e instanceof ApiError && e.code === 'catalog.price_change_large') outcome.needConfirm = true
        throw e
      }
    },
    () => (outcome.conflict = true),
  )
  if (outcome.needConfirm) {
    // Server vẫn coi là đổi giá lớn (giá cũ trên server khác giá form biết) ⇒ hỏi lại rồi gửi kèm xác nhận.
    error.value = ''
    confirmPrice.value = { from: v.oldPrice ?? newPrice, to: newPrice }
    return
  }
  if (outcome.conflict && v.id) {
    // Người khác vừa sửa gói này: lấy version + giá hiện tại từ bản mới, GIỮ những gì người dùng đang nhập.
    const fresh = detail.value?.variants.find((x) => x.id === v.id)
    if (fresh && variant.value?.id === v.id) {
      variant.value.version = fresh.version
      variant.value.oldPrice = fresh.priceVnd
      error.value = `Gói ${fresh.sku} vừa được người khác sửa (giá hiện tại ${vnd(fresh.priceVnd)}). Kiểm tra lại các ô rồi bấm Lưu để ghi đè.`
    } else if (!fresh) {
      variant.value = null
      error.value = 'Gói này vừa bị xoá bởi người khác.'
    }
    return
  }
  if (ok) {
    notice.value = v.id ? (v.oldPrice !== newPrice ? `Đã đổi giá ${v.sku}: ${vnd(v.oldPrice ?? 0)} → ${vnd(newPrice)}.` : `Đã lưu gói ${v.sku}.`) : `Đã thêm gói ${v.sku.toUpperCase()}.`
    variant.value = null
    confirmPrice.value = null
    if (v.id && historyFor.value === v.id) await loadHistory(v.id)
    emit('changed')
  }
}

const priceChangePct = computed(() => {
  const c = confirmPrice.value
  if (!c || c.from <= 0) return ''
  const p = ((c.to - c.from) / c.from) * 100
  return `${p > 0 ? '+' : ''}${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(p)}%`
})

async function variantAction(v: AdminVariantView, kind: 'default' | 'activate' | 'deactivate' | 'delete') {
  if (kind === 'deactivate' && !window.confirm(`Ngừng bán gói ${v.sku}? Khách không thêm được vào giỏ; đơn đã tạo vẫn thanh toán được.`)) return
  if (kind === 'delete' && !window.confirm(`Xoá gói ${v.sku}?\nChỉ xoá được khi gói không còn key trong kho và không có đơn chờ thanh toán.`)) return
  const ok = await mutate(async () => {
    const res =
      kind === 'default'
        ? await catalogAdminApi.setDefaultVariant(v.id)
        : kind === 'delete'
          ? await catalogAdminApi.deleteVariant(v.id)
          : await catalogAdminApi.setVariantActive(v.id, kind === 'activate')
    applyDetail(res, !productDirty.value)
  })
  if (ok) {
    notice.value = {
      default: `Gói ${v.sku} là gói hiển thị mặc định.`,
      activate: `Đã mở bán gói ${v.sku}.`,
      deactivate: `Đã ngừng bán gói ${v.sku}.`,
      delete: `Đã xoá gói ${v.sku}.`,
    }[kind]
    if (variant.value?.id === v.id) variant.value = null
    emit('changed')
  }
}

// ---------- Lịch sử giá ----------

const historyFor = ref<string | null>(null)
const history = ref<AdminActionView[]>([])
const historyError = ref('')

async function loadHistory(variantId: string) {
  historyError.value = ''
  try {
    history.value = (await adminApi.priceHistory(variantId)).items
  } catch (e) {
    historyError.value = e instanceof ApiError ? e.message : 'Không tải được lịch sử giá.'
  }
}

async function toggleHistory(v: AdminVariantView) {
  if (historyFor.value === v.id) {
    historyFor.value = null
    return
  }
  historyFor.value = v.id
  history.value = []
  await loadHistory(v.id)
}

const price = (x: unknown) => (typeof x === 'number' ? vnd(x) : '—')

// ---------- Đóng ngăn ----------

const { requestClose } = useModal(panel, {
  close: () => emit('close'),
  busy: () => busy.value,
  dirty: () => productDirty.value || variantDirty.value,
  discardMessage: 'Có thay đổi chưa lưu. Đóng và bỏ các thay đổi này?',
  onBlocked: () => (notice.value = 'Đang lưu, vui lòng đợi xong rồi đóng.'),
})

function togglePlatform(p: Platform) {
  form.platforms = form.platforms.includes(p) ? form.platforms.filter((x) => x !== p) : [...form.platforms, p]
}

const categoryOptions = computed(() => {
  const byId = new Map(props.categories.map((c) => [c.id, c]))
  return props.categories
    .map((c) => {
      const parent = c.parentId ? byId.get(c.parentId) : undefined
      return { id: c.id, label: `${parent ? `${parent.name} › ` : ''}${c.name}${c.isActive ? '' : ' (đang ẩn)'}` }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
})
const title = computed(() => (isNew.value ? 'Sản phẩm mới' : (detail.value?.name ?? 'Đang tải…')))
const termText = (m: number | null) => (m === null ? 'Vĩnh viễn' : m % 12 === 0 ? `${m / 12} năm` : `${m} tháng`)
</script>

<template>
  <div class="drawer-backdrop" @click.self="requestClose">
    <aside ref="panel" class="drawer" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
      <header class="drawer-head">
        <div>
          <span class="eyebrow-pill">{{ isNew ? 'Tạo sản phẩm' : 'Sản phẩm' }}</span>
          <h2>{{ title }}</h2>
          <p v-if="detail" class="muted small mono">{{ detail.slug }} · sửa {{ dateTime(detail.updatedAt) }}</p>
        </div>
        <button type="button" class="icon-btn" aria-label="Đóng" @click="requestClose">✕</button>
      </header>

      <p v-if="loadError" class="adm-alert" role="alert">{{ loadError }}</p>
      <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
      <div v-if="lostDraft" class="draft-box">
        <span>Muốn giữ nội dung bạn vừa nhập? Nó sẽ được áp lên bản mới nhất (ghi đè các ô tương ứng).</span>
        <button type="button" class="chip-btn" @click="restoreDraft">Dùng lại nội dung tôi nhập</button>
      </div>
      <p v-if="notice" class="adm-ok" role="status">{{ notice }}</p>

      <div v-if="!isNew && !detail && !loadError" class="muted">Đang tải…</div>

      <template v-if="isNew || detail">
        <!-- Trạng thái + thao tác sản phẩm -->
        <section v-if="detail" class="p-actions" aria-label="Thao tác sản phẩm">
          <span class="state" :class="detail.isActive ? 'on' : 'off'">{{ detail.isActive ? 'Đang bán' : 'Đã ẩn khỏi trang bán' }}</span>
          <button type="button" class="chip-btn" :disabled="busy" @click="toggleProduct">{{ detail.isActive ? 'Ẩn sản phẩm' : 'Hiện lại' }}</button>
          <button type="button" class="chip-btn danger-text" :disabled="busy" @click="deleteProduct">Xoá</button>
        </section>

        <!-- Form sản phẩm -->
        <form class="card-form" novalidate @submit.prevent="saveProduct">
          <h3 class="d-h">Thông tin sản phẩm</h3>
          <div class="grid2">
            <label class="field wide">
              <span>Tên sản phẩm *</span>
              <input v-model="form.name" maxlength="200" :aria-invalid="!!fields.name" required />
              <small v-if="fields.name" class="err">{{ fields.name }}</small>
            </label>
            <label v-if="isNew" class="field wide">
              <span>Slug (đường dẫn) — để trống sẽ tự sinh từ tên</span>
              <input v-model="form.slug" maxlength="100" placeholder="vd. kaspersky-plus" :aria-invalid="!!fields.slug" />
              <small v-if="fields.slug" class="err">{{ fields.slug }}</small>
            </label>
            <label class="field">
              <span>Danh mục *</span>
              <select v-model="form.categoryId" :aria-invalid="!!fields.categoryId">
                <option value="" disabled>Chọn danh mục</option>
                <option v-for="c in categoryOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
              </select>
              <small v-if="fields.categoryId" class="err">{{ fields.categoryId }}</small>
            </label>
            <label class="field">
              <span>Loại bản quyền</span>
              <select v-model="form.licenseType">
                <option v-for="(label, key) in LICENSE_TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
              </select>
            </label>
            <label class="field">
              <span>Hãng</span>
              <input v-model="form.brand" maxlength="100" :aria-invalid="!!fields.brand" />
              <small v-if="fields.brand" class="err">{{ fields.brand }}</small>
            </label>
            <label class="field">
              <span>Nhãn (vd. "Bán chạy")</span>
              <input v-model="form.badge" maxlength="40" :aria-invalid="!!fields.badge" />
              <small v-if="fields.badge" class="err">{{ fields.badge }}</small>
            </label>
          </div>
          <fieldset class="field">
            <legend>Nền tảng</legend>
            <div class="platforms">
              <label v-for="p in PLATFORMS" :key="p" class="check-chip" :class="{ on: form.platforms.includes(p) }">
                <input type="checkbox" :checked="form.platforms.includes(p)" @change="togglePlatform(p)" />
                {{ PLATFORM_LABELS[p] }}
              </label>
            </div>
            <small v-if="fields.platforms" class="err">{{ fields.platforms }}</small>
          </fieldset>
          <label class="field">
            <span>Mô tả ngắn</span>
            <textarea v-model="form.shortDescription" rows="2" maxlength="500" :aria-invalid="!!fields.shortDescription"></textarea>
            <small v-if="fields.shortDescription" class="err">{{ fields.shortDescription }}</small>
          </label>
          <label class="field">
            <span>Mô tả chi tiết</span>
            <textarea v-model="form.description" rows="4" maxlength="20000" :aria-invalid="!!fields.description"></textarea>
            <small v-if="fields.description" class="err">{{ fields.description }}</small>
          </label>
          <label class="field">
            <span>Tính năng — mỗi dòng một ý (tối đa 30 dòng)</span>
            <textarea v-model="form.featuresText" rows="4" :aria-invalid="!!fields.features"></textarea>
            <small v-if="fields.features" class="err">{{ fields.features }}</small>
          </label>
          <label class="field">
            <span>Ảnh — đường dẫn nội bộ /media/… hoặc /products/…</span>
            <input v-model="form.imageUrl" maxlength="300" placeholder="/products/kaspersky-plus.webp" :aria-invalid="!!fields.imageUrl" />
            <small v-if="fields.imageUrl" class="err">{{ fields.imageUrl }}</small>
          </label>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="busy || (!isNew && !productDirty)">
              {{ busy ? 'Đang lưu…' : isNew ? 'Tạo sản phẩm' : 'Lưu thông tin' }}
            </button>
            <span v-if="!isNew && productDirty" class="muted small">Có thay đổi chưa lưu</span>
            <span v-if="isNew" class="muted small">Tạo xong sẽ thêm gói và giá ngay bên dưới.</span>
          </div>
        </form>

        <!-- Gói & giá -->
        <section v-if="detail" aria-labelledby="var-title">
          <div class="var-head">
            <h3 id="var-title" class="d-h">Gói bán & giá</h3>
            <button type="button" class="chip-btn" :disabled="busy" @click="openVariant()">+ Thêm gói</button>
          </div>
          <p v-if="detail.variants.length === 0" class="muted small">Chưa có gói nào — sản phẩm chưa bán được cho tới khi có ít nhất một gói đang bán.</p>
          <ul class="variants">
            <li v-for="v in detail.variants" :key="v.id" :class="{ off: !v.isActive }">
              <div class="v-main">
                <div>
                  <strong>{{ v.name }}</strong>
                  <span v-if="v.isDefault" class="tag">Mặc định</span>
                  <span v-if="!v.isActive" class="tag muted-tag">Ngừng bán</span>
                  <br />
                  <span class="muted small"><span class="mono">{{ v.sku }}</span> · {{ termText(v.termMonths) }} · {{ v.seats }} người dùng · {{ DELIVERY_TYPE_LABELS[v.deliveryType] }}</span>
                </div>
                <div class="v-price">
                  <strong>{{ vnd(v.priceVnd) }}</strong>
                  <s v-if="v.compareAtPriceVnd" class="muted small">{{ vnd(v.compareAtPriceVnd) }}</s>
                  <span class="muted small">{{ v.deliveryType === 'license_key' ? `${num(v.availableKeys)} key sẵn` : 'giao tay' }}</span>
                </div>
              </div>
              <div class="v-actions">
                <button type="button" class="chip-btn" :disabled="busy" @click="openVariant(v)">Sửa / đổi giá</button>
                <button v-if="!v.isDefault && v.isActive" type="button" class="chip-btn" :disabled="busy" @click="variantAction(v, 'default')">Đặt mặc định</button>
                <button v-if="v.isActive" type="button" class="chip-btn" :disabled="busy" @click="variantAction(v, 'deactivate')">Ngừng bán</button>
                <button v-else type="button" class="chip-btn" :disabled="busy" @click="variantAction(v, 'activate')">Mở bán</button>
                <button type="button" class="chip-btn" :aria-expanded="historyFor === v.id" @click="toggleHistory(v)">Lịch sử giá</button>
                <button type="button" class="chip-btn danger-text" :disabled="busy" @click="variantAction(v, 'delete')">Xoá</button>
              </div>
              <div v-if="historyFor === v.id" class="history">
                <p v-if="historyError" class="adm-alert" role="alert">{{ historyError }}</p>
                <p v-else-if="history.length === 0" class="muted small">Chưa đổi giá lần nào.</p>
                <ol v-else>
                  <li v-for="h in history" :key="h.id">
                    <span class="muted small">{{ dateTime(h.createdAt) }} · {{ h.actorName ?? 'Hệ thống' }}</span>
                    <span>{{ price(h.before?.priceVnd) }} → <strong>{{ price(h.after?.priceVnd) }}</strong></span>
                    <span v-if="h.before?.compareAtPriceVnd !== h.after?.compareAtPriceVnd" class="muted small">
                      giá gạch {{ price(h.before?.compareAtPriceVnd) }} → {{ price(h.after?.compareAtPriceVnd) }}
                    </span>
                  </li>
                </ol>
              </div>
            </li>
          </ul>

          <!-- Form thêm / sửa gói -->
          <form v-if="variant" class="card-form v-form" novalidate @submit.prevent="saveVariant()">
            <h3 class="d-h">{{ variant.id ? `Sửa gói ${variant.sku}` : 'Thêm gói mới' }}</h3>
            <div class="grid2">
              <label class="field">
                <span>SKU *</span>
                <input v-model="variant.sku" class="mono" maxlength="40" placeholder="KAS-PLUS-1Y-1PC" :aria-invalid="!!fields.sku" @blur="variant.sku = variant.sku.toUpperCase()" />
                <small v-if="fields.sku" class="err">{{ fields.sku }}</small>
              </label>
              <label class="field">
                <span>Tên gói *</span>
                <input v-model="variant.name" maxlength="200" placeholder="1 năm · 1 máy" :aria-invalid="!!fields.name" />
                <small v-if="fields.name" class="err">{{ fields.name }}</small>
              </label>
              <label class="field">
                <span>Giá bán (₫) *</span>
                <input v-model="variant.priceVnd" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" :aria-invalid="!!fields.priceVnd" />
                <small v-if="fields.priceVnd" class="err">{{ fields.priceVnd }}</small>
                <small v-else-if="Number(digits(variant.priceVnd)) > 0" class="muted">= {{ vnd(Number(digits(variant.priceVnd))) }}<template v-if="variant.oldPrice !== undefined && Number(digits(variant.priceVnd)) !== variant.oldPrice"> (đang là {{ vnd(variant.oldPrice) }})</template></small>
              </label>
              <label class="field">
                <span>Giá gạch (₫) — để trống nếu không giảm giá</span>
                <input v-model="variant.compareAtPriceVnd" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" :aria-invalid="!!fields.compareAtPriceVnd" />
                <small v-if="fields.compareAtPriceVnd" class="err">{{ fields.compareAtPriceVnd }}</small>
                <small v-else-if="Number(digits(variant.compareAtPriceVnd)) > 0" class="muted">= {{ vnd(Number(digits(variant.compareAtPriceVnd))) }}</small>
              </label>
              <label class="field">
                <span>Thời hạn (tháng) — để trống nếu vĩnh viễn</span>
                <input v-model="variant.termMonths" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" :aria-invalid="!!fields.termMonths" />
                <small v-if="fields.termMonths" class="err">{{ fields.termMonths }}</small>
              </label>
              <label class="field">
                <span>Số người dùng / thiết bị</span>
                <input v-model="variant.seats" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" :aria-invalid="!!fields.seats" />
                <small v-if="fields.seats" class="err">{{ fields.seats }}</small>
              </label>
              <label class="field">
                <span>Cách giao</span>
                <select v-model="variant.deliveryType" :aria-invalid="!!fields.deliveryType">
                  <option v-for="(label, key) in DELIVERY_TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
                </select>
                <small v-if="fields.deliveryType" class="err">{{ fields.deliveryType }}</small>
              </label>
              <label class="field">
                <span>Thứ tự hiển thị — để trống sẽ xếp cuối</span>
                <input v-model="variant.sortOrder" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" :aria-invalid="!!fields.sortOrder" />
                <small v-if="fields.sortOrder" class="err">{{ fields.sortOrder }}</small>
              </label>
            </div>

            <div v-if="confirmPrice" class="confirm-box" role="alertdialog" aria-labelledby="cp-title" aria-describedby="cp-desc">
              <strong id="cp-title">Xác nhận đổi giá lớn</strong>
              <p id="cp-desc">
                Giá đổi từ <strong>{{ vnd(confirmPrice.from) }}</strong> sang <strong>{{ vnd(confirmPrice.to) }}</strong> ({{ priceChangePct }}).
                Kiểm tra lại số 0 trước khi xác nhận — khách sẽ thấy giá mới ngay.
              </p>
              <div class="form-actions">
                <button type="button" class="btn-primary danger" :disabled="busy" @click="saveVariant(true)">{{ busy ? 'Đang lưu…' : 'Đúng, đổi giá' }}</button>
                <button type="button" class="btn-ghost" :disabled="busy" @click="confirmPrice = null">Sửa lại</button>
              </div>
            </div>

            <div v-else class="form-actions">
              <button type="submit" class="btn-primary" :disabled="busy || (!!variant.id && !variantDirty)">{{ busy ? 'Đang lưu…' : variant.id ? 'Lưu gói' : 'Thêm gói' }}</button>
              <button type="button" class="btn-ghost" :disabled="busy" @click="closeVariant">Thôi</button>
            </div>
          </form>
        </section>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.drawer-backdrop { position: fixed; inset: 0; z-index: 1200; background: rgba(11, 26, 56, .38); display: flex; justify-content: flex-end; animation: fade .2s ease both; }
.drawer { width: min(720px, 100%); height: 100%; overflow-y: auto; background: var(--adm-canvas); padding: 24px; display: grid; gap: 18px; align-content: start; box-shadow: -20px 0 50px rgba(11, 26, 56, .2); animation: slide .28s cubic-bezier(.2,.8,.2,1) both; outline: none; box-sizing: border-box; }
.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.drawer-head h2 { margin: 8px 0 2px; font: 800 24px var(--font-heading); color: var(--adm-ink); }
.icon-btn { width: 36px; height: 36px; flex: none; border-radius: 50%; border: 1px solid var(--adm-line); background: #fff; cursor: pointer; }
.icon-btn:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.p-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.state { font-size: 13px; font-weight: 600; padding: 4px 12px; border-radius: 999px; border: 1px solid var(--adm-line); background: #fff; }
.state.on { color: var(--adm-good); }
.state.off { color: var(--adm-ink-3); }
.card-form { background: #fff; border: 1px solid var(--adm-line); border-radius: 18px; padding: 18px; display: grid; gap: 12px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.wide { grid-column: 1 / -1; }
.field { display: grid; gap: 4px; margin: 0; padding: 0; border: 0; min-width: 0; }
.field > span, .field > legend { font-size: 13px; font-weight: 600; color: var(--adm-ink-2); padding: 0; }
.field input, .field select, .field textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--adm-line); border-radius: 12px; padding: 9px 12px; font: 14px var(--font-body); color: var(--adm-ink); background: #fff; }
.field textarea { resize: vertical; }
.field :is(input, select, textarea):focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 1px; }
.field :is(input, select, textarea)[aria-invalid='true'] { border-color: var(--adm-critical); }
.err { color: var(--adm-critical); font-size: 12px; }
.platforms { display: flex; flex-wrap: wrap; gap: 6px; }
.check-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--adm-line); border-radius: 999px; font-size: 13px; cursor: pointer; background: #fff; }
.check-chip.on { border-color: var(--adm-accent); background: var(--adm-accent-wash); }
.check-chip:focus-within { outline: 2px solid var(--adm-accent); outline-offset: 1px; }
.form-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.d-h { margin: 0; font: 700 16px var(--font-heading); color: var(--adm-ink); }
.var-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.variants { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 10px; }
.variants > li { background: #fff; border: 1px solid var(--adm-line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 10px; }
.variants > li.off { background: color-mix(in srgb, var(--adm-canvas) 60%, #fff); }
.v-main { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--adm-ink); }
.v-price { display: grid; justify-items: end; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.v-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.v-actions .chip-btn { padding: 5px 10px; font-size: 12px; }
.tag { display: inline-block; margin-left: 6px; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: var(--adm-navy); color: #fff; vertical-align: middle; }
.muted-tag { background: var(--adm-canvas); color: var(--adm-ink-3); border: 1px solid var(--adm-line); }
.history { border-top: 1px dashed var(--adm-line); padding-top: 8px; }
.history ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; font-size: 14px; }
.history li { display: grid; gap: 1px; }
.confirm-box { border: 1px solid var(--adm-critical); background: color-mix(in srgb, var(--adm-critical) 6%, #fff); border-radius: 14px; padding: 12px 14px; display: grid; gap: 8px; }
.confirm-box p { margin: 0; font-size: 14px; color: var(--adm-ink); }
.draft-box { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; padding: 10px 14px; border-radius: 12px; background: var(--adm-accent-wash); font-size: 13px; color: var(--adm-ink); }
.danger-text { color: var(--adm-critical); }
.muted { color: var(--adm-ink-3); }
.small { font-size: 12px; }
@keyframes slide { from { transform: translateX(40px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } .v-main { flex-direction: column; } .v-price { justify-items: start; text-align: left; } }
@media (prefers-reduced-motion: reduce) { .drawer, .drawer-backdrop { animation: none; } }
</style>
