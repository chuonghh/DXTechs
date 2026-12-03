// API quản trị bán hàng (server PR-22, Phase 4). Chỉ admin — server kiểm tra lại quyền trong DB ở mọi lần gọi.
// Mọi số tiền là VND nguyên (bigint ở server). Ngày của biểu đồ theo giờ Việt Nam.
import { api, apiDownload, apiRequestWithHeaders, type DownloadedFile } from './client'
import type { LicenseType, Platform } from './catalog'
import type { OrderStatus } from './orders'

export interface SalesKpis {
  revenueVnd: number
  paidOrders: number
  averageOrderVnd: number
  buyers: number
  refundedVnd: number
  refundedOrders: number
}

export interface DailySales {
  /** yyyy-MM-dd (giờ VN). */
  date: string
  revenueVnd: number
  orders: number
}

export interface SalesOverview {
  days: number
  from: string
  to: string
  current: SalesKpis
  previous: SalesKpis
  daily: DailySales[]
  statuses: { status: OrderStatus; count: number }[]
  topProducts: { productName: string; quantity: number; revenueVnd: number }[]
  pendingNow: number
  paidAwaitingDelivery: number
  unresolvedPayments: number
  newCustomers: number
  generatedAt: string
}

export interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface AdminOrderSummary {
  code: string
  status: OrderStatus
  customerName: string
  customerEmail: string
  totalVnd: number
  itemCount: number
  createdAt: string
  paidAt: string | null
}

export type KeyStatus = 'available' | 'reserved' | 'delivered' | 'revoked'

export interface AdminOrderLine {
  id: string
  productName: string
  variantName: string
  sku: string
  deliveryType: string
  unitPriceVnd: number
  quantity: number
  lineTotalVnd: number
  fulfilledAt: string | null
  /** Chỉ 4 ký tự cuối — admin không bao giờ thấy key rõ. */
  keys: { hint: string; status: KeyStatus }[]
}

export interface PaymentRecord {
  id: string
  provider: string
  amountVnd: number
  matchStatus: string
  bankReference: string | null
  paidAt: string
  resolvedAt: string | null
  resolutionNote: string | null
}

export interface AdminOrderDetail {
  code: string
  status: OrderStatus
  customerId: string
  customerName: string
  customerEmail: string
  vatInfo: { companyName?: string; taxCode?: string; address?: string; email?: string } | null
  subtotalVnd: number
  discountVnd: number
  totalVnd: number
  createdAt: string
  expiresAt: string
  paidAt: string | null
  fulfilledAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  refundedAt: string | null
  note: string | null
  lines: AdminOrderLine[]
  timeline: { fromStatus: string | null; toStatus: OrderStatus; actorType: string; actorUserId: string | null; reason: string | null; at: string }[]
  payments: PaymentRecord[]
  actions: { canCancel: boolean; canRefund: boolean; canFulfill: boolean }
}

export interface UnresolvedPayment {
  id: string
  provider: string
  providerTxnId: string
  bankReference: string | null
  transferContent: string
  amountVnd: number
  matchStatus: string
  orderId: string | null
  paidAt: string
  createdAt: string
}

export interface StockLevel {
  variantId: string
  sku: string
  productName: string
  variantName: string
  isActive: boolean
  available: number
  reserved: number
  delivered: number
  revoked: number
  lastImportAt: string | null
}

export interface ImportBatchView {
  id: string
  sku: string
  productName: string
  variantName: string
  source: 'cli' | 'admin'
  fileName: string
  totalRows: number
  insertedRows: number
  duplicateRows: number
  invalidRows: number
  note: string | null
  createdAt: string
}

export interface ImportKeysResult {
  sku: string
  total: number
  inserted: number
  duplicates: number
  invalid: number
  invalidLines: number[]
  dryRun: boolean
  batchId: string | null
}

export interface AdminCustomer {
  id: string
  email: string
  fullName: string
  role: 'customer' | 'editor' | 'admin'
  status: 'active' | 'locked' | 'disabled'
  companyName: string | null
  createdAt: string
  lastLoginAt: string | null
  paidOrders: number
  spentVnd: number
  lastOrderAt: string | null
}

/** Kết quả khoá/mở khoá — chỉ thông tin tài khoản, không kèm số đơn/chi tiêu như AdminCustomer. */
export type UserDirectoryEntry = Pick<AdminCustomer, 'id' | 'email' | 'fullName' | 'role' | 'status' | 'companyName' | 'createdAt' | 'lastLoginAt'>

export const MATCH_STATUS_LABELS: Record<string, string> = {
  matched: 'Khớp đơn',
  underpaid: 'Chuyển thiếu',
  overpaid: 'Chuyển thừa',
  no_order_code: 'Không có mã đơn',
  unknown_order: 'Mã đơn không tồn tại',
  order_not_payable: 'Đơn không nhận tiền',
  late_no_stock: 'Đến muộn, hết key',
}

// ---------- Sản phẩm & giá (server PR-24) ----------

export type DeliveryType = 'license_key' | 'account' | 'manual'
export const PLATFORMS: readonly Platform[] = ['windows', 'macos', 'linux', 'ios', 'android', 'web']

export const LICENSE_TYPE_LABELS: Record<LicenseType, string> = {
  perpetual: 'Vĩnh viễn',
  subscription: 'Thuê bao',
  service: 'Dịch vụ',
}
export const DELIVERY_TYPE_LABELS: Record<DeliveryType, string> = {
  license_key: 'License key (tự động)',
  account: 'Tài khoản (giao tay)',
  manual: 'Thủ công (giao tay)',
}
export const PLATFORM_LABELS: Record<Platform, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
}

/** Khớp CatalogRules ở server — kiểm tra sớm trên form; server vẫn là nơi quyết định. */
export const CATALOG_RULES = {
  skuPattern: /^[A-Z0-9][A-Z0-9-]{2,39}$/,
  minPriceVnd: 1_000,
  maxPriceVnd: 1_000_000_000,
  maxTermMonths: 120,
  maxSeats: 10_000,
  imagePattern: /^\/(media|products)\/[A-Za-z0-9][A-Za-z0-9_-]*(\.[A-Za-z0-9]+)?$/,
} as const

export interface AdminCategoryOption {
  id: string
  parentId: string | null
  slug: string
  name: string
  isActive: boolean
}

export interface AdminProductRow {
  id: string
  slug: string
  name: string
  categoryId: string
  categoryName: string
  brand: string | null
  isActive: boolean
  variantCount: number
  activeVariantCount: number
  minPriceVnd: number | null
  maxPriceVnd: number | null
  availableKeys: number
  updatedAt: string
}

export interface AdminVariantView {
  id: string
  sku: string
  name: string
  termMonths: number | null
  seats: number
  priceVnd: number
  compareAtPriceVnd: number | null
  deliveryType: DeliveryType
  isDefault: boolean
  sortOrder: number
  isActive: boolean
  availableKeys: number
  version: number
  updatedAt: string
}

export interface AdminProductDetail {
  id: string
  slug: string
  name: string
  categoryId: string
  shortDescription: string | null
  description: string | null
  brand: string | null
  licenseType: LicenseType
  platforms: Platform[]
  features: string[]
  imageUrl: string | null
  badge: string | null
  isActive: boolean
  version: number
  createdAt: string
  updatedAt: string
  variants: AdminVariantView[]
}

export interface ProductInput {
  categoryId: string
  slug?: string | null
  name: string
  shortDescription: string | null
  description: string | null
  brand: string | null
  licenseType: LicenseType
  platforms: Platform[]
  features: string[]
  imageUrl: string | null
  badge: string | null
  version?: number
}

export interface VariantInput {
  sku: string
  name: string
  termMonths: number | null
  seats: number
  priceVnd: number
  compareAtPriceVnd: number | null
  deliveryType: DeliveryType
  sortOrder: number | null
  version?: number
  confirmLargeChange?: boolean
}

/** Giá đổi hơn 50 % so với giá cũ — cùng công thức với server để hỏi xác nhận TRƯỚC khi gửi. */
export function isLargePriceChange(oldPrice: number, newPrice: number): boolean {
  // Cùng phép tính số nguyên với CatalogRules.IsLargePriceChange: mới > 1,5 × cũ hoặc mới < 0,5 × cũ.
  return oldPrice > 0 && (newPrice * 2 > oldPrice * 3 || newPrice * 2 < oldPrice)
}

// ---------- Nhật ký thao tác admin (server PR-23) ----------

export interface AdminActionView {
  id: string
  actorId: string | null
  actorName: string | null
  action: string
  entityType: string
  entityId: string
  reason: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  createdAt: string
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'user.lock': 'Khoá tài khoản',
  'user.unlock': 'Mở khoá tài khoản',
  'product.create': 'Tạo sản phẩm',
  'product.update': 'Sửa sản phẩm',
  'product.activate': 'Hiện sản phẩm',
  'product.deactivate': 'Ẩn sản phẩm',
  'product.delete': 'Xoá sản phẩm',
  'variant.create': 'Thêm gói',
  'variant.update': 'Sửa gói',
  'variant.price_change': 'Đổi giá',
  'variant.set_default': 'Đặt gói mặc định',
  'variant.activate': 'Mở bán gói',
  'variant.deactivate': 'Ngừng bán gói',
  'variant.delete': 'Xoá gói',
  'export.orders': 'Tải file đơn hàng',
  'export.customers': 'Tải file tài khoản',
}
export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  user: 'Tài khoản',
  product: 'Sản phẩm',
  variant: 'Gói',
  export: 'Xuất file',
  coupon: 'Mã giảm giá',
}

export type ExportFormat = 'csv' | 'xlsx'

export interface OrderListQuery {
  status?: string
  q?: string
  /** yyyy-MM-dd, theo ngày giờ Việt Nam, tính cả ngày `to`. */
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export const adminApi = {
  overview: (days: number) => api.get<SalesOverview>('/admin/sales/overview', { query: { days } }),
  orders: (query: OrderListQuery) => api.get<Paged<AdminOrderSummary>>('/admin/orders', { query: { ...query } }),
  order: (code: string) => api.get<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}`),
  cancelOrder: (code: string, reason?: string) =>
    api.post<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}/cancel`, { reason: reason || null }),
  refundOrder: (code: string, reason: string, revokeKeys: boolean) =>
    api.post<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}/refund`, { reason, revokeKeys }),
  fulfillOrder: (code: string, note?: string) =>
    api.post<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}/fulfill`, { note: note || null }),
  unresolvedPayments: () => api.get<UnresolvedPayment[]>('/admin/payments/unresolved'),
  /**
   * Như trên kèm TỔNG số khoản lệch thật (header `X-Total-Count`) — danh sách chỉ trả tối đa N khoản cũ nhất
   * (cấu hình `Payments:UnresolvedPageSize`, mặc định 200) nên `items.length` không phải tổng.
   */
  unresolvedPaymentsWithTotal: async () => {
    const { data, headers } = await apiRequestWithHeaders<UnresolvedPayment[]>('/admin/payments/unresolved')
    const total = Number(headers.get('x-total-count'))
    return { items: data, total: Number.isFinite(total) && headers.has('x-total-count') ? total : data.length }
  },
  resolvePayment: (id: string, note: string) => api.post<void>(`/admin/payments/${id}/resolve`, { note }),
  stock: () => api.get<StockLevel[]>('/admin/inventory'),
  batches: (take = 10) => api.get<ImportBatchView[]>('/admin/inventory/batches', { query: { take } }),
  importKeys: (sku: string, keys: string, note: string, dryRun: boolean) =>
    api.post<ImportKeysResult>('/admin/inventory/import', { sku, keys, note: note || null, dryRun }),
  customers: (query: { q?: string; role?: string; page?: number; pageSize?: number }) =>
    api.get<Paged<AdminCustomer>>('/admin/customers', { query: { ...query } }),

  // Khoá / mở khoá (server PR-23). Lý do 3–500 ký tự, ghi vào nhật ký. Trả lại dòng tài khoản đã cập nhật.
  lockUser: (id: string, reason: string) => api.post<UserDirectoryEntry>(`/admin/users/${id}/lock`, { reason }),
  unlockUser: (id: string, reason: string) => api.post<UserDirectoryEntry>(`/admin/users/${id}/unlock`, { reason }),

  // Xuất file (server PR-25/25b) — cùng bộ lọc với danh sách. 429 khi quá hạn mức mỗi giờ (có Retry-After).
  exportOrders: (query: Omit<OrderListQuery, 'page' | 'pageSize'>, format: ExportFormat): Promise<DownloadedFile> =>
    apiDownload('/admin/orders/export', { query: { ...query, format }, fallbackName: `don-hang.${format}` }),
  exportCustomers: (query: { q?: string; role?: string }, format: ExportFormat): Promise<DownloadedFile> =>
    apiDownload('/admin/customers/export', { query: { ...query, format }, fallbackName: `tai-khoan.${format}` }),

  audit: (query: { entityType?: string; entityId?: string; actorId?: string; action?: string; page?: number; pageSize?: number }) =>
    api.get<Paged<AdminActionView>>('/admin/audit', { query: { ...query } }),
  /** Lịch sử giá của một gói = nhật ký `variant.price_change`. */
  priceHistory: (variantId: string, pageSize = 20) =>
    api.get<Paged<AdminActionView>>('/admin/audit', {
      query: { entityType: 'variant', entityId: variantId, action: 'variant.price_change', pageSize },
    }),
}

export const catalogAdminApi = {
  categories: () => api.get<AdminCategoryOption[]>('/admin/catalog/categories'),
  products: (query: { q?: string; categoryId?: string; active?: boolean; page?: number; pageSize?: number }) =>
    api.get<Paged<AdminProductRow>>('/admin/catalog/products', { query: { ...query } }),
  product: (id: string) => api.get<AdminProductDetail>(`/admin/catalog/products/${id}`),
  createProduct: (input: ProductInput) => api.post<AdminProductDetail>('/admin/catalog/products', input),
  updateProduct: (id: string, input: ProductInput) => api.put<AdminProductDetail>(`/admin/catalog/products/${id}`, input),
  setProductActive: (id: string, active: boolean) =>
    api.post<AdminProductDetail>(`/admin/catalog/products/${id}/${active ? 'activate' : 'deactivate'}`),
  deleteProduct: (id: string) => api.delete<void>(`/admin/catalog/products/${id}`),
  createVariant: (productId: string, input: VariantInput) =>
    api.post<AdminProductDetail>(`/admin/catalog/products/${productId}/variants`, input),
  updateVariant: (id: string, input: VariantInput) => api.put<AdminProductDetail>(`/admin/catalog/variants/${id}`, input),
  setDefaultVariant: (id: string) => api.post<AdminProductDetail>(`/admin/catalog/variants/${id}/default`),
  setVariantActive: (id: string, active: boolean) =>
    api.post<AdminProductDetail>(`/admin/catalog/variants/${id}/${active ? 'activate' : 'deactivate'}`),
  deleteVariant: (id: string) => api.delete<AdminProductDetail>(`/admin/catalog/variants/${id}`),
}
