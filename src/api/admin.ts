// API quản trị bán hàng (server PR-22, Phase 4). Chỉ admin — server kiểm tra lại quyền trong DB ở mọi lần gọi.
// Mọi số tiền là VND nguyên (bigint ở server). Ngày của biểu đồ theo giờ Việt Nam.
import { api } from './client'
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

export const MATCH_STATUS_LABELS: Record<string, string> = {
  matched: 'Khớp đơn',
  underpaid: 'Chuyển thiếu',
  overpaid: 'Chuyển thừa',
  no_order_code: 'Không có mã đơn',
  unknown_order: 'Mã đơn không tồn tại',
  order_not_payable: 'Đơn không nhận tiền',
  late_no_stock: 'Đến muộn, hết key',
}

export const adminApi = {
  overview: (days: number) => api.get<SalesOverview>('/admin/sales/overview', { query: { days } }),
  orders: (query: { status?: string; q?: string; page?: number; pageSize?: number }) =>
    api.get<Paged<AdminOrderSummary>>('/admin/orders', { query: { ...query } }),
  order: (code: string) => api.get<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}`),
  cancelOrder: (code: string, reason?: string) =>
    api.post<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}/cancel`, { reason: reason || null }),
  refundOrder: (code: string, reason: string, revokeKeys: boolean) =>
    api.post<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}/refund`, { reason, revokeKeys }),
  fulfillOrder: (code: string, note?: string) =>
    api.post<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(code)}/fulfill`, { note: note || null }),
  unresolvedPayments: () => api.get<UnresolvedPayment[]>('/admin/payments/unresolved'),
  resolvePayment: (id: string, note: string) => api.post<void>(`/admin/payments/${id}/resolve`, { note }),
  stock: () => api.get<StockLevel[]>('/admin/inventory'),
  batches: (take = 10) => api.get<ImportBatchView[]>('/admin/inventory/batches', { query: { take } }),
  importKeys: (sku: string, keys: string, note: string, dryRun: boolean) =>
    api.post<ImportKeysResult>('/admin/inventory/import', { sku, keys, note: note || null, dryRun }),
  customers: (query: { q?: string; role?: string; page?: number; pageSize?: number }) =>
    api.get<Paged<AdminCustomer>>('/admin/customers', { query: { ...query } }),
}
