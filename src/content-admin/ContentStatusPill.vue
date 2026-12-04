<script setup lang="ts">
// Pill trạng thái bài/lead — cùng hình thức với StatusPill của trang bán hàng: chấm màu + biểu tượng + chữ (không chỉ dựa vào màu).
// Không dùng chung StatusPill vì component đó gắn kiểu OrderStatus của 6 panel bán hàng đã kiểm thử.
defineProps<{ meta: { label: string; icon: string; color: string } }>()
</script>

<template>
  <span class="status-pill" :style="{ '--c': meta.color }">
    <span class="dot" aria-hidden="true">{{ meta.icon }}</span>{{ meta.label }}
  </span>
</template>

<style scoped>
.status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 4px; border-radius: 999px; font-size: 12px; font-weight: 600; color: var(--adm-ink); background: color-mix(in srgb, var(--c) 10%, #fff); border: 1px solid color-mix(in srgb, var(--c) 30%, #fff); white-space: nowrap; }
.dot { width: 18px; height: 18px; display: grid; place-items: center; border-radius: 50%; background: var(--c); color: #fff; font-size: 10px; }
</style>
