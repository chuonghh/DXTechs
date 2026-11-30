<script setup lang="ts">
// Trạng thái đơn: chấm màu + biểu tượng + chữ (không bao giờ chỉ dùng màu).
import type { OrderStatus } from '../api/orders'
import { STATUS_META } from './format'

defineProps<{ status: OrderStatus }>()
</script>

<template>
  <span class="status-pill" :style="{ '--c': STATUS_META[status].color }">
    <span class="dot" aria-hidden="true">{{ STATUS_META[status].icon }}</span>{{ STATUS_META[status].label }}
  </span>
</template>

<style scoped>
.status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 4px; border-radius: 999px; font-size: 12px; font-weight: 600; color: var(--adm-ink); background: color-mix(in srgb, var(--c) 10%, #fff); border: 1px solid color-mix(in srgb, var(--c) 30%, #fff); white-space: nowrap; }
.dot { width: 18px; height: 18px; display: grid; place-items: center; border-radius: 50%; background: var(--c); color: #fff; font-size: 10px; }
</style>
