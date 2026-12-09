import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as authApi from '../api/auth'
import type { UserProfile } from '../api/auth'
import { clearAllDrafts } from '../content-admin/localDraft'

/**
 * Trạng thái đăng nhập thật (server PR-8). Thay cho người dùng giả trong localStorage và switchRole() (đã gỡ).
 * Quyền thật nằm ở server (API admin trả 403 cho customer); store/route guard chỉ để giao diện đúng.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<UserProfile | null>(null)
  /** unknown: đang khôi phục phiên lúc mở trang; sau đó là ready. */
  const status = ref<'unknown' | 'ready'>('unknown')

  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')
  /** Biên tập viên hoặc admin — được vào trang quản trị nội dung (server kiểm lại bằng policy `content`). */
  const canManageContent = computed(() => user.value?.role === 'editor' || user.value?.role === 'admin')

  // Refresh tự động (trong api/client) hoặc phiên bị thu hồi ⇒ cập nhật store.
  authApi.subscribeSession((next) => {
    user.value = next
  })

  let initPromise: Promise<void> | null = null

  /** Gọi một lần khi mở trang: dùng cookie refresh (nếu có) để khôi phục phiên. Router chờ hàm này. */
  function init(): Promise<void> {
    initPromise ??= (async () => {
      try {
        // Đã đăng xuất / hết phiên ở lần trước ⇒ khỏi gọi refresh (tránh 401 vô ích trong console).
        if (authApi.mayHaveSession()) await authApi.refreshSession()
      } catch {
        // Mất mạng / server lỗi: coi như chưa đăng nhập, trang công khai vẫn dùng được.
        user.value = null
      } finally {
        status.value = 'ready'
      }
    })()
    return initPromise
  }

  async function login(email: string, password: string) {
    return authApi.login(email.trim(), password)
  }

  async function register(email: string, password: string, fullName: string) {
    return authApi.register(email.trim(), password, fullName.trim())
  }

  async function logout() {
    // Xoá bản nháp soạn bài trước: dù server có phản hồi hay không, máy này không được giữ bài chưa công bố của người vừa thoát.
    clearAllDrafts()
    try {
      await authApi.logout()
    } catch {
      // Server không phản hồi: phía client vẫn xoá phiên; cookie sẽ hết hạn.
    }
  }

  async function logoutAll() {
    await authApi.logoutAll()
    clearAllDrafts()
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    return authApi.changePassword(currentPassword, newPassword)
  }

  return { user, status, isAuthenticated, isAdmin, canManageContent, init, login, register, logout, logoutAll, changePassword }
})
