<script setup lang="ts">
import { reactive } from 'vue'
import { ApiError } from '../../api'
import { describeAuthError, type UserProfile } from '../../api/auth'
import { useAuthStore } from '../../stores/auth'

const emit = defineEmits<{
  (e: 'success', user: UserProfile): void
  (e: 'forgot-password'): void
  (e: 'switch-tab', tab: 'register'): void
}>()

const auth = useAuthStore()
const form = reactive({ email: '', password: '' })
const state = reactive({ busy: false, message: '', fields: {} as Record<string, string> })

async function submit() {
  state.message = ''
  state.fields = {}
  state.busy = true
  try {
    const user = await auth.login(form.email, form.password)
    form.password = ''
    emit('success', user)
  } catch (error) {
    const { message, fields } = describeAuthError(error)
    state.fields = fields
    state.message = error instanceof ApiError && error.status === 429
      ? 'Bạn thử quá nhiều lần. Vui lòng đợi một phút rồi thử lại.'
      : message
  } finally {
    state.busy = false
  }
}
</script>

<template>
  <div class="auth-form-panel">
    <h2>Đăng nhập hệ thống</h2>

    <form class="stacked-form" novalidate @submit.prevent="submit">
      <label>
        Địa chỉ email
        <input
          v-model="form.email"
          required
          type="email"
          maxlength="254"
          autocomplete="email"
          placeholder="email@domain.com"
        />
        <small v-if="state.fields.email" class="form-error">{{ state.fields.email }}</small>
      </label>

      <label>
        Mật khẩu
        <input
          v-model="form.password"
          required
          type="password"
          maxlength="128"
          autocomplete="current-password"
          placeholder="Mật khẩu của bạn"
        />
        <small v-if="state.fields.password" class="form-error">{{ state.fields.password }}</small>
      </label>

      <p v-if="state.message" class="form-error" role="alert">{{ state.message }}</p>

      <button class="button button-primary button-wide auth-submit-btn" type="submit" :disabled="state.busy">
        <template v-if="state.busy">Đang xử lý…</template>
        <template v-else>Đăng nhập <span>→</span></template>
      </button>

      <button type="button" class="auth-switch-link" @click="emit('forgot-password')">
        Quên mật khẩu?
      </button>
    </form>

    <p class="auth-switch">
      Chưa có tài khoản?
      <button type="button" class="auth-inline-switch" @click="emit('switch-tab', 'register')">
        Đăng ký miễn phí
      </button>
    </p>
  </div>
</template>

<style scoped>
.auth-switch-link {
  background: none;
  border: 0;
  color: inherit;
  opacity: 0.75;
  text-decoration: underline;
  cursor: pointer;
  justify-self: center;
  font: inherit;
  font-size: 0.85rem;
}

.auth-inline-switch {
  background: none;
  border: 0;
  padding: 0;
  margin-left: 4px;
  color: #0066cc;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;
}

.auth-inline-switch:hover {
  text-decoration: underline;
}

.stacked-form small.form-error {
  display: block;
  margin-top: 4px;
}
</style>
