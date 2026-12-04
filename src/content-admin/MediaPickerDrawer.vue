<script setup lang="ts">
// Ngăn kéo chọn ảnh từ thư viện (CT-UI) — thay hộp .pe-modal cũ: bẫy focus, Esc/nền/✕ đóng, trả focus về nút đã bấm.
import { ref } from 'vue'
import type { MediaItem } from '../api'
import { useModal } from '../admin/useModal'
import MediaLibrary from './MediaLibrary.vue'

defineProps<{ title: string }>()
const emit = defineEmits<{ picked: [item: MediaItem]; loaded: [items: MediaItem[]]; close: [] }>()
const panel = ref<HTMLElement | null>(null)
const { requestClose } = useModal(panel, { close: () => emit('close') })
</script>

<template>
  <div class="ce-drawer-backdrop" @click.self="requestClose">
    <aside ref="panel" class="ce-drawer wide" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
      <header class="ce-drawer-head">
        <div><span class="eyebrow-pill">Thư viện ảnh</span><h2>{{ title }}</h2></div>
        <button type="button" class="ce-icon-btn" aria-label="Đóng" @click="requestClose">✕</button>
      </header>
      <MediaLibrary pick @picked="emit('picked', $event)" @loaded="emit('loaded', $event)" />
    </aside>
  </div>
</template>
