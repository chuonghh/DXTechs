// Nhãn, trạng thái và định dạng dùng chung cho giao diện biên tập nội dung (CT-UI).
import type { AdminPostRow, LeadStatus, PostType } from '../api'

export const TYPE_LABELS: Record<PostType, string> = {
  news: 'Tin tức', solution: 'Giải pháp', training: 'Đào tạo', resource: 'Tài nguyên', glossary: 'Thuật ngữ', page: 'Trang',
}

/** Trạng thái hiển thị: "hẹn giờ" tách khỏi "đã đăng" (server lưu cả hai là published, khác nhau ở publishedAt). */
export type DisplayStatus = 'draft' | 'scheduled' | 'live' | 'archived'

export const DISPLAY_STATUS: Record<DisplayStatus, { label: string; icon: string; color: string }> = {
  draft: { label: 'Bản nháp', icon: '✎', color: '#5a6e8c' },
  scheduled: { label: 'Hẹn giờ', icon: '⏱', color: '#c98500' },
  live: { label: 'Đang hiện', icon: '✓', color: '#13955a' },
  archived: { label: 'Lưu trữ', icon: '▢', color: '#2d4373' },
}

export function displayStatus(p: Pick<AdminPostRow, 'status' | 'publishedAt'>, now = Date.now()): DisplayStatus {
  if (p.status === 'published') return p.publishedAt && new Date(p.publishedAt).getTime() > now ? 'scheduled' : 'live'
  return p.status
}

export const LEAD_STATUS: Record<LeadStatus, { label: string; icon: string; color: string }> = {
  new: { label: 'Mới', icon: '●', color: '#d8442f' },
  contacted: { label: 'Đã liên hệ', icon: '☎', color: '#0062ff' },
  closed: { label: 'Đã xong', icon: '✓', color: '#13955a' },
}

/** Đường dẫn công khai theo loại bài (chỉ các loại có trang chi tiết theo slug đơn). */
export const PUBLIC_PATH: Partial<Record<PostType, string>> = { news: '/tin-tuc/' }

const dtFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })
const timeFmt = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })
export const dateTime = (iso: string | null | undefined) => (iso ? dtFmt.format(new Date(iso)) : '—')
export const clock = (d: Date) => timeFmt.format(d)

/** "vừa xong" · "5 phút trước" · "3 giờ trước" · "2 ngày trước" · quá 7 ngày ⇒ ngày giờ đầy đủ. */
export function relative(iso: string, now = Date.now()): string {
  const diff = Math.round((now - new Date(iso).getTime()) / 1000)
  if (diff < 0) return dateTime(iso)
  if (diff < 60) return 'vừa xong'
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} ngày trước`
  return dateTime(iso)
}

export const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`)
