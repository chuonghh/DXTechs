// Hộp xác nhận dùng chung (thay window.confirm cho thao tác khó hoàn tác: xoá bài, khôi phục phiên bản, xoá ảnh).
// `askConfirm()` trả Promise<boolean>; <ConfirmHost/> gắn một lần ở trang biên tập sẽ hiển thị hộp thoại.
import { shallowRef } from 'vue'

export interface ConfirmRequest {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}

export const confirmRequest = shallowRef<ConfirmRequest | null>(null)

export function askConfirm(options: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  confirmRequest.value?.resolve(false)
  return new Promise((resolve) => {
    confirmRequest.value = { ...options, resolve }
  })
}

export function answerConfirm(ok: boolean) {
  const req = confirmRequest.value
  confirmRequest.value = null
  req?.resolve(ok)
}
