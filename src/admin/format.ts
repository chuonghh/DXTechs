// Định dạng dùng chung cho trang quản trị. Mọi số tiền là VND nguyên do server tính.
import type { OrderStatus } from '../api/orders'

const vndFmt = new Intl.NumberFormat('vi-VN')

export const vnd = (n: number) => `${vndFmt.format(n)} ₫`
export const num = (n: number) => vndFmt.format(n)

/** Số gọn cho trục và ô KPI: 950 N · 12,5 tr · 1,2 tỷ. */
export function compactVnd(n: number): string {
  const a = Math.abs(n)
  if (a >= 1e9) return `${trim(n / 1e9)} tỷ`
  if (a >= 1e6) return `${trim(n / 1e6)} tr`
  if (a >= 1e3) return `${trim(n / 1e3)} N`
  return String(n)
}

function trim(x: number) {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: x >= 100 ? 0 : 1 }).format(x)
}

const dtFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })
export const dateTime = (iso: string | null | undefined) => (iso ? dtFmt.format(new Date(iso)) : '—')

/** "2026-11-30" → "30/11" (đã là ngày giờ VN từ server — không đổi múi giờ). */
export function dayLabel(date: string, withWeekday = false): string {
  const [y, m, d] = date.split('-').map(Number)
  const s = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
  if (!withWeekday) return s
  const wd = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]
  return `${wd}, ${s}/${y}`
}

/** Thay đổi so với kỳ trước; null khi kỳ trước = 0 (không chia được — hiện "mới"). */
export function delta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return (current - previous) / previous
}

export const pct = (x: number) => `${x > 0 ? '+' : ''}${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(x * 100)}%`

/**
 * Màu trạng thái đơn — đã chạy validator dataviz (light, nền #fff): đạt lightness, chroma, contrast ≥ 3:1;
 * cặp kề xanh lá↔đỏ ở ngưỡng CVD 6–8 ⇒ luôn kèm nhãn chữ, khe 2px và bảng số liệu (không dùng màu một mình).
 * Thứ tự cố định theo vòng đời đơn — không đổi màu theo thứ hạng.
 */
export const STATUS_ORDER: OrderStatus[] = ['pending_payment', 'paid', 'fulfilled', 'refunded', 'cancelled']

export const STATUS_META: Record<OrderStatus, { label: string; short: string; color: string; icon: string }> = {
  pending_payment: { label: 'Chờ thanh toán', short: 'Chờ TT', color: '#c98500', icon: '◷' },
  paid: { label: 'Đã nhận tiền, chờ giao', short: 'Chờ giao', color: '#0062ff', icon: '◐' },
  fulfilled: { label: 'Đã giao', short: 'Đã giao', color: '#13955a', icon: '✓' },
  refunded: { label: 'Đã hoàn tiền', short: 'Hoàn tiền', color: '#d8442f', icon: '↺' },
  cancelled: { label: 'Đã huỷ', short: 'Đã huỷ', color: '#7b6fd0', icon: '✕' },
}

export const ACTOR_LABELS: Record<string, string> = {
  customer: 'Khách',
  admin: 'Admin',
  system: 'Hệ thống',
  webhook: 'Ngân hàng (webhook)',
}

/** Mã lý do do hệ thống ghi vào lịch sử đơn; lý do admin gõ tay hiện nguyên văn. */
export const REASON_LABELS: Record<string, string> = {
  keys_delivered: 'Giao key tự động',
  late_payment: 'Tiền đến muộn, đơn được mở lại',
  customer_request: 'Khách tự huỷ',
  expired: 'Hết hạn thanh toán',
  admin_cancel: 'Admin huỷ',
  manual_delivery: 'Admin xác nhận đã giao tay',
}

export const KEY_STATUS_LABELS: Record<string, string> = {
  available: 'Trong kho',
  reserved: 'Đang giữ',
  delivered: 'Đã giao',
  revoked: 'Đã thu hồi',
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
