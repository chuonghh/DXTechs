<script setup lang="ts">
import { reactive } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import '../admin/admin.css'
import { ApiError } from '../api'
import { describeAuthError } from '../api/auth'
import { CONSOLE_BASE_PATH } from '../config/features'
import { useAuthStore } from '../stores/auth'
import { useShopStore } from '../stores/shop'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const shop = useShopStore()

const form = reactive({ email: '', password: '' })
const state = reactive({ busy: false, message: '', fields: {} as Record<string, string> })

function resolveConsoleTarget(defaultPath: string): string {
  const raw = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  if (raw.startsWith(CONSOLE_BASE_PATH) && !raw.startsWith('//') && !raw.startsWith(`${CONSOLE_BASE_PATH}/login`)) {
    return raw
  }
  return defaultPath
}

async function submit() {
  state.message = ''
  state.fields = {}
  state.busy = true
  try {
    const user = await auth.login(form.email, form.password)
    form.password = ''
    if (user.role !== 'admin' && user.role !== 'editor') {
      await auth.logout()
      state.message = 'Cổng DX-Console chỉ dành cho Quản trị viên và Biên tập viên nội dung.'
      return
    }
    shop.notify(`Xin chào ${user.fullName}!`)
    const fallback = `${CONSOLE_BASE_PATH}/content`
    await router.replace(resolveConsoleTarget(fallback))
  } catch (error) {
    const { message, fields } = describeAuthError(error)
    state.fields = fields
    state.message = error instanceof ApiError && error.status === 429
      ? 'Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.'
      : message
  } finally {
    state.busy = false
  }
}
</script>

<template>
  <main class="adm dx-login-shell">
    <section class="dx-login-card" aria-labelledby="dx-console-title">
      <div class="dx-login-brand">
        <img src="/dxtechs-logo.png" alt="DXTechs" class="dx-login-logo" />
        <span class="eyebrow-pill">Cổng quản trị nội bộ · DX-Console</span>
      </div>

      <h1 id="dx-console-title">Đăng nhập quản trị</h1>
      <p class="dx-login-sub">
        Dành riêng cho <strong>Quản trị viên</strong> và <strong>Biên tập viên</strong> để kiểm duyệt bài AI hằng ngày,
        cấu hình tiêu chuẩn nội dung và điều hành hệ thống.
      </p>

      <form class="dx-login-form" novalidate @submit.prevent="submit">
        <label class="dx-field">
          <span>Email quản trị</span>
          <input
            v-model="form.email"
            type="email"
            required
            maxlength="254"
            autocomplete="username"
            placeholder="admin@dxtechs.com"
          />
          <small v-if="state.fields.email" class="dx-err">{{ state.fields.email }}</small>
        </label>

        <label class="dx-field">
          <span>Mật khẩu</span>
          <input
            v-model="form.password"
            type="password"
            required
            maxlength="128"
            autocomplete="current-password"
            placeholder="••••••••••••"
          />
          <small v-if="state.fields.password" class="dx-err">{{ state.fields.password }}</small>
        </label>

        <p v-if="state.message" class="adm-alert dx-alert" role="alert">{{ state.message }}</p>

        <button type="submit" class="btn-primary dx-submit" :disabled="state.busy">
          {{ state.busy ? 'Đang xác thực…' : 'Vào bảng điều khiển →' }}
        </button>
      </form>

      <footer class="dx-login-foot">
        <RouterLink to="/" class="dx-back-link">← Quay về trang chủ website</RouterLink>
      </footer>
    </section>
  </main>
</template>

<style scoped>
.dx-login-shell {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px 16px;
  background: radial-gradient(circle at 18% 15%, rgba(0, 98, 255, 0.08), transparent 48%), var(--adm-canvas, #fbf9f5);
}

.dx-login-card {
  width: min(440px, 100%);
  background: #ffffff;
  border: 1px solid var(--adm-line, rgba(11, 26, 56, 0.12));
  border-radius: 26px;
  padding: 34px 32px 28px;
  box-shadow: 0 24px 60px rgba(11, 26, 56, 0.09);
  display: grid;
  gap: 14px;
}

.dx-login-brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.dx-login-logo {
  height: 36px;
  width: auto;
  object-fit: contain;
}

.dx-login-card h1 {
  margin: 4px 0 0;
  font: 800 28px/1.15 var(--font-heading, 'Be Vietnam Pro', sans-serif);
  color: var(--adm-ink, #0b1a38);
  letter-spacing: -0.02em;
}

.dx-login-sub {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--adm-ink-2, #3c4d6b);
}

.dx-login-form {
  display: grid;
  gap: 14px;
  margin-top: 6px;
}

.dx-field {
  display: grid;
  gap: 6px;
  font: 600 13px var(--font-body, 'Inter', sans-serif);
  color: var(--adm-ink-2, #3c4d6b);
}

.dx-field input {
  width: 100%;
  box-sizing: border-box;
  padding: 11px 14px;
  border: 1px solid var(--adm-line, rgba(11, 26, 56, 0.16));
  border-radius: 14px;
  font: 14px/1.4 var(--font-body, 'Inter', sans-serif);
  color: var(--adm-ink, #0b1a38);
  background: #fff;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.dx-field input:focus {
  outline: none;
  border-color: var(--adm-accent, #0062ff);
  box-shadow: 0 0 0 3px rgba(0, 98, 255, 0.12);
}

.dx-err {
  color: var(--adm-critical, #d8442f);
  font-weight: 500;
  font-size: 12px;
}

.dx-alert {
  margin: 0;
}

.dx-submit {
  width: 100%;
  justify-content: center;
  padding: 12px 18px;
  font-size: 15px;
  margin-top: 4px;
}

.dx-login-foot {
  margin-top: 6px;
  padding-top: 14px;
  border-top: 1px solid var(--adm-line, rgba(11, 26, 56, 0.08));
  text-align: center;
}

.dx-back-link {
  font-size: 13px;
  font-weight: 600;
  color: var(--adm-ink-3, #627391);
  text-decoration: none;
}

.dx-back-link:hover {
  color: var(--adm-accent, #0062ff);
}
</style>
