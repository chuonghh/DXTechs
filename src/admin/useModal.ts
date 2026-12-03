// Hành vi chung cho drawer / hộp thoại của trang quản trị (review PR-22 mục C2, C3):
// - Bẫy focus: Tab / Shift+Tab chỉ đi vòng trong hộp thoại (aria-modal="true" là lời hứa với trình đọc màn hình —
//   phải giữ đúng lời hứa đó bằng bàn phím). Không dùng `inert` cho <main> vì drawer nằm BÊN TRONG <main>.
// - Esc / bấm nền / nút ✕ đi chung một cửa `requestClose()`:
//     · đang lưu (busy) ⇒ không đóng (đóng giữa chừng làm người dùng tưởng thao tác đã huỷ, trong khi server vẫn chạy);
//     · có nội dung đang nhập dở (dirty) ⇒ hỏi lại trước khi bỏ.
// - Mở: nhớ phần tử đang focus và chuyển focus vào hộp thoại; đóng: trả focus về chỗ cũ.
// - Hộp thoại lồng nhau (drawer sản phẩm → hộp xác nhận xoá): chỉ hộp TRÊN CÙNG xử lý phím.
import { nextTick, onBeforeUnmount, onMounted, type Ref } from 'vue'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/** Ngăn xếp hộp thoại đang mở — phần tử cuối là hộp trên cùng. */
const stack: symbol[] = []

export interface ModalOptions {
  /** Đóng thật sự (emit close). */
  close: () => void
  /** true khi đang gửi request — khi đó không cho đóng. */
  busy?: () => boolean
  /** true khi có nội dung đang nhập dở — đóng sẽ hỏi xác nhận. */
  dirty?: () => boolean
  /** Câu hỏi khi dirty. */
  discardMessage?: string
  /** Gọi khi từ chối đóng vì busy (để hiện gợi ý). */
  onBlocked?: () => void
}

export function useModal(panel: Ref<HTMLElement | null>, options: ModalOptions) {
  const id = Symbol('modal')
  let lastFocus: HTMLElement | null = null

  function focusables(): HTMLElement[] {
    const root = panel.value
    if (!root) return []
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !el.hasAttribute('inert') && el.getClientRects().length > 0,
    )
  }

  /** Cửa đóng duy nhất. Trả true nếu đã đóng. */
  function requestClose(): boolean {
    if (options.busy?.()) {
      options.onBlocked?.()
      return false
    }
    if (options.dirty?.() && !window.confirm(options.discardMessage ?? 'Bỏ nội dung đang nhập?')) return false
    options.close()
    return true
  }

  function onKey(e: KeyboardEvent) {
    if (stack[stack.length - 1] !== id) return
    if (e.key === 'Escape') {
      e.preventDefault()
      requestClose()
      return
    }
    if (e.key !== 'Tab') return
    const items = focusables()
    const root = panel.value
    if (!root) return
    if (items.length === 0) {
      e.preventDefault()
      root.focus()
      return
    }
    const first = items[0]!
    const last = items[items.length - 1]!
    const active = document.activeElement as HTMLElement | null
    const inside = !!active && root.contains(active)
    if (e.shiftKey && (!inside || active === first || active === root)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (!inside || active === last)) {
      e.preventDefault()
      first.focus()
    }
  }

  /** Focus lọt ra ngoài (click chuột vào vùng khác qua script…) ⇒ kéo lại vào hộp thoại. */
  function onFocusIn(e: FocusEvent) {
    if (stack[stack.length - 1] !== id) return
    const root = panel.value
    if (root && e.target instanceof Node && !root.contains(e.target)) root.focus()
  }

  onMounted(async () => {
    lastFocus = document.activeElement as HTMLElement | null
    stack.push(id)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocusIn)
    await nextTick()
    panel.value?.focus()
  })

  onBeforeUnmount(() => {
    const i = stack.indexOf(id)
    if (i >= 0) stack.splice(i, 1)
    document.removeEventListener('keydown', onKey)
    document.removeEventListener('focusin', onFocusIn)
    // Phần tử cũ có thể đã bị gỡ khỏi DOM (vd. dòng bảng được vẽ lại) ⇒ chỉ trả focus khi nó còn trong trang.
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus()
  })

  return { requestClose }
}
