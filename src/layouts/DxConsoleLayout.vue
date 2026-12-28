<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import '../admin/admin.css'
import { CONSOLE_BASE_PATH } from '../config/features'
import { useAuthStore } from '../stores/auth'
import { useShopStore } from '../stores/shop'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const shop = useShopStore()

const isContentSection = computed(() => route.path.startsWith(`${CONSOLE_BASE_PATH}/content`))
const isSystemSection = computed(() => route.path.startsWith(`${CONSOLE_BASE_PATH}/system`))
const roleBadge = computed(() => (auth.isAdmin ? 'Admin' : 'Biên tập viên'))

async function handleSignOut() {
  await shop.signOut()
  await router.replace(`${CONSOLE_BASE_PATH}/login`)
}
</script>

<template>
  <div class="dx-console-wrap">
    <header class="adm dx-topbar" aria-label="Thanh điều hướng cổng DX-Console">
      <div class="dx-topbar-inner">
        <div class="dx-brand-group">
          <RouterLink :to="`${CONSOLE_BASE_PATH}/content`" class="dx-brand">
            <img src="/dxtechs-logo.png" alt="DXTechs" class="dx-brand-logo" />
            <span class="dx-console-tag">DX-CONSOLE</span>
          </RouterLink>

          <nav class="dx-workspace-nav" aria-label="Chuyển phân hệ quản trị">
            <RouterLink
              :to="`${CONSOLE_BASE_PATH}/content`"
              class="dx-ws-pill"
              :class="{ active: isContentSection }"
            >
              Nội dung &amp; AI Tự động
            </RouterLink>
            <RouterLink
              v-if="auth.isAdmin"
              :to="`${CONSOLE_BASE_PATH}/system`"
              class="dx-ws-pill"
              :class="{ active: isSystemSection }"
            >
              Bán hàng &amp; Hệ thống
            </RouterLink>
          </nav>
        </div>

        <div class="dx-user-group">
          <RouterLink to="/" target="_blank" class="dx-site-link">Xem Website ↗</RouterLink>
          <span v-if="auth.user" class="dx-staff-chip">
            <strong>{{ auth.user.fullName }}</strong>
            <em>{{ roleBadge }}</em>
          </span>
          <button type="button" class="dx-logout-btn" @click="handleSignOut">Đăng xuất</button>
        </div>
      </div>
    </header>

    <RouterView />
  </div>
</template>

<style scoped>
.dx-console-wrap {
  min-height: 100vh;
  background: var(--adm-canvas, #fbf9f5);
}

.dx-topbar {
  background: #0b1a38;
  color: #ffffff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.dx-topbar-inner {
  max-width: 1480px;
  margin: 0 auto;
  padding: 10px clamp(16px, 4vw, 72px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.dx-brand-group {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}

.dx-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
}

.dx-brand-logo {
  height: 28px;
  width: auto;
  filter: brightness(0) invert(1);
}

.dx-console-tag {
  font: 800 11px/1 var(--font-heading, 'Be Vietnam Pro', sans-serif);
  letter-spacing: 0.1em;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(0, 194, 255, 0.18);
  color: #00c2ff;
  border: 1px solid rgba(0, 194, 255, 0.35);
}

.dx-workspace-nav {
  display: inline-flex;
  gap: 6px;
  background: rgba(255, 255, 255, 0.08);
  padding: 4px;
  border-radius: 999px;
}

.dx-ws-pill {
  padding: 6px 14px;
  border-radius: 999px;
  font: 600 13px/1.2 var(--font-body, 'Inter', sans-serif);
  color: rgba(255, 255, 255, 0.76);
  text-decoration: none;
  transition: background 0.18s, color 0.18s;
}

.dx-ws-pill:hover {
  color: #ffffff;
}

.dx-ws-pill.active {
  background: #0062ff;
  color: #ffffff;
}

.dx-user-group {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.dx-site-link {
  font: 600 13px var(--font-body, 'Inter', sans-serif);
  color: rgba(255, 255, 255, 0.8);
  text-decoration: none;
}

.dx-site-link:hover {
  color: #00c2ff;
}

.dx-staff-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.92);
}

.dx-staff-chip em {
  font-style: normal;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}

.dx-logout-btn {
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: transparent;
  color: #ffffff;
  border-radius: 999px;
  padding: 5px 12px;
  font: 600 12px var(--font-body, 'Inter', sans-serif);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.dx-logout-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.45);
}
</style>
