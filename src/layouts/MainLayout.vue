<script setup lang="ts">
import { RouterView, type RouteLocationNormalizedLoaded } from 'vue-router'
import AssistantWidget from '../components/assistant/AssistantWidget.vue'
import SiteFooter from '../components/SiteFooter.vue'
import SiteHeader from '../components/SiteHeader.vue'

function resolveRouteKey(currentRoute: RouteLocationNormalizedLoaded) {
  if (currentRoute.name === 'login' || currentRoute.name === 'register') {
    return 'auth-shell'
  }
  return currentRoute.path
}
</script>

<template>
  <div class="app-shell full-store-shell">
    <!-- 1. FIXED TOP HEADER (STICKY SHELL NAVBAR) -->
    <header class="shell-fixed-header">
      <SiteHeader />
    </header>

    <!-- 2. DYNAMIC FULL-WIDTH MAIN VIEWPORT (CHUYỂN TRANG MƯỢT MÀ) -->
    <main class="main-content shell-dynamic-viewport" id="shell-main-content">
      <RouterView v-slot="{ Component, route: currentRoute }">
        <Transition name="shell-page-fade" mode="out-in">
          <component :is="Component" :key="resolveRouteKey(currentRoute)" />
        </Transition>
      </RouterView>
    </main>

    <!-- 3. FOOTER DOANH NGHIỆP ĐỒNG BỘ -->
    <SiteFooter />

    <!-- 4. TRỢ LÝ AI TƯ VẤN SẢN PHẨM (ADR-016, tự ẩn khi Assistant:Enabled = false) -->
    <AssistantWidget />
  </div>
</template>

<style scoped>
.full-store-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  position: relative;
  background: #ffffff;
  width: 100%;
  overflow-x: clip;
}

.shell-fixed-header {
  position: sticky;
  top: 0;
  z-index: 100;
  width: 100%;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(15, 34, 74, 0.08);
  box-shadow: 0 4px 20px rgba(7, 14, 36, 0.04);
}

.shell-dynamic-viewport {
  flex: 1 0 auto;
  position: relative;
  width: 100%;
  min-width: 0;
}

/* Hiệu ứng chuyển trang mượt mà giữa các trang bán hàng và dịch vụ */
.shell-page-fade-enter-active,
.shell-page-fade-leave-active {
  transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.shell-page-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.shell-page-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .shell-page-fade-enter-active,
  .shell-page-fade-leave-active {
    transition: none;
  }
}
</style>
