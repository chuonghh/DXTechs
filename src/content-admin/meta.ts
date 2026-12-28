// Nhãn, trạng thái, bộ đếm số chữ tiếng Việt và định dạng dùng chung cho giao diện biên tập nội dung (CT-UI).
import type { AdminPostRow, AiTopicStatus, LeadStatus, PostSource, PostType } from '../api'

export const TYPE_LABELS: Record<PostType, string> = {
  news: 'Tin tức', solution: 'Giải pháp', training: 'Đào tạo', resource: 'Tài nguyên', glossary: 'Thuật ngữ', page: 'Trang',
}

/** Trạng thái hiển thị: gồm cả hàng chờ duyệt AI (`pending_review`), và tách "hẹn giờ" khỏi "đã đăng". */
export type DisplayStatus = 'pending_review' | 'draft' | 'scheduled' | 'live' | 'archived'

export const DISPLAY_STATUS: Record<DisplayStatus, { label: string; icon: string; color: string }> = {
  pending_review: { label: 'Chờ duyệt AI', icon: '✦', color: '#7c3aed' },
  draft: { label: 'Bản nháp', icon: '✎', color: '#5a6e8c' },
  scheduled: { label: 'Hẹn giờ', icon: '⏱', color: '#c98500' },
  live: { label: 'Đang hiện', icon: '✓', color: '#13955a' },
  archived: { label: 'Lưu trữ', icon: '▢', color: '#2d4373' },
}

export const SOURCE_META: Record<PostSource, { label: string; short: string; ai: boolean }> = {
  manual: { label: 'Biên tập viên soạn', short: 'Thủ công', ai: false },
  ai_daily: { label: 'AI Gemini tự động lên bài', short: 'AI Gemini', ai: true },
  ai_api: { label: 'API tích hợp ngoài đẩy vào', short: 'AI API', ai: true },
}

export const AI_TOPIC_STATUS: Record<AiTopicStatus, { label: string; color: string }> = {
  queued: { label: 'Chờ viết', color: '#5a6e8c' },
  generating: { label: 'Đang viết…', color: '#0062ff' },
  completed: { label: 'Đã lên bài chờ duyệt', color: '#13955a' },
  failed: { label: 'Lỗi', color: '#d8442f' },
}

export function displayStatus(p: Pick<AdminPostRow, 'status' | 'publishedAt'>, now = Date.now()): DisplayStatus {
  if (p.status === 'published') return p.publishedAt && new Date(p.publishedAt).getTime() > now ? 'scheduled' : 'live'
  return p.status
}

/** Đếm chính xác số chữ/tiếng (khớp 1-1 với `EditorialStandardValidator.CountWords` trên Server). */
export function countWords(text: string | null | undefined): number {
  if (!text) return 0
  let count = 0
  for (const token of text.trim().split(/\s+/)) {
    if (token && /[\p{L}\p{N}]/u.test(token)) count++
  }
  return count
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
