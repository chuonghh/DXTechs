<script setup lang="ts">
// Hiển thị thống nhất một dãy đoạn chữ (Span[]) cho mọi loại khối (paragraph, list, callout, quote, faq).
// Không dùng v-html: mọi chữ đi qua nội suy {{ }} của Vue (tự escape XSS). Liên kết nội bộ dùng RouterLink;
// liên kết ngoài chỉ https:// (server đã kiểm) kèm rel="noopener noreferrer".
import type { Span } from '../api'

defineProps<{
  spans: Span[]
}>()

function isInternal(href: string | undefined): href is string {
  return !!href && href.startsWith('/') && !href.startsWith('//')
}

function isExternal(href: string | undefined): href is string {
  return !!href && href.startsWith('https://')
}

function spanKey(span: Span, index: number) {
  return `${index}:${span.text.slice(0, 20)}`
}
</script>

<template>
  <template v-for="(span, i) in spans" :key="spanKey(span, i)">
    <RouterLink
      v-if="isInternal(span.href)"
      :to="span.href"
      :class="{ 'cb-bold': span.bold, 'cb-italic': span.italic }"
    >{{ span.text }}</RouterLink>
    <a
      v-else-if="isExternal(span.href)"
      :href="span.href"
      target="_blank"
      rel="noopener noreferrer"
      :class="{ 'cb-bold': span.bold, 'cb-italic': span.italic }"
    >{{ span.text }}</a>
    <strong v-else-if="span.bold && !span.italic">{{ span.text }}</strong>
    <em v-else-if="span.italic && !span.bold">{{ span.text }}</em>
    <strong v-else-if="span.bold && span.italic"><em>{{ span.text }}</em></strong>
    <template v-else>{{ span.text }}</template>
  </template>
</template>

<style scoped>
.cb-bold { font-weight: 700; }
.cb-italic { font-style: italic; }
</style>
