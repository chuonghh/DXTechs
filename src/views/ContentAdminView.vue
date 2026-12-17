<script setup lang="ts">
// Quản trị nội dung (CT-C2, ADR-015; giao diện CT-UI đồng bộ với /admin): biên tập viên và admin soạn/đăng bài,
// quản lý ảnh, xử lý đăng ký tư vấn. Quyền thật do server kiểm (policy `content`); editor không thấy đơn hàng/thanh toán.
// Địa chỉ phản ánh trạng thái màn hình: ?tab=topics|media|leads, ?edit=<id> (đang sửa bài), ?new=<loại> (đang soạn bài mới)
// ⇒ F5 giữ nguyên chỗ đang làm, gửi link "sửa bài này" cho đồng nghiệp được.
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink, useRoute, useRouter } from 'vue-router'
import '../admin/admin.css'
import '../content-admin/content-admin.css'
import { contentAdmin, type AdminContentSummary, type AdminPost, type PostType } from '../api'
import ConfirmHost from '../content-admin/ConfirmHost.vue'
import LeadsPanel from '../content-admin/LeadsPanel.vue'
import MediaLibrary from '../content-admin/MediaLibrary.vue'
import PostEditor from '../content-admin/PostEditor.vue'
import PostsPanel from '../content-admin/PostsPanel.vue'
import TopicsPanel from '../content-admin/TopicsPanel.vue'
import { TYPE_LABELS } from '../content-admin/meta'
import { useAuthStore } from '../stores/auth'

type Tab = 'posts' | 'topics' | 'media' | 'leads'
const TABS: Tab[] = ['posts', 'topics', 'media', 'leads']
const POST_TYPES = Object.keys(TYPE_LABELS) as PostType[]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const tab = ref<Tab>(TABS.includes(route.query.tab as Tab) ? (route.query.tab as Tab) : 'posts')
// `session` cố định suốt một lần mở form: tạo bài xong (có id) KHÔNG được dựng lại form — nếu dùng id làm key, Vue dựng lại
// component và mất thông báo "Đã đăng"/trạng thái đang sửa.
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
    summary.value = null // server cũ chưa có endpoint ⇒ ẩn số liệu, phần còn lại vẫn chạy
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
  editing.value = { id, type: 'news', session: ++editorSession }
  window.scrollTo({ top: 0 })
}

function createPost(type: PostType) {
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

// Đồng bộ trạng thái màn hình → địa chỉ (replace: không làm đầy lịch sử trình duyệt, giống trang bán hàng).
watch([tab, editing], () => {
  const query = {
    tab: tab.value === 'posts' ? undefined : tab.value,
    edit: tab.value === 'posts' && editing.value?.id ? editing.value.id : undefined,
    new: tab.value === 'posts' && editing.value && !editing.value.id ? editing.value.type : undefined,
  }
  if (query.tab !== route.query.tab || query.edit !== route.query.edit || query.new !== route.query.new) void router.replace({ query })
})

// Rời khỏi trang biên tập (bấm menu, "Về website"…) khi bài chưa lưu ⇒ hỏi lại. Đóng tab/F5 do PostEditor bắt beforeunload.
onBeforeRouteLeave(() => confirmDiscard())

onMounted(() => void loadSummary())

const tabs = computed(() => [
  { id: 'posts' as Tab, label: 'Bài viết', badge: summary.value?.draft ?? 0, hint: 'bản nháp', tone: 'muted' },
  { id: 'topics' as Tab, label: 'Chủ đề', badge: 0, hint: '', tone: '' },
  { id: 'media' as Tab, label: 'Thư viện ảnh', badge: 0, hint: '', tone: '' },
  { id: 'leads' as Tab, label: 'Đăng ký tư vấn', badge: summary.value?.leadsNew ?? 0, hint: 'đăng ký mới chờ xử lý', tone: 'alert' },
])
const roleLabel = computed(() => (auth.user?.role === 'admin' ? 'Quản trị viên' : 'Biên tập viên'))
const firstName = computed(() => auth.user?.fullName?.split(/\s+/).slice(-1)[0] ?? 'bạn')
</script>

<template>
  <main class="adm adm-page ce-page">
    <header class="adm-hero">
      <div class="hero-copy">
        <span class="eyebrow-pill">Biên tập nội dung · {{ roleLabel }}</span>
        <h1>Quản trị<br />nội dung</h1>
        <p>Chào {{ firstName }}. Tin tức, giải pháp, đào tạo, tài nguyên, thư viện ảnh và đăng ký tư vấn của website ở một nơi.</p>
      </div>
      <div class="hero-links">
        <RouterLink v-if="auth.isAdmin" class="btn-outline" to="/admin">Quản trị bán hàng →</RouterLink>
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
        <PostsPanel v-else :summary="summary" @open="openPost" @create="createPost" @changed="loadSummary" />
      </template>
      <TopicsPanel v-else-if="tab === 'topics'" />
      <section v-else-if="tab === 'media'" class="ce-media-tab">
        <div class="panel-intro">
          <h2>Thư viện ảnh</h2>
          <p>Ảnh dùng cho ảnh bìa và khối ảnh trong bài. Server tự xoá thông tin máy ảnh/vị trí, phát hiện ảnh trùng và không cho xoá ảnh đang được bài dùng.</p>
        </div>
        <MediaLibrary />
      </section>
      <LeadsPanel v-else @changed="loadSummary" />
    </div>

    <ConfirmHost />
  </main>
</template>

<style scoped>
/* Cùng bố cục với AdminView (hero, thanh tab dính) — giữ bản sao nhỏ ở đây thay vì sửa CSS scoped của trang bán hàng. */
.adm-page { min-height: 100vh; padding: 40px clamp(16px, 4vw, 72px) 80px; }
.adm-hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap; margin-bottom: 28px; }
.hero-copy h1 { margin: 18px 0 12px; font: 800 clamp(40px, 5vw, 64px)/1.02 var(--font-heading); text-transform: uppercase; letter-spacing: -0.02em; color: #0b1a38; animation: adm-rise .6s cubic-bezier(.2,.8,.2,1) both; }
.hero-copy p { margin: 0; max-width: 560px; color: var(--adm-ink-2); font-size: 16px; line-height: 1.5; }
.hero-links { display: flex; gap: 8px; flex-wrap: wrap; }
.hero-links a { text-decoration: none; }
.adm-tabs { position: sticky; top: 0; z-index: 35; display: flex; gap: 6px; padding: 6px; margin-bottom: 24px; overflow-x: auto; background: rgba(251, 249, 245, .9); backdrop-filter: blur(10px); border: 1px solid var(--adm-line); border-radius: 999px; width: max-content; max-width: 100%; box-sizing: border-box; }
.adm-tab { position: relative; display: inline-flex; align-items: center; gap: 8px; border: 0; background: transparent; padding: 10px 18px; border-radius: 999px; font: 600 14px var(--font-body); color: var(--adm-ink-2); cursor: pointer; white-space: nowrap; transition: background .25s, color .25s; }
.adm-tab:hover { color: var(--adm-ink); background: #fff; }
.adm-tab.on { background: var(--adm-navy); color: #fff; }
.adm-tab:focus-visible { outline: 2px solid var(--adm-accent); outline-offset: 2px; }
.tab-badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--adm-critical); color: #fff; }
.tab-badge.muted { background: var(--adm-ink-3); }
.adm-tab.on .tab-badge { background: var(--adm-cyan); color: var(--adm-navy); }
/* Chỉ làm mờ dần, KHÔNG dùng transform: phần tử có animation transform trở thành khối chứa của position:fixed
   ⇒ ngăn kéo/hộp thoại bên trong bị nhốt trong vùng nội dung thay vì phủ cả màn hình. */
.adm-body { animation: ce-body-in .3s ease both; }
@keyframes ce-body-in { from { opacity: 0; } }
.ce-media-tab { display: grid; gap: 4px; }
/* Thanh tab dính ở top 0 ⇒ thanh công cụ trình soạn dính ngay dưới nó. */
.ce-page :deep(.ce-bar) { top: 64px; }
.ce-page :deep(.ce-preview) { top: 148px; max-height: calc(100vh - 164px); }
@media (max-width: 640px) { .adm-page { padding-top: 24px; } .ce-page :deep(.ce-bar) { position: static; } }
@media (prefers-reduced-motion: reduce) { .adm-body, .hero-copy h1 { animation: none; } }
</style>
