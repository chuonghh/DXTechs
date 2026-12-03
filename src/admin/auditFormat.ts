// Diễn giải before/after của nhật ký admin thành câu đọc được ("Giá: 990.000 ₫ → 1.090.000 ₫").
// Server chỉ ghi các trường thực sự đổi (Diff) nên danh sách thường ngắn. Trường lạ vẫn hiện bằng tên gốc.
import { DELIVERY_TYPE_LABELS, LICENSE_TYPE_LABELS, type AdminActionView } from '../api'
import { vnd } from './format'

const FIELD_LABELS: Record<string, string> = {
  priceVnd: 'Giá',
  compareAtPriceVnd: 'Giá gạch',
  name: 'Tên',
  sku: 'SKU',
  slug: 'Slug',
  termMonths: 'Thời hạn (tháng)',
  seats: 'Số người dùng',
  deliveryType: 'Cách giao',
  sortOrder: 'Thứ tự',
  isActive: 'Đang bán',
  status: 'Trạng thái',
  categoryId: 'Danh mục',
  shortDescription: 'Mô tả ngắn',
  description: 'Mô tả',
  brand: 'Hãng',
  licenseType: 'Loại bản quyền',
  platforms: 'Nền tảng',
  features: 'Tính năng',
  imageUrl: 'Ảnh',
  badge: 'Nhãn',
  variants: 'Số gói',
  defaultVariantId: 'Gói mặc định',
  productId: 'Sản phẩm',
  rowCount: 'Số dòng',
  filters: 'Bộ lọc',
}

const STATUS_WORDS: Record<string, string> = { active: 'hoạt động', locked: 'đã khoá', disabled: 'đã xoá dữ liệu' }

function show(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '(trống)'
  if ((key === 'priceVnd' || key === 'compareAtPriceVnd') && typeof value === 'number') return vnd(value)
  if (typeof value === 'boolean') return value ? 'có' : 'không'
  if (key === 'status' && typeof value === 'string') return STATUS_WORDS[value] ?? value
  if (key === 'deliveryType' && typeof value === 'string') return DELIVERY_TYPE_LABELS[value as keyof typeof DELIVERY_TYPE_LABELS] ?? value
  if (key === 'licenseType' && typeof value === 'string') return LICENSE_TYPE_LABELS[value as keyof typeof LICENSE_TYPE_LABELS] ?? value
  if ((key.endsWith('Id') || key === 'productId') && typeof value === 'string') return `${value.slice(0, 8)}…`
  if (Array.isArray(value)) return value.length ? value.join(', ') : '(trống)'
  if (typeof value === 'object') {
    const parts = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${k}=${String(v)}`)
    return parts.length ? parts.join(', ') : '(không lọc)'
  }
  const text = String(value)
  return text.length > 80 ? `${text.slice(0, 80)}…` : text
}

/** Mỗi trường một dòng. Có cả trước và sau ⇒ "A → B"; chỉ có một phía ⇒ "Trường: giá trị". */
export function changeLines(a: Pick<AdminActionView, 'before' | 'after'>): string[] {
  const before = a.before ?? {}
  const after = a.after ?? {}
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
  return keys.map((key) => {
    const label = FIELD_LABELS[key] ?? key
    const hasBefore = key in before
    const hasAfter = key in after
    if (hasBefore && hasAfter) return `${label}: ${show(key, before[key])} → ${show(key, after[key])}`
    return `${label}: ${show(key, hasAfter ? after[key] : before[key])}`
  })
}
