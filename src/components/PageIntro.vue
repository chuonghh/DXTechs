<script setup lang="ts">
defineProps<{
  category?: string
  eyebrow?: string
  title: string
  description?: string
  simple?: boolean
}>()
</script>

<template>
  <header class="page-intro-editorial">
    <h1>{{ title }}</h1>
    <p v-if="description">{{ description }}</p>
  </header>
</template>

<style scoped>
.page-intro-editorial {
  padding: 20px 0 16px;
  margin-bottom: 8px;
  border-bottom: 1px solid rgba(7, 14, 36, 0.08);
}

h1 {
  margin: 0 0 8px;
  font-family: var(--font-heading, 'Be Vietnam Pro', sans-serif);
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.2;
  color: #070e24;
  font-weight: 700;
  letter-spacing: -0.025em;
  text-wrap: balance;
}

p {
  margin: 0;
  max-width: 68ch;
  color: #475569;
  font-size: 15px;
  line-height: 1.65;
}

@media (max-width: 640px) {
  .page-intro-editorial {
    padding: 16px 0 12px;
  }

  h1 {
    font-size: clamp(24px, 6.4vw, 30px);
    line-height: 1.16;
  }
}
</style>
