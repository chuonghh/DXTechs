<script setup lang="ts">
import { confirmRequest } from './confirm'
import ConfirmDialog from './ConfirmDialog.vue'
</script>

<template>
  <ConfirmDialog v-if="confirmRequest" :key="confirmRequest.title + confirmRequest.message" :request="confirmRequest" />
</template>
