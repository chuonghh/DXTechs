// Bản nháp cục bộ (CT-UI): lưới an toàn khi trình duyệt đóng/treo giữa chừng. CHỈ ở máy người đang sửa (localStorage),
// không tự lưu lên server — mỗi lần lưu server là một phiên bản + tăng version (409 cho người cùng sửa), tự lưu sẽ sinh phiên bản rác.
// Mọi truy cập localStorage bọc try/catch: chế độ ẩn danh / bị chặn dữ liệu trang ⇒ đơn giản là không có bản nháp.
import type { PostInput, PostType } from '../api'

const PREFIX = 'dx-ce-draft:'
const MAX_AGE_MS = 14 * 24 * 3600 * 1000

export interface LocalDraft {
  /** version của bài lúc bắt đầu sửa (null = bài mới chưa tạo). */
  version: number | null
  savedAt: string
  type: PostType
  slug: string
  content: PostInput
}

export const draftKey = (postId: string | null, type: PostType) => PREFIX + (postId ?? `new:${type}`)

export function readDraft(key: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const d = JSON.parse(raw) as LocalDraft
    if (!d?.savedAt || Date.now() - new Date(d.savedAt).getTime() > MAX_AGE_MS) {
      localStorage.removeItem(key)
      return null
    }
    return d
  } catch {
    return null
  }
}

export function writeDraft(key: string, draft: LocalDraft) {
  try {
    localStorage.setItem(key, JSON.stringify(draft))
  } catch {
    /* hết chỗ / bị chặn — bỏ qua, đây chỉ là lưới an toàn */
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* như trên */
  }
}

/**
 * Xoá MỌI bản nháp cục bộ (review R5). Gọi khi người dùng CHỦ ĐỘNG đăng xuất: máy dùng chung thì người sau không đọc được
 * bài chưa công bố qua DevTools. KHÔNG gọi khi phiên hết hạn — đó đúng là lúc bản nháp cục bộ có giá trị nhất.
 * Trả về số bản nháp đã xoá.
 */
export function clearAllDrafts(): number {
  try {
    // Gom khoá trước rồi mới xoá: xoá trong lúc duyệt theo chỉ số sẽ làm lệch chỉ số.
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(PREFIX)) keys.push(key)
    }
    keys.forEach((key) => localStorage.removeItem(key))
    return keys.length
  } catch {
    return 0
  }
}
