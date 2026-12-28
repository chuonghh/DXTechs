<script setup lang="ts">
// Quản trị nội dung trên cổng riêng /dx-console/content:
// - Bài viết (gồm hàng đợi Chờ duyệt AI)
// - Tự động AI & Tiêu chuẩn số chữ / SEO (Gemini hằng ngày + Ingest API ngoài)
// - Chủ đề
// - Thư viện ảnh (dán Ctrl+V, tự nén <= 2 MB)
// - Đăng ký tư vấn
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink, useRoute, useRouter } from 'vue-router'
import '../admin/admin.css'
import '../content-admin/content-admin.css'
import { contentAdmin, type AdminContentSummary, type AdminPost, type PostType } from '../api'
import AiAutomationPanel from '../content-admin/AiAutomationPanel.vue'
import ConfirmHost from '../content-admin/ConfirmHost.vue'
import LeadsPanel from '../content-admin/LeadsPanel.vue'
import MediaLibrary from '../content-admin/MediaLibrary.vue'
import PostEditor from '../content-admin/PostEditor.vue'
import PostsPanel from '../content-admin/PostsPanel.vue'
import TopicsPanel from '../content-admin/TopicsPanel.vue'
import { TYPE_LABELS } from '../content-admin/meta'
import { useAuthStore } from '../stores/auth'

type Tab = 'posts' | 'ai' | 'topics' | 'media' | 'leads'
const TABS: Tab[] = ['posts', 'ai', 'topics', 'media', 'leads']
const POST_TYPES = Object.keys(TYPE_LABELS) as PostType[]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const tab = ref<Tab>(TABS.includes(route.query.tab as Tab) ? (route.query.tab as Tab) : 'posts')
const editing = ref<{ id: string | null; type: PostType; session: number } | null>(null)
let editorSession = 0
const editorDirty = ref(false)
const summary = ref<AdminContentSummary | null>(null)

function readEditingFromQuery() {
  const { edit, new: fresh } = route.query
  if (typeof edit === 'string' && edit) editing.value = { id: edit, type: 'news', session: ++editorSession }
  else if (typeof fresh === 'string' && POST_TYPES.includes(fresh as PostType)) editing.value = { id: null, type: fresh as PostType, session: ++editorSession }
}
readEditingFromQuery()

async function loadSummary() {
  try {
    summary.value = await contentAdmin.summary()
  } catch {
    summary.value = null
  }
}

function confirmDiscard(): boolean {
  return !editorDirty.value || window.confirm('Bài đang soạn có thay đổi chưa lưu. Bỏ thay đổi?')
}

function go(t: Tab) {
  if (t === tab.value && !editing.value) return
  if (editing.value && !confirmDiscard()) return
  editorDirty.value = false
  editing.value = null
  tab.value = t
}

function openPost(id: string) {
  tab.value = 'posts'
  editing.value = { id, type: 'news', session: ++editorSession }
  window.scrollTo({ top: 0 })
}

function createPost(type: PostType) {
  tab.value = 'posts'
  editing.value = { id: null, type, session: ++editorSession }
  window.scrollTo({ top: 0 })
}

function onSaved(post: AdminPost) {
  if (editing.value && editing.value.id === null) editing.value = { ...editing.value, id: post.id }
  void loadSummary()
}

function closeEditor() {
  editorDirty.value = false
  editing.value = null
  void loadSummary()
}

watch([tab, editing], () => {
  const query = {
    tab: tab.value === 'posts' ? undefined : tab.value,
    edit: tab.value === 'posts' && editing.value?.id ? editing.value.id : undefined,
    new: tab.value === 'posts' && editing.value && !editing.value.id ? editing.value.type : undefined,
  }
  if (query.tab !== route.query.tab || query.edit !== route.query.edit || query.new !== route.query.new) void router.replace({ query })
})

onBeforeRouteLeave(() => confirmDiscard())

onMounted(() => void loadSummary())

const tabs = computed(() => {
  const pendingAi = summary.value?.pendingReview ?? 0
  const draftCount = summary.value?.draft ?? 0
  return [
    {
      id: 'posts' as Tab,
      label: 'Bài viết & Kiểm duyệt',
      badge: pendingAi > 0 ? pendingAi : draftCount,
      hint: pendingAi > 0 ? 'bài AI chờ duyệt' : 'bản nháp',
      tone: pendingAi > 0 ? 'ai' : 'muted',
    },
    { id: 'ai' as Tab, label: 'AI & Tiêu chuẩn', badge: 0, hint: '', tone: '' },
    { id: 'topics' as Tab, label: 'Chủ đề', badge: 0, hint: '', tone: '' },
    { id: 'media' as Tab, label: 'Thư viện ảnh', badge: 0, hint: '', tone: '' },
    { id: 'leads' as Tab, label: 'Đăng ký tư vấn', badge: summary.value?.leadsNew ?? 0, hint: 'đăng ký mới chờ xử lý', tone: 'alert' },
  ]
})
const roleLabel = computed(() => (auth.user?.role === 'admin' ? 'Quản trị viên' : 'Biên tập viên'))
const firstName = computed(() => auth.user?.fullName?.split(/\s+/).slice(-1)[0] ?? 'bạn')
</script>

<template>
  <main class="adm adm-page ce-page">
    <header class="adm-hero">
      <div class="hero-copy">
        <span class="eyebrow-pill">DX Console · {{ roleLabel }}</span>
        <h1>Quản trị<br />nội dung</h1>
        <p>Chào {{ firstName }}. Kiểm duyệt bài AI hằng ngày, đặt tiêu chuẩn số chữ &amp; SEO, quản lý thư viện ảnh nén tự động ≤ 2 MB và xử lý tư vấn.</p>
      </div>
      <div class="hero-links">
        <RouterLink v-if="auth.isAdmin" class="btn-outline" to="/dx-console/system">Quản trị bán hàng &amp; hệ thống →</RouterLink>
        <RouterLink class="btn-ghost" to="/">Về trang chủ</RouterLink>
      </div>
    </header>

    <nav class="adm-tabs" aria-label="Khu vực quản trị nội dung">
      <button v-for="t in tabs" :key="t.id" type="button" class="adm-tab" :class="{ on: tab === t.id }"
        :aria-current="tab === t.id ? 'page' : undefined" @click="go(t.id)">
        {{ t.label }}
        <span v-if="t.badge" class="tab-badge" :class="t.tone" :aria-label="`${t.badge} ${t.hint}`">{{ t.badge }}</span>
      </button>
    </nav>

    <div :key="tab + (editing ? 'e' : '')" class="adm-body">
      <template v-if="tab === 'posts'">
        <PostEditor v-if="editing" :key="editing.session" :post-id="editing.id" :new-type="editing.type"
          @saved="onSaved" @deleted="closeEditor" @close="closeEditor" @dirty="editorDirty = $event" />
        <PostsPanel v-else :summary="summary" @open="openPost" @create="createPost" @changed="loadSummary" @open-ai="go('ai')" />
      </template>
      <AiAutomationPanel v-else-if="tab === 'ai'" @open-post="openPost" @changed="loadSummary" />
      <TopicsPanel v-else-if="tab === 'topics'" />
      <section v-else-if="tab === 'media'" class="ce-media-tab">
        <div class="panel-intro">
          <h2>Thư viện ảnh</h2>
          <p>Hỗ trợ nhấn <code>Ctrl+V</code> để dán thẳng ảnh đã copy hoặc kéo-thả ảnh tới 25 MB — hệ thống tự chuyển WebP, nén ≤ 2 MB và xoá sạch EXIF/GPS.</p>
        </div>
        <MediaLibrary />
      </section>
      <LeadsPanel v-else @changed="loadSummary" />
    </div>

    <ConfirmHost />
  </main>
</template>

<style scoped>
.adm-page { min-height: 100vh; padding: 40px clamp(16px, 4vw, 72px) 80px; }
.adm-hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap; margin-bottom: 28px; }
.hero-copy h1 { margin: 18px 0 12px; font: 800 clamp(40px, 5vw, 64px)/1.02 var(--font-heading); text-transform: uppercase; letter-spacing: -0.02em; color: #0b1a38; animation: adm-rise .6s cubic-bezier(.2,.8,.2,1) both; }
.hero-copy p { margin: 0; max-width: 580px; color: var(--adm-ink-2); font-size: 16px; line-height: 1.5; }
.hero-links { display: flex; gap: 8px; flex-wrap: wrap; }
.hero-links a { text-decoration: none; }
.adm-tabs { position: sticky; top: 0; z-index: 35; display: flex; gap: 6px; padding: 6px; margin-bottom: 24px; overflow-x: auto; background: rgba(251, 249, 245, .9); backdrop-filter: blur(10px); border: 1px solid var(--adm-line); border-radius: 999px; width: max-content; max-width: 100%; box-sizing: border-box; }
.adm-tab { position: relative; display: inline-flex; align-items: center; gap: 8px; border: 0; background: transparent; padding: 10px 18px; border-radius: 999px; font: 600 14px var(--font-body); color: var(--adm-ink-2); cursor: pointer; white-space: nowrap; transition: background .25s, color .25s; }
.adm-tab:hover { color: var(--adm-ink); background: #fff; }
.adm-tab.on { background: var(--adm-navy); color: #fff; }
.adm-tab:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.tab-badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--adm-critical); color: #fff; }
.tab-badge.muted { background: var(--adm-ink-3); }
.tab-badge.ai { background: #7c3aed; color: #fff; }
.adm-tab.on .tab-badge { background: var(--adm-cyan); color: var(--adm-navy); }
.adm-body { animation: ce-body-in .3s ease both; }
@keyframes ce-body-in { from { opacity: 0; } }
.ce-media-tab { display: grid; gap: 4px; }
.ce-page :deep(.ce-bar) { top: 64px; }
.ce-page :deep(.ce-preview) { top: 148px; max-height: calc(100vh - 164px); }
@media (max-width: 640px) { .adm-page { padding-top: 24px; } .ce-page :deep(.ce-bar) { position: static; } }
@media (prefers-reduced-motion: reduce) { .adm-body, .hero-copy h1 { animation: none; } }
</style>
