<script setup lang="ts">
// Trang quản trị bán hàng (Phase 4) — dữ liệu thật từ API admin (server PR-22). Quyền thật do server kiểm tra:
// route guard chỉ để giao diện đúng; tài khoản bị hạ quyền giữa chừng sẽ nhận 403 ở mọi lần gọi.
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import '../admin/admin.css'
import AssistantPanel from '../admin/AssistantPanel.vue'
import AuditPanel from '../admin/AuditPanel.vue'
import CustomersPanel from '../admin/CustomersPanel.vue'
import InventoryPanel from '../admin/InventoryPanel.vue'
import OrderDrawer from '../admin/OrderDrawer.vue'
import OrdersPanel from '../admin/OrdersPanel.vue'
import OverviewPanel from '../admin/OverviewPanel.vue'
import PaymentsPanel from '../admin/PaymentsPanel.vue'
import ProductsPanel from '../admin/ProductsPanel.vue'
import { adminApi, type StockLevel } from '../api'
import { useAuthStore } from '../stores/auth'

type Tab = 'overview' | 'orders' | 'payments' | 'products' | 'inventory' | 'customers' | 'assistant' | 'audit'
const TABS: Tab[] = ['overview', 'orders', 'payments', 'products', 'inventory', 'customers', 'assistant', 'audit']
const LOW_STOCK = 10

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const tab = ref<Tab>(TABS.includes(route.query.tab as Tab) ? (route.query.tab as Tab) : 'overview')
const orderFilter = ref<string | undefined>(typeof route.query.status === 'string' ? route.query.status : undefined)
const stock = ref<StockLevel[]>([])
const stockLoading = ref(false)
const unresolved = ref(0)
const pendingDelivery = ref(0)
const drawerCode = ref<string | null>(null)
const overview = ref<InstanceType<typeof OverviewPanel> | null>(null)
/** Bộ lọc mở sẵn khi chuyển sang tab Nhật ký từ chỗ khác (vd. nút "Nhật ký" của một tài khoản). */
const auditScope = ref<{ entityType?: string; entityId?: string }>({})

async function loadStock() {
  stockLoading.value = true
  try {
    stock.value = await adminApi.stock()
  } catch {
    /* hiện lỗi ở từng panel; số đếm trên tab chỉ là phụ */
  } finally {
    stockLoading.value = false
  }
}
async function loadCounts() {
  try {
    // Tổng thật từ header X-Total-Count — danh sách chỉ trả tối đa 200 khoản cũ nhất nên length có thể thiếu.
    const [payments, paid] = await Promise.all([adminApi.unresolvedPaymentsWithTotal(), adminApi.orders({ status: 'paid', pageSize: 1 })])
    unresolved.value = payments.total
    pendingDelivery.value = paid.total
  } catch {
    /* như trên */
  }
}
onMounted(() => {
  loadStock()
  loadCounts()
})

watch(tab, (t) => {
  router.replace({ query: { ...route.query, tab: t === 'overview' ? undefined : t, status: t === 'orders' ? orderFilter.value : undefined } })
})

function go(t: string, filter?: string) {
  if (t === 'orders') orderFilter.value = filter
  if (t === 'audit') auditScope.value = {}
  tab.value = t as Tab
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function openUserAudit(userId: string) {
  auditScope.value = { entityType: 'user', entityId: userId }
  tab.value = 'audit'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function onChanged() {
  loadStock()
  loadCounts()
  overview.value?.reload()
}

const lowStock = computed(() => stock.value.filter((s) => s.isActive && s.available < LOW_STOCK).length)
const tabs = computed(() => [
  { id: 'overview' as Tab, label: 'Tổng quan', badge: 0 },
  { id: 'orders' as Tab, label: 'Đơn hàng', badge: pendingDelivery.value },
  { id: 'payments' as Tab, label: 'Đối soát', badge: unresolved.value },
  { id: 'products' as Tab, label: 'Sản phẩm & giá', badge: 0 },
  { id: 'inventory' as Tab, label: 'Kho key', badge: lowStock.value },
  { id: 'customers' as Tab, label: 'Khách hàng', badge: 0 },
  { id: 'assistant' as Tab, label: 'Trợ lý AI', badge: 0 },
  { id: 'audit' as Tab, label: 'Nhật ký', badge: 0 },
])
const BADGE_HINT: Partial<Record<Tab, string>> = {
  orders: 'đơn chờ giao tay',
  payments: 'khoản lệch chưa xử lý',
  inventory: 'gói sắp hết key',
}
const firstName = computed(() => auth.user?.fullName?.split(/\s+/).slice(-1)[0] ?? 'Admin')
</script>

<template>
  <main class="adm adm-page">
    <header class="adm-hero">
      <div class="hero-copy">
        <span class="eyebrow-pill">Bảng điều hành · Dữ liệu thời gian thực</span>
        <h1>Quản trị<br />bán hàng</h1>
        <p>Chào {{ firstName }}. Doanh thu, đơn hàng, đối soát chuyển khoản, sản phẩm & giá, kho license key và khách hàng ở một nơi.</p>
      </div>
      <div class="hero-links">
        <RouterLink class="btn-outline" to="/dx-console/content">Quản trị nội dung &amp; AI →</RouterLink>
        <RouterLink class="btn-ghost" to="/">Về trang chủ</RouterLink>
      </div>
    </header>

    <nav class="adm-tabs" aria-label="Khu vực quản trị">
      <button
        v-for="t in tabs"
        :key="t.id"
        type="button"
        class="adm-tab"
        :class="{ on: tab === t.id }"
        :aria-current="tab === t.id ? 'page' : undefined"
        @click="go(t.id)"
      >
        {{ t.label }}
        <span v-if="t.badge" class="tab-badge" :aria-label="`${t.badge} ${BADGE_HINT[t.id] ?? ''}`">{{ t.badge }}</span>
      </button>
    </nav>

    <div class="adm-body">
      <OverviewPanel v-if="tab === 'overview'" ref="overview" :stock="stock" :low-stock-threshold="LOW_STOCK" @go="go" />
      <OrdersPanel v-else-if="tab === 'orders'" :initial-status="orderFilter" @changed="onChanged" />
      <PaymentsPanel v-else-if="tab === 'payments'" @changed="onChanged" @open-order="drawerCode = $event" />
      <ProductsPanel v-else-if="tab === 'products'" @changed="onChanged" />
      <InventoryPanel v-else-if="tab === 'inventory'" :stock="stock" :loading="stockLoading" :low-stock-threshold="LOW_STOCK" @reload="loadStock" />
      <CustomersPanel v-else-if="tab === 'customers'" @audit="openUserAudit" />
      <AssistantPanel v-else-if="tab === 'assistant'" />
      <AuditPanel v-else :key="`${auditScope.entityType ?? ''}:${auditScope.entityId ?? ''}`" :initial-entity-type="auditScope.entityType" :initial-entity-id="auditScope.entityId" />
    </div>

    <OrderDrawer v-if="drawerCode" :code="drawerCode" @close="drawerCode = null" @changed="onChanged" />
  </main>
</template>

<style scoped>
.adm-page { min-height: 100vh; padding: 40px clamp(16px, 4vw, 72px) 80px; }
.adm-hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap; margin-bottom: 28px; }
.hero-copy h1 { margin: 18px 0 12px; font: 800 clamp(40px, 5vw, 64px)/1.02 var(--font-heading); text-transform: uppercase; letter-spacing: -0.02em; color: #0b1a38; animation: adm-rise .6s cubic-bezier(.2,.8,.2,1) both; }
.hero-copy p { margin: 0; max-width: 560px; color: var(--adm-ink-2); font-size: 16px; line-height: 1.5; }
.hero-links { display: flex; gap: 8px; flex-wrap: wrap; }
.hero-links a { text-decoration: none; }
.adm-tabs { position: sticky; top: 0; z-index: 20; display: flex; gap: 6px; padding: 6px; margin-bottom: 24px; overflow-x: auto; background: rgba(251, 249, 245, .9); backdrop-filter: blur(10px); border: 1px solid var(--adm-line); border-radius: 999px; width: max-content; max-width: 100%; }
.adm-tab { position: relative; display: inline-flex; align-items: center; gap: 8px; border: 0; background: transparent; padding: 10px 18px; border-radius: 999px; font: 600 14px var(--font-body); color: var(--adm-ink-2); cursor: pointer; white-space: nowrap; transition: background .25s, color .25s; }
.adm-tab:hover { color: var(--adm-ink); background: #fff; }
.adm-tab.on { background: var(--adm-navy); color: #fff; }
.adm-tab:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.tab-badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--adm-critical); color: #fff; }
.adm-tab.on .tab-badge { background: var(--adm-cyan); color: var(--adm-navy); }
.adm-body { animation: adm-rise .35s ease both; }
@media (max-width: 640px) { .adm-page { padding-top: 24px; } }
</style>
