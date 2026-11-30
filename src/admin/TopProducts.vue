<script setup lang="ts">
// Top sản phẩm theo doanh thu — thanh ngang một màu (danh mục không có thứ tự ⇒ không tô đậm nhạt theo giá trị).
// Giá trị ghi ở đầu thanh; số lượng bán ở dòng phụ.
import { computed } from 'vue'
import { compactVnd, num, vnd } from './format'

const props = defineProps<{ items: { productName: string; quantity: number; revenueVnd: number }[] }>()
const max = computed(() => Math.max(1, ...props.items.map((i) => i.revenueVnd)))
</script>

<template>
  <ol v-if="items.length" class="top-list">
    <li v-for="(p, i) in items" :key="p.productName" :title="`${p.productName}: ${vnd(p.revenueVnd)} · ${p.quantity} sản phẩm`">
      <div class="row-head">
        <span class="name">{{ p.productName }}</span>
        <strong>{{ compactVnd(p.revenueVnd) }}</strong>
      </div>
      <div class="track">
        <span class="fill" :style="{ width: `${(p.revenueVnd / max) * 100}%`, animationDelay: `${i * 80}ms` }"></span>
      </div>
      <small>{{ num(p.quantity) }} sản phẩm đã bán</small>
    </li>
  </ol>
  <p v-else class="empty-note">Chưa có sản phẩm nào bán được trong kỳ này.</p>
</template>

<style scoped>
.top-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
.row-head { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--adm-ink); }
.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-head strong { font-variant-numeric: tabular-nums; white-space: nowrap; }
.track { height: 10px; margin: 6px 0 4px; border-radius: 0 4px 4px 0; }
.fill { display: block; height: 100%; border-radius: 0 4px 4px 0; background: var(--adm-series-1); transform-origin: left; animation: grow-x .7s cubic-bezier(.2,.8,.2,1) both; }
small { color: var(--adm-ink-3); font-size: 12px; }
.empty-note { color: var(--adm-ink-3); font-size: 14px; }
@keyframes grow-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) { .fill { animation: none; } }
</style>
