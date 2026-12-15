<script setup lang="ts">
import { reactive } from 'vue'
import { ApiError } from '../../api'
import { describeAuthError, type UserProfile } from '../../api/auth'
import { useAuthStore } from '../../stores/auth'

const emit = defineEmits<{
  (e: 'success', user: UserProfile): void
  (e: 'switch-tab', tab: 'login'): void
}>()

const auth = useAuthStore()
const form = reactive({ name: '', email: '', password: '', confirmPassword: '' })
const state = reactive({ busy: false, message: '', fields: {} as Record<string, string> })

async function submit() {
  state.message = ''
  state.fields = {}
  if (form.password !== form.confirmPassword) {
    state.fields = { password: 'Mật khẩu nhập lại chưa khớp.' }
    return
  }

  state.busy = true
  try {
    const user = await auth.register(form.email, form.password, form.name)
    form.password = form.confirmPassword = ''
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
    <h2>Tạo tài khoản thành viên</h2>

    <form class="stacked-form" novalidate @submit.prevent="submit">
      <label>
        Họ và tên của bạn
        <input
          v-model="form.name"
          required
          minlength="1"
          maxlength="100"
          autocomplete="name"
          placeholder="Ví dụ: Lê Minh Trí"
        />
        <small v-if="state.fields.fullName" class="form-error">{{ state.fields.fullName }}</small>
      </label>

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
          :minlength="10"
          maxlength="128"
          autocomplete="new-password"
          placeholder="Ít nhất 10 ký tự — có thể là một câu dễ nhớ"
        />
        <small v-if="state.fields.password" class="form-error">{{ state.fields.password }}</small>
      </label>

      <label>
        Xác nhận mật khẩu
        <input
          v-model="form.confirmPassword"
          required
          type="password"
          maxlength="128"
          autocomplete="new-password"
          placeholder="Nhập lại mật khẩu"
        />
      </label>

      <p class="auth-demo-note">
        Mật khẩu tối thiểu 10 ký tự, dùng được chữ có dấu và khoảng trắng; không cần ký tự đặc biệt.
      </p>

      <p v-if="state.message" class="form-error" role="alert">{{ state.message }}</p>

      <button class="button button-primary button-wide auth-submit-btn" type="submit" :disabled="state.busy">
        <template v-if="state.busy">Đang xử lý…</template>
        <template v-else>Tạo tài khoản <span>→</span></template>
      </button>
    </form>

    <p class="auth-switch">
      Đã có tài khoản DXTechs?
      <button type="button" class="auth-inline-switch" @click="emit('switch-tab', 'login')">
        Đăng nhập ngay
      </button>
    </p>
  </div>
</template>

<style scoped>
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
