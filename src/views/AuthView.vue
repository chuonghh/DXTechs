<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageIntro from '../components/PageIntro.vue'
import LoginForm from '../components/auth/LoginForm.vue'
import RegisterForm from '../components/auth/RegisterForm.vue'
import { type UserProfile } from '../api/auth'
import { useShopStore } from '../stores/shop.ts'

type AuthTab = 'login' | 'register'

const route = useRoute()
const router = useRouter()
const shop = useShopStore()

const activeTab = ref<AuthTab>(route.name === 'register' ? 'register' : 'login')
const showForgotPassword = ref(false)

const isRegister = computed(() => activeTab.value === 'register')
const activeFormComponent = computed(() => (isRegister.value ? RegisterForm : LoginForm))

// Sync active tab when navigating directly via header/router links without reloading AuthView
watch(
  () => route.name,
  (name) => {
    if (name === 'register' || name === 'login') {
      activeTab.value = name
    }
  }
)

function switchTab(tab: AuthTab) {
  if (activeTab.value === tab) return
  activeTab.value = tab
  if (route.name !== tab) {
    router.replace({ name: tab, query: route.query })
  }
}

/** Chỉ cho chuyển hướng về đường dẫn nội bộ (chống open redirect qua ?redirect=https://…). */
function redirectTarget(fallback: string): string {
  const target = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  return target.startsWith('/') && !target.startsWith('//') ? target : fallback
}

async function handleAuthSuccess(user: UserProfile) {
  shop.notify(`Xin chào ${user.fullName}!`)
  await router.push(redirectTarget(user.role === 'admin' ? '/admin' : '/tai-khoan'))
}
</script>

<template>
  <div class="content-wrap auth-view">
    <PageIntro
      :title="isRegister ? 'Tạo tài khoản DXTechs' : 'Chào mừng bạn trở lại'"
      :description="isRegister
        ? 'Đăng ký tài khoản để quản lý giấy phép bản quyền, gia hạn dịch vụ và xem hóa đơn điện tử.'
        : 'Đăng nhập để theo dõi đơn hàng, quản lý key phần mềm và nhận hỗ trợ kỹ thuật ưu tiên.'"
    />

    <div class="auth-card">
      <div class="auth-card-mark">
        <img src="/dxtechs-logo.png" alt="DXTechs" class="auth-logo-img" />
      </div>

      <!-- Persistent Tab Switcher -->
      <div class="auth-tab-nav" role="tablist" aria-label="Chuyển đổi Đăng nhập và Đăng ký">
        <button
          type="button"
          role="tab"
          :aria-selected="!isRegister"
          class="auth-tab"
          :class="{ active: !isRegister }"
          @click="switchTab('login')"
        >
          Đăng nhập
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="isRegister"
          class="auth-tab"
          :class="{ active: isRegister }"
          @click="switchTab('register')"
        >
          Đăng ký mới
        </button>
      </div>

      <!-- Dynamic Form Container: chỉ nội dung form bên trong được render lại -->
      <div class="auth-container">
        <Transition name="auth-fade" mode="out-in">
          <component
            :is="activeFormComponent"
            :key="activeTab"
            @success="handleAuthSuccess"
            @forgot-password="showForgotPassword = true"
            @switch-tab="switchTab"
          />
        </Transition>
      </div>
    </div>

    <!-- Quên mật khẩu: chưa có gửi email tự động (cần dịch vụ email — Phase 3) -->
    <div v-if="showForgotPassword" class="auth-modal-overlay" @click.self="showForgotPassword = false">
      <div class="auth-modal-card">
        <div class="auth-modal-header">
          <h3>Khôi phục mật khẩu</h3>
          <button type="button" class="modal-close-btn" @click="showForgotPassword = false">×</button>
        </div>
        <p class="forgot-desc">
          Tính năng đặt lại mật khẩu qua email sẽ có trong bản cập nhật tới. Hiện tại, vui lòng liên hệ
          <a href="mailto:info@dxtech.com">info@dxtech.com</a> từ email đã đăng ký để được hỗ trợ.
        </p>
        <div class="modal-actions">
          <button type="button" class="button button-primary" @click="showForgotPassword = false">Đã hiểu</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.auth-tab {
  border: 0;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
}

.auth-container {
  position: relative;
}

.auth-fade-enter-active,
.auth-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.auth-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.auth-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .auth-fade-enter-active,
  .auth-fade-leave-active {
    transition: none;
  }
}
</style>
