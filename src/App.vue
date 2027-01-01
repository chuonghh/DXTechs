<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import { useShopStore } from './stores/shop.ts'
import LucianSwipeChat from './components/LucianSwipeChat.vue'

const router = useRouter()
const shop = useShopStore()
const showBackToTop = ref(false)
const chatOpen = ref(false)
const unreadCount = ref(1)

function updateScrollState() {
  showBackToTop.value = window.scrollY > 320
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function toggleChat() {
  chatOpen.value = !chatOpen.value
  if (chatOpen.value) {
    unreadCount.value = 0
  }
}

function handleActionClick(action: { label?: string; copy?: string; to?: string }) {
  if (action.copy) {
    navigator.clipboard?.writeText(action.copy)
    shop.notify(`Đã sao chép số Zalo “${action.copy}” vào bộ nhớ tạm!`)
  }
  if (action.to) {
    router.push(action.to)
    chatOpen.value = false
  }
}

onMounted(() => window.addEventListener('scroll', updateScrollState, { passive: true }))
onMounted(updateScrollState)
onUnmounted(() => window.removeEventListener('scroll', updateScrollState))
</script>

<template>
  <div class="app-root-shell">
    <RouterView />
    <Transition name="toast">
      <div v-if="shop.notice" class="toast-message" role="status" aria-live="polite">
        <svg class="toast-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"></path></svg>
        {{ shop.notice }}
        <button type="button" aria-label="Đóng thông báo" @click="shop.clearNotice">×</button>
      </div>
    </Transition>

    <!-- Quick Contact Chatbox (Zalo & Facebook) -->
    <Transition name="chat-panel">
      <div v-if="chatOpen" class="lucian-chat-floating-wrap">
        <LucianSwipeChat
          bot-name="Hỗ trợ DXTechs"
          bot-subtitle="Liên hệ trực tiếp qua Zalo &amp; Facebook"
          @close="chatOpen = false"
          @action="handleActionClick"
        />
      </div>
    </Transition>

    <!-- Floating Actions -->
    <nav class="floating-quick-actions" aria-label="Tiện ích nhanh">
      <button
        class="floating-action floating-chat"
        type="button"
        :aria-expanded="chatOpen"
        aria-label="Mở hộp thoại hỗ trợ DXTechs"
        title="Liên hệ Zalo / Facebook DXTechs"
        @click="toggleChat"
      >
        <span v-if="unreadCount > 0 && !chatOpen" class="floating-chat-badge">{{ unreadCount }}</span>
        <!-- Phosphor Light style ultra-light AI Chat icon (stroke-width 1.5) -->
        <svg v-if="!chatOpen" class="ai-bot-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/>
          <path d="M12 7.8l.95 2.25 2.25.95-2.25.95L12 14.2l-.95-2.25L8.8 11l2.25-.95L12 7.8Z"/>
        </svg>
        <svg v-else class="ai-bot-icon" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 6 6 18"/>
          <path d="m6 6 12 12"/>
        </svg>
      </button>
      <button
        v-if="showBackToTop"
        class="floating-action floating-top"
        type="button"
        aria-label="Lên đầu trang"
        title="Lên đầu trang"
        @click="scrollToTop"
      ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6"></path></svg></button>
    </nav>
  </div>
</template>

<style scoped>
.lucian-chat-floating-wrap {
  position: fixed;
  right: 24px;
  bottom: 84px;
  z-index: 1000;
}

.floating-chat {
  position: relative;
  background: #0066cc !important;
  color: #ffffff !important;
  border: 1px solid rgba(0, 102, 204, 0.35) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 4px 14px rgba(0, 102, 204, 0.3) !important;
}

.floating-chat:hover {
  background: #0066cc !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 6px 20px rgba(0, 102, 204, 0.4) !important;
}

.ai-bot-icon {
  stroke: #ffffff !important;
  color: #ffffff !important;
  transition: transform 0.2s ease, filter 0.2s ease;
}

.floating-chat:hover .ai-bot-icon {
  transform: scale(1.08);
}

.floating-chat-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 999px;
  background: #ef4444 !important;
  color: #ffffff !important;
  font-family: var(--font-heading, -apple-system, sans-serif);
  font-size: 11px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #ffffff !important;
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.5) !important;
  z-index: 5;
}

@media (max-width: 640px) {
  .lucian-chat-floating-wrap {
    right: 12px;
    bottom: 74px;
  }
}
</style>
