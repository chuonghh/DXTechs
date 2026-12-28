<script setup lang="ts">
// Soạn một bài (CT-C2, giao diện CT-UI): tạo nháp → sửa (mỗi lần lưu là một phiên bản) → đăng ngay / hẹn giờ → huỷ đăng / lưu trữ / xoá.
// Hai người sửa cùng lúc: server trả 409 cho người lưu sau ⇒ báo và cho tải lại bản mới (không ghi đè lặng lẽ).
// CT-UI: thanh công cụ dính + Ctrl/⌘+S, chế độ Soạn / Chia đôi / Xem trước, thẻ bên phải gập được, chống mất bài
// (hỏi khi rời trang + bản nháp cục bộ), SEO có đếm ký tự và xem trước kết quả tìm kiếm.
// Các hàm nghiệp vụ (run, save, publishNow, schedule, unpublish, archive, changeSlug, restore…) giữ nguyên như CT-C2.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ContentBlocks from '../components/ContentBlocks.vue'
import {
  ApiError,
  contentAdmin,
  type AdminPost,
  type AdminPostRow,
  type AdminTopic,
  type CourseSession,
  type EditorialStandardsInput,
  type MediaItem,
  type MediaRef,
  type PostInput,
  type PostType,
  type RevisionRow,
} from '../api'
import BlockEditor from './BlockEditor.vue'
import { askConfirm } from './confirm'
import ContentStatusPill from './ContentStatusPill.vue'
import { clearDraft, draftKey, readDraft, writeDraft, type LocalDraft } from './localDraft'
import MediaPickerDrawer from './MediaPickerDrawer.vue'
import { clock, dateTime, DISPLAY_STATUS, displayStatus, PUBLIC_PATH, SOURCE_META, TYPE_LABELS } from './meta'
import { suggestSlug, toContentBlocks, toEditBlock, type EditBlock } from './blocks'
import { extractClipboardImages, formatBytes, MAX_STORED_IMAGE_BYTES, prepareImageForUpload } from './imageProcessor'
import { analyzeSeoAi, buildSeoAiStarterBlocks, DEFAULT_EDITORIAL_STANDARDS } from './seoAi'
import { useContentStore } from '../stores/content'

const props = defineProps<{ postId: string | null; newType: PostType }>()
const emit = defineEmits<{ saved: [post: AdminPost]; deleted: []; close: []; dirty: [value: boolean] }>()

const standards = ref<EditorialStandardsInput>({ ...DEFAULT_EDITORIAL_STANDARDS })
const seoTitleMax = computed(() => standards.value.seoTitleMaxChars)
const seoDescMax = computed(() => standards.value.seoDescMaxChars)

const post = ref<AdminPost | null>(null)
const type = ref<PostType>(props.newType)
const slug = ref('')
const slugTouched = ref(false)
const title = ref('')
const excerpt = ref('')
const label = ref('')
const keyPoints = ref('')
const topicId = ref<string | null>(null)
const parentId = ref<string | null>(null)
const coverMediaId = ref<string | null>(null)
const coverImageAlt = ref('')
const seoTitle = ref('')
const seoDescription = ref('')
const focusKeyword = ref('')
const sortOrder = ref(0)
const isFeatured = ref(false)
const blocks = ref<EditBlock[]>([])
const scheduleAt = ref('')
const newSlug = ref('')

const topics = ref<AdminTopic[]>([])
const parents = ref<AdminPostRow[]>([])
const revisions = ref<RevisionRow[]>([])
const sessions = ref<CourseSession[]>([])
const media = ref<Record<string, MediaItem>>({})
const picker = ref<null | { target: 'cover' } | { target: 'block'; blockId: string }>(null)

const busy = ref(false)
const loaded = ref(!props.postId)
const message = ref('')
const error = ref('')
const conflict = ref(false)
const dirty = ref(false)
const lastSavedAt = ref<Date | null>(null)
const draftOffer = ref<LocalDraft | null>(null)
const publishMenu = ref<HTMLDetailsElement | null>(null)

type ViewMode = 'edit' | 'split' | 'preview'
const viewMode = ref<ViewMode>(typeof window !== 'undefined' && window.innerWidth >= 1280 ? 'split' : 'edit')
const VIEW_MODES: { id: ViewMode; label: string }[] = [
  { id: 'edit', label: 'Soạn' },
  { id: 'split', label: 'Chia đôi' },
  { id: 'preview', label: 'Xem trước' },
]

const isNew = computed(() => !post.value)
const canSave = computed(() => !busy.value && !!title.value.trim() && (!isNew.value || !!slug.value))
const canHaveParent = computed(() => type.value === 'solution' || type.value === 'training')
const status = computed(() => (post.value ? displayStatus(post.value) : 'draft'))
const statusMeta = computed(() => (post.value ? DISPLAY_STATUS[status.value] : { label: 'Bài mới', icon: '+', color: '#0062ff' }))
const scheduledText = computed(() =>
  status.value === 'scheduled' && post.value?.publishedAt ? `Lên web lúc ${dateTime(post.value.publishedAt)}` : '')
const saveState = computed(() => {
  if (busy.value) return 'Đang lưu…'
  if (dirty.value) return isNew.value ? 'Chưa tạo — chưa lưu' : 'Có thay đổi chưa lưu'
  if (lastSavedAt.value) return `Đã lưu lúc ${clock(lastSavedAt.value)}`
  return post.value ? `Sửa lần cuối ${dateTime(post.value.updatedAt)}` : ''
})
const publicUrl = computed(() =>
  post.value && status.value === 'live' && PUBLIC_PATH[type.value] ? PUBLIC_PATH[type.value]! + post.value.slug : null)
const previewMedia = computed<Record<string, MediaRef>>(() =>
  Object.fromEntries(Object.values(media.value).map((m) => [m.id, { url: m.url, width: m.width, height: m.height }])))
const previewBlocks = computed(() => toContentBlocks(blocks.value))
const coverUrl = computed(() => (coverMediaId.value ? media.value[coverMediaId.value]?.url : null) ?? post.value?.coverImageUrl ?? null)

// SEO: giá trị rỗng ⇒ web dùng tiêu đề / tóm tắt — hiện giá trị dự phòng mờ để người soạn biết Google sẽ thấy gì.
const seoTitleShown = computed(() => seoTitle.value.trim() || title.value.trim() || 'Tiêu đề bài viết')
const seoDescShown = computed(() => seoDescription.value.trim() || excerpt.value.trim() || 'Mô tả ngắn hiển thị dưới tiêu đề trong kết quả tìm kiếm.')
const seoPath = computed(() => `dxtechs.com${PUBLIC_PATH[type.value] ?? '/'}${post.value?.slug ?? slug.value}`)
const seoAiReport = computed(() =>
  analyzeSeoAi(
    {
      title: title.value,
      slug: post.value?.slug ?? slug.value,
      excerpt: excerpt.value,
      seoTitle: seoTitle.value,
      seoDescription: seoDescription.value,
      keyPoints: keyPoints.value.split('\n').map((l) => l.trim()).filter(Boolean),
      blocks: previewBlocks.value,
      keyword: focusKeyword.value,
      hasCover: !!coverUrl.value,
    },
    standards.value,
  ),
)
const wm = computed(() => seoAiReport.value.metrics)
const inRange = (val: number, min: number, max: number) => val >= min && val <= max

function quickFillSeoMeta() {
  if (!seoTitle.value.trim() && title.value.trim()) {
    seoTitle.value = `${title.value.trim().slice(0, 50)} | DXTechs`.slice(0, 60)
  }
  if (!seoDescription.value.trim() && excerpt.value.trim()) {
    seoDescription.value = excerpt.value.trim().slice(0, 155)
  }
  if (!keyPoints.value.trim() && title.value.trim()) {
    const kw = focusKeyword.value.trim() || title.value.trim()
    keyPoints.value = [
      `Giải thích khái niệm và vai trò cốt lõi của ${kw}`,
      `Quy trình triển khai chuẩn giúp doanh nghiệp tiết kiệm thời gian`,
      `Lưu ý thực tế và tiêu chí lựa chọn giải pháp tại DXTechs`,
    ].join('\n')
  }
}

function insertSeoAiTemplate() {
  const starter = buildSeoAiStarterBlocks(title.value, focusKeyword.value)
  if (!blocks.value.length || window.confirm('Chèn bộ khung SEO AI (Tóm tắt nhanh + H2 câu hỏi + FAQ Schema + CTA) vào cuối bài?')) {
    blocks.value = [...blocks.value, ...starter]
    quickFillSeoMeta()
  }
}

function fill(p: AdminPost) {
  post.value = p
  type.value = p.type
  slug.value = p.slug
  newSlug.value = p.slug
  title.value = p.title
  excerpt.value = p.excerpt ?? ''
  label.value = p.label ?? ''
  keyPoints.value = p.keyPoints.join('\n')
  topicId.value = p.topicId
  parentId.value = p.parentId
  coverMediaId.value = p.coverMediaId
  coverImageAlt.value = p.coverImageAlt ?? ''
  seoTitle.value = p.seoTitle ?? ''
  seoDescription.value = p.seoDescription ?? ''
  focusKeyword.value = p.targetKeyword ?? focusKeyword.value
  sortOrder.value = p.sortOrder
  isFeatured.value = p.isFeatured
  blocks.value = p.blocks.map(toEditBlock)
  conflict.value = false
  queueMicrotask(() => { dirty.value = false })
}

function input(): PostInput {
  return {
    title: title.value.trim(),
    excerpt: excerpt.value.trim() || null,
    label: label.value.trim() || null,
    blocks: toContentBlocks(blocks.value),
    keyPoints: keyPoints.value.split('\n').map((l) => l.trim()).filter(Boolean),
    topicId: topicId.value,
    parentId: canHaveParent.value ? parentId.value : null,
    coverMediaId: coverMediaId.value,
    coverImageAlt: coverImageAlt.value.trim() || null,
    seoTitle: seoTitle.value.trim() || null,
    seoDescription: seoDescription.value.trim() || null,
    sortOrder: sortOrder.value,
    isFeatured: isFeatured.value,
    targetKeyword: focusKeyword.value.trim() || null,
  }
}

/** Đổ nội dung từ bản nháp cục bộ vào form (không gửi server — người soạn tự bấm Lưu). */
function applyInput(c: PostInput, draftSlug: string) {
  title.value = c.title
  excerpt.value = c.excerpt ?? ''
  label.value = c.label ?? ''
  keyPoints.value = c.keyPoints.join('\n')
  topicId.value = c.topicId
  parentId.value = c.parentId
  coverMediaId.value = c.coverMediaId
  coverImageAlt.value = c.coverImageAlt ?? ''
  seoTitle.value = c.seoTitle ?? ''
  seoDescription.value = c.seoDescription ?? ''
  sortOrder.value = c.sortOrder
  isFeatured.value = c.isFeatured
  blocks.value = c.blocks.map(toEditBlock)
  if (isNew.value && draftSlug) {
    slug.value = draftSlug
    slugTouched.value = true
  }
  queueMicrotask(() => { dirty.value = true })
}

function describe(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 409 && e.problem?.code === 'content.edit_conflict') {
      conflict.value = true
      return 'Bài vừa được người khác lưu sau khi bạn mở. Chép nội dung của bạn ra (nút bên cạnh) rồi tải lại bản mới để sửa tiếp.'
    }
    const fields = Object.entries(e.problem?.errors ?? {}).map(([k, v]) => `${k}: ${v.join(' ')}`)
    return fields.length ? `${e.message} ${fields.join(' · ')}` : e.message
  }
  return 'Lỗi kết nối, vui lòng thử lại.'
}

const currentKey = computed(() => draftKey(post.value?.id ?? null, type.value))

async function run(action: () => Promise<AdminPost | void>, done: string) {
  busy.value = true
  error.value = ''
  message.value = ''
  if (publishMenu.value) publishMenu.value.open = false
  const keyBefore = currentKey.value
  try {
    const result = await action()
    useContentStore().invalidate('all')
    if (result) {
      fill(result)
      emit('saved', result)
      void loadRevisions()
    }
    clearDraft(keyBefore)
    clearDraft(currentKey.value)
    draftOffer.value = null
    lastSavedAt.value = new Date()
    message.value = done
  } catch (e) {
    error.value = describe(e)
  } finally {
    busy.value = false
  }
}

const save = () => run(async () => {
  if (isNew.value) return contentAdmin.createPost(type.value, slug.value.trim(), input())
  return contentAdmin.updatePost(post.value!.id, post.value!.version, input())
}, 'Đã lưu.')

const publishNow = () => run(async () => {
  const saved = dirty.value || isNew.value ? await saveSilently() : post.value!
  return contentAdmin.publish(saved.id, saved.version)
}, 'Đã đăng — hiển thị trên web trong vòng 1 phút.')

const schedule = () => run(async () => {
  if (!scheduleAt.value) throw new ApiError(400, 'Chọn ngày giờ đăng.')
  const saved = dirty.value || isNew.value ? await saveSilently() : post.value!
  return contentAdmin.publish(saved.id, saved.version, new Date(scheduleAt.value).toISOString())
}, 'Đã hẹn giờ đăng.')

async function saveSilently(): Promise<AdminPost> {
  const saved = isNew.value
    ? await contentAdmin.createPost(type.value, slug.value.trim(), input())
    : await contentAdmin.updatePost(post.value!.id, post.value!.version, input())
  fill(saved)
  return saved
}

const unpublish = () => run(() => contentAdmin.unpublish(post.value!.id, post.value!.version), 'Đã chuyển về bản nháp (gỡ khỏi web).')
const archive = () => run(() => contentAdmin.archive(post.value!.id, post.value!.version), 'Đã lưu trữ (gỡ khỏi web).')
const approveNow = () => run(async () => {
  const saved = dirty.value || isNew.value ? await saveSilently() : post.value!
  return contentAdmin.approve(saved.id, saved.version)
}, 'Đã duyệt & xuất bản bài viết lên website!')
const rejectReview = (moveToDraft: boolean) => run(
  () => contentAdmin.reject(post.value!.id, post.value!.version, moveToDraft),
  moveToDraft ? 'Đã chuyển bài AI về Bản nháp để chỉnh sửa thêm.' : 'Đã từ chối và chuyển bài vào Lưu trữ.',
)
const changeSlug = () => run(() => contentAdmin.changeSlug(post.value!.id, post.value!.version, newSlug.value.trim()),
  'Đã đổi địa chỉ — địa chỉ cũ tự chuyển sang địa chỉ mới.')

async function remove() {
  if (!post.value) return
  const ok = await askConfirm({
    title: 'Xoá bài viết?',
    message: `"${post.value.title}" sẽ bị gỡ khỏi web và khỏi danh sách. Chỉ quản trị hệ thống khôi phục được.`,
    confirmLabel: 'Xoá bài',
    danger: true,
  })
  if (!ok) return
  await run(async () => { await contentAdmin.deletePost(post.value!.id, post.value!.version) }, 'Đã xoá.')
  if (!error.value) {
    dirty.value = false
    emit('deleted')
  }
}

async function reload() {
  if (!post.value) return
  await run(() => contentAdmin.getPost(post.value!.id), 'Đã tải bản mới nhất.')
}

async function restore(rev: RevisionRow) {
  const ok = await askConfirm({
    title: 'Khôi phục phiên bản?',
    message: `Nội dung sẽ trở về bản lưu lúc ${dateTime(rev.savedAt)}. Bản hiện tại vẫn còn trong lịch sử, có thể khôi phục lại.`,
    confirmLabel: 'Khôi phục',
  })
  if (ok) await run(() => contentAdmin.restore(post.value!.id, rev.id, post.value!.version), `Đã khôi phục phiên bản lúc ${dateTime(rev.savedAt)}.`)
}

const copied = ref(false)
async function copyMine() {
  try {
    await navigator.clipboard.writeText(JSON.stringify({ slug: slug.value, ...input() }, null, 2))
    copied.value = true
  } catch {
    error.value = 'Trình duyệt chặn sao chép — hãy tự chọn và chép nội dung trước khi tải lại.'
  }
}

async function loadRevisions() {
  revisions.value = post.value ? await contentAdmin.revisions(post.value.id).catch(() => []) : []
  if (post.value?.type === 'training') sessions.value = await contentAdmin.sessions(post.value.id).catch(() => [])
}

async function loadLookups() {
  const [tp, std] = await Promise.all([
    contentAdmin.topics(type.value).catch(() => []),
    contentAdmin.getStandards().catch(() => null),
  ])
  topics.value = tp
  if (std) standards.value = std
  parents.value = canHaveParent.value
    ? (await contentAdmin.listPosts({ type: type.value, limit: 100 }).catch(() => ({ items: [] }))).items
        .filter((p) => p.parentId === null && p.id !== post.value?.id)
    : []
}

function onPicked(item: MediaItem) {
  media.value = { ...media.value, [item.id]: item }
  const p = picker.value
  if (p?.target === 'cover') {
    coverMediaId.value = item.id
    if (!coverImageAlt.value && item.altDefault) coverImageAlt.value = item.altDefault
  } else if (p?.target === 'block') {
    const block = blocks.value.find((b) => b.id === p.blockId)
    if (block) {
      block.mediaId = item.id
      if (!block.alt && item.altDefault) block.alt = item.altDefault
    }
  }
  picker.value = null
}

function onMediaLoaded(items: MediaItem[]) {
  media.value = { ...media.value, ...Object.fromEntries(items.map((m) => [m.id, m])) }
}

function onInlineMediaUploaded(item: MediaItem) {
  media.value = { ...media.value, [item.id]: item }
}

const coverUploading = ref(false)
async function uploadCoverFile(rawFile: File) {
  if (coverUploading.value) return
  coverUploading.value = true
  error.value = ''
  try {
    const prepared = await prepareImageForUpload(rawFile, MAX_STORED_IMAGE_BYTES)
    const item = await contentAdmin.uploadMedia(prepared.file, coverImageAlt.value.trim() || undefined)
    media.value = { ...media.value, [item.id]: item }
    coverMediaId.value = item.id
    if (!coverImageAlt.value && item.altDefault) coverImageAlt.value = item.altDefault
    message.value = prepared.converted
      ? `Đã đặt ảnh bìa (${item.width}×${item.height} · tự nén ${formatBytes(prepared.originalBytes)} → ${formatBytes(item.bytes)}).`
      : `Đã đặt ảnh bìa (${item.width}×${item.height} · ${formatBytes(item.bytes)}).`
  } catch (e) {
    error.value = e instanceof ApiError ? describe(e) : e instanceof Error ? e.message : 'Không tải được ảnh bìa.'
  } finally {
    coverUploading.value = false
  }
}

function onCoverPaste(e: ClipboardEvent) {
  const imgs = extractClipboardImages(e)
  if (!imgs.length) return
  e.preventDefault()
  void uploadCoverFile(imgs[0]!)
}

function onCoverDrop(e: DragEvent) {
  const f = e.dataTransfer?.files?.[0]
  if (!f || !f.type.startsWith('image/')) return
  e.preventDefault()
  void uploadCoverFile(f)
}

// ---------- Tạo nhanh chủ đề ngay trong trình soạn ----------
const quickTopicOpen = ref(false)
const quickTopicName = ref('')
const quickTopicSlug = ref('')
const quickTopicSlugTouched = ref(false)
const quickTopicParentId = ref<string | null>(null)
const quickTopicBusy = ref(false)

watch(quickTopicName, (n) => {
  if (!quickTopicSlugTouched.value) quickTopicSlug.value = suggestSlug(n)
})

function toggleQuickTopic() {
  quickTopicOpen.value = !quickTopicOpen.value
  quickTopicName.value = ''
  quickTopicSlug.value = ''
  quickTopicSlugTouched.value = false
  quickTopicParentId.value = null
}

async function createQuickTopic() {
  if (!quickTopicName.value.trim() || !quickTopicSlug.value.trim() || quickTopicBusy.value) return
  quickTopicBusy.value = true
  error.value = ''
  try {
    const created = await contentAdmin.createTopic({
      type: type.value,
      name: quickTopicName.value.trim(),
      slug: quickTopicSlug.value.trim(),
      description: null,
      parentId: quickTopicParentId.value,
      sortOrder: 0,
      isActive: true,
    })
    topics.value = [...topics.value, created]
    topicId.value = created.id
    useContentStore().invalidate('all')
    quickTopicOpen.value = false
    message.value = `Đã tạo và chọn chủ đề "${created.name}".`
  } catch (e) {
    error.value = describe(e)
  } finally {
    quickTopicBusy.value = false
  }
}

// ---------- Lịch khai giảng (bài đào tạo) ----------
const sessionForm = ref({ startsOn: '', endsOn: '', format: 'online' as CourseSession['format'], location: '', seats: '', priceVnd: '', status: 'open' as CourseSession['status'] })

async function addSession() {
  if (!post.value || !sessionForm.value.startsOn) return
  const f = sessionForm.value
  try {
    await contentAdmin.createSession(post.value.id, {
      startsOn: f.startsOn, endsOn: f.endsOn || null, format: f.format, location: f.location.trim() || null,
      seats: f.seats ? Number(f.seats) : null, priceVnd: f.priceVnd ? Number(f.priceVnd) : null, status: f.status,
    })
    sessionForm.value = { ...sessionForm.value, startsOn: '', endsOn: '', location: '' }
    sessions.value = await contentAdmin.sessions(post.value.id)
  } catch (e) {
    error.value = describe(e)
  }
}

async function setSessionStatus(s: CourseSession, status: CourseSession['status']) {
  try {
    const { id: _id, postId: _postId, ...rest } = s
    await contentAdmin.updateSession(s.id, { ...rest, status })
    sessions.value = await contentAdmin.sessions(s.postId)
  } catch (e) {
    error.value = describe(e)
  }
}

// ---------- Chống mất bài ----------
function requestClose() {
  if (dirty.value && !window.confirm('Bài có thay đổi chưa lưu. Bỏ thay đổi và quay về danh sách?')) return
  if (dirty.value) clearDraft(currentKey.value)
  dirty.value = false
  emit('close')
}

function discardDraft() {
  if (draftOffer.value) clearDraft(currentKey.value)
  draftOffer.value = null
}

function restoreDraft() {
  const d = draftOffer.value
  if (!d) return
  applyInput(d.content, d.slug)
  draftOffer.value = null
  message.value = 'Đã khôi phục bản nháp trên máy này — kiểm tra lại rồi bấm Lưu.'
}

function offerDraft() {
  const d = readDraft(currentKey.value)
  if (!d) return
  // Bản nháp giống hệt nội dung đang có ⇒ không cần hỏi.
  if (JSON.stringify(d.content) === JSON.stringify(input())) {
    clearDraft(currentKey.value)
    return
  }
  draftOffer.value = d
}

let draftTimer: ReturnType<typeof setTimeout> | undefined
function scheduleDraftWrite() {
  clearTimeout(draftTimer)
  draftTimer = setTimeout(() => {
    if (!dirty.value || !loaded.value) return
    writeDraft(currentKey.value, {
      version: post.value?.version ?? null, savedAt: new Date().toISOString(), type: type.value, slug: slug.value, content: input(),
    })
  }, 1500)
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (!dirty.value) return
  e.preventDefault()
  e.returnValue = ''
}

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (canSave.value) void save()
  }
}

watch(title, (t) => { if (isNew.value && !slugTouched.value) slug.value = suggestSlug(t) })
watch([title, excerpt, label, keyPoints, topicId, parentId, coverMediaId, coverImageAlt, seoTitle, seoDescription, focusKeyword, sortOrder, isFeatured, blocks],
  () => {
    dirty.value = true
    scheduleDraftWrite()
  }, { deep: true })
watch(dirty, (d) => emit('dirty', d))
watch(type, () => {
  // Đổi loại khi tạo bài mới ⇒ chủ đề/bài cha cũ không còn hợp lệ. (Bài đã có: loại cố định, chỉ nạp lại danh sách.)
  if (isNew.value) { topicId.value = null; parentId.value = null }
  quickTopicOpen.value = false
  void loadLookups()
})

onMounted(async () => {
  window.addEventListener('beforeunload', onBeforeUnload)
  window.addEventListener('keydown', onKeydown)
  if (props.postId) {
    busy.value = true
    try {
      fill(await contentAdmin.getPost(props.postId))
    } catch (e) {
      error.value = describe(e)
    } finally {
      busy.value = false
    }
  }
  loaded.value = true
  queueMicrotask(offerDraft)
  await Promise.all([loadLookups(), loadRevisions()])
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(draftTimer)
  emit('dirty', false)
})
</script>

<template>
  <section class="post-editor" :class="`mode-${viewMode}`">
    <!-- Thanh công cụ dính: nút Lưu luôn trong tầm tay khi cuộn. -->
    <header class="ce-bar">
      <button type="button" class="btn-ghost ce-back" @click="requestClose">← Danh sách</button>
      <div class="ce-bar-state">
        <span class="ce-bar-type">{{ TYPE_LABELS[type] }}</span>
        <ContentStatusPill :meta="statusMeta" />
        <span class="ce-save-state" :class="{ warn: dirty }" role="status">{{ saveState }}</span>
      </div>
      <div class="ce-modes" role="group" aria-label="Chế độ xem">
        <button v-for="m in VIEW_MODES" :key="m.id" type="button" class="chip" :class="{ on: viewMode === m.id }"
          :aria-pressed="viewMode === m.id" @click="viewMode = m.id">{{ m.label }}</button>
      </div>
      <div class="ce-bar-actions">
        <button
          v-if="post?.status === 'pending_review'"
          type="button"
          class="btn-primary ce-approve-top"
          :disabled="!canSave"
          @click="approveNow"
        >
          ✓ Duyệt &amp; đăng ngay
        </button>
        <button type="button" class="btn-outline" :disabled="!canSave" title="Ctrl/⌘ + S" @click="save">{{ isNew ? 'Tạo bản nháp' : 'Lưu' }}</button>
        <details ref="publishMenu" class="ce-menu">
          <summary class="btn-primary" role="button">{{ post?.status === 'pending_review' ? 'Tuỳ chọn duyệt ▾' : 'Đăng ▾' }}</summary>
          <div class="ce-menu-panel" role="menu">
            <button type="button" class="ce-menu-item" role="menuitem" :disabled="!canSave" @click="publishNow">▲ Lưu &amp; đăng ngay</button>
            <div class="ce-menu-sep" />
            <label class="ce-field ce-menu-schedule">Hẹn giờ đăng
              <input v-model="scheduleAt" class="ce-input" type="datetime-local" />
            </label>
            <button type="button" class="ce-menu-item" role="menuitem" :disabled="!canSave || !scheduleAt" @click="schedule">⏱ Lưu &amp; hẹn giờ</button>
            <template v-if="post">
              <div class="ce-menu-sep" />
              <button v-if="post.status === 'pending_review'" type="button" class="ce-menu-item" role="menuitem" :disabled="busy" @click="rejectReview(true)">✎ Chuyển về Bản nháp thường</button>
              <button v-if="post.status === 'pending_review'" type="button" class="ce-menu-item" role="menuitem" :disabled="busy" @click="rejectReview(false)">✕ Từ chối (Lưu trữ)</button>
              <button v-if="post.status === 'published'" type="button" class="ce-menu-item" role="menuitem" :disabled="busy" @click="unpublish">↩ Gỡ khỏi web (về nháp)</button>
              <button v-if="post.status !== 'archived' && post.status !== 'pending_review'" type="button" class="ce-menu-item" role="menuitem" :disabled="busy" @click="archive">▢ Lưu trữ</button>
            </template>
          </div>
        </details>
      </div>
    </header>

    <div v-if="post?.status === 'pending_review'" class="ce-ai-review-banner" role="region" aria-label="Kiểm duyệt bài AI">
      <div class="ce-ai-review-copy">
        <strong>✦ Bài viết đang chờ kiểm duyệt ({{ post.source ? SOURCE_META[post.source]?.label : 'AI tự động' }})</strong>
        <span>
          Điểm đạt chuẩn số chữ &amp; SEO hiện tại: <b>{{ seoAiReport.score }}/100</b>
          <template v-if="focusKeyword"> · Từ khoá mục tiêu: <b>{{ focusKeyword }}</b></template>.
          Bài viết này chưa hiển thị với khách truy cập cho tới khi bạn bấm Duyệt.
        </span>
      </div>
      <div class="ce-ai-review-actions">
        <button type="button" class="btn-primary" :disabled="!canSave" @click="approveNow">✓ Duyệt &amp; Đăng ngay</button>
        <button type="button" class="btn-outline" :disabled="busy" @click="rejectReview(true)">✎ Giữ làm nháp</button>
        <button type="button" class="btn-outline danger" :disabled="busy" @click="rejectReview(false)">✕ Từ chối</button>
      </div>
    </div>

    <p v-if="error" class="adm-alert ce-msg" role="alert">
      <span>{{ error }}</span>
      <template v-if="conflict">
        <button type="button" class="btn-outline" @click="copyMine">{{ copied ? 'Đã chép ✓' : 'Chép nội dung của tôi' }}</button>
        <button type="button" class="btn-primary" @click="reload">Tải lại bản mới</button>
      </template>
    </p>
    <p v-else-if="message" class="adm-ok ce-msg" role="status">{{ message }}</p>
    <p v-if="draftOffer" class="ce-draft-offer ce-msg" role="status">
      <span>
        Có bản nháp chưa lưu trên máy này lúc <strong>{{ dateTime(draftOffer.savedAt) }}</strong>.
        <template v-if="post && draftOffer.version !== post.version"> Bài đã được lưu bản mới hơn kể từ đó — khôi phục sẽ thay nội dung trong form (chưa lưu lên server).</template>
      </span>
      <button type="button" class="btn-primary" @click="restoreDraft">Khôi phục</button>
      <button type="button" class="btn-ghost" @click="discardDraft">Bỏ</button>
    </p>

    <div class="ce-layout">
      <div v-show="viewMode !== 'preview'" class="ce-main">
        <div class="ce-paper">
          <label v-if="isNew" class="ce-field">Loại nội dung
            <select v-model="type" class="ce-input"><option v-for="(l, t) in TYPE_LABELS" :key="t" :value="t">{{ l }}</option></select>
          </label>
          <textarea v-model="title" class="ce-title" rows="1" maxlength="200" required placeholder="Tiêu đề bài viết" aria-label="Tiêu đề" @keydown.enter.prevent />
          <div class="ce-word-bar">
            <span :class="{ ok: inRange(wm.titleWords, standards.titleMinWords, standards.titleMaxWords) && title.trim().length <= standards.titleMaxChars, warn: title.trim().length > 0 && (!inRange(wm.titleWords, standards.titleMinWords, standards.titleMaxWords) || title.trim().length > standards.titleMaxChars) }">
              Tiêu đề: <b>{{ wm.titleWords }}</b> chữ (chuẩn {{ standards.titleMinWords }}–{{ standards.titleMaxWords }} chữ · {{ title.trim().length }}/{{ standards.titleMaxChars }} ký tự)
            </span>
          </div>
          <div v-if="isNew" class="ce-slug">
            <span class="ce-slug-prefix mono">{{ PUBLIC_PATH[type] ?? '/' }}</span>
            <input v-model="slug" class="ce-input mono" maxlength="150" pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-label="Địa chỉ (slug)" @input="slugTouched = true" />
            <small class="ce-hint">Địa chỉ cố định sau khi tạo (đổi sau được, địa chỉ cũ tự chuyển hướng).</small>
          </div>
          <div v-else class="ce-slug">
            <span class="ce-slug-prefix mono">{{ PUBLIC_PATH[type] ?? '/' }}</span>
            <input v-model="newSlug" class="ce-input mono" maxlength="150" aria-label="Địa chỉ (slug)" />
            <button type="button" class="btn-outline" :disabled="busy || newSlug === slug" @click="changeSlug">Đổi địa chỉ</button>
            <a v-if="publicUrl" class="ce-link" :href="publicUrl" target="_blank" rel="noopener">Xem trên web ↗</a>
          </div>
          <label class="ce-field">
            <span class="ce-counter-row">
              <span>Tóm tắt <small>Hiện trên thẻ bài và làm mô tả dự phòng.</small></span>
              <em :class="{ ok: inRange(wm.excerptWords, standards.excerptMinWords, standards.excerptMaxWords), over: wm.excerptWords > standards.excerptMaxWords }">
                {{ wm.excerptWords }} chữ (chuẩn {{ standards.excerptMinWords }}–{{ standards.excerptMaxWords }} chữ)
              </em>
            </span>
            <textarea v-model="excerpt" class="ce-input" rows="2" maxlength="500" />
          </label>
        </div>

        <div class="ce-section-head">
          <h3 class="ce-section-title">Nội dung</h3>
          <span class="ce-word-pill" :class="{ ok: inRange(wm.bodyWords, standards.bodyMinWords, standards.bodyMaxWords), over: wm.bodyWords > standards.bodyMaxWords }">
            {{ wm.bodyWords }} chữ · chuẩn {{ standards.bodyMinWords }}–{{ standards.bodyMaxWords }} chữ
          </span>
        </div>
        <BlockEditor v-model="blocks" :media="media" @pick-image="(id) => (picker = { target: 'block', blockId: id })" @media-uploaded="onInlineMediaUploaded" />
      </div>

      <section v-show="viewMode !== 'edit'" class="ce-preview" aria-label="Xem trước">
        <div class="ce-preview-head"><span class="eyebrow-pill">Xem trước</span><small class="ce-muted">Hiển thị như trên website</small></div>
        <article class="article-detail ce-preview-body">
          <img v-if="coverUrl" :src="coverUrl" :alt="coverImageAlt" class="ce-preview-cover" />
          <h1 class="article-detail-title">{{ title || 'Tiêu đề bài viết' }}</h1>
          <p v-if="excerpt" class="article-lead">{{ excerpt }}</p>
          <ContentBlocks :blocks="previewBlocks" :media="previewMedia" />
          <p v-if="!previewBlocks.length" class="ce-muted">Bài chưa có nội dung.</p>
        </article>
      </section>

      <aside class="ce-side">
        <details class="ce-card" open>
          <summary>Xuất bản</summary>
          <div class="ce-card-body">
            <p class="ce-muted ce-small">
              <template v-if="!post">Bài chưa được tạo. Bấm <strong>Tạo bản nháp</strong> hoặc <strong>Đăng ▾</strong>.</template>
              <template v-else-if="status === 'scheduled'">{{ scheduledText }}.</template>
              <template v-else-if="status === 'live'">Đang hiện trên web từ {{ dateTime(post.publishedAt) }}.</template>
              <template v-else-if="status === 'archived'">Đã lưu trữ — không hiện trên web.</template>
              <template v-else>Bản nháp — chỉ người biên tập thấy.</template>
            </p>
            <label class="ce-check"><input v-model="isFeatured" type="checkbox" /> Nổi bật (trang chủ)</label>
            <button v-if="post" type="button" class="btn-outline danger" :disabled="busy" @click="remove">Xoá bài</button>
          </div>
        </details>

        <details class="ce-card" open>
          <summary>Ảnh bìa</summary>
          <div class="ce-card-body" tabindex="0" @paste="onCoverPaste" @dragover.prevent @drop="onCoverDrop">
            <img v-if="coverUrl" :src="coverUrl" alt="" class="ce-cover" />
            <div class="ce-toolbar-row">
              <button type="button" class="btn-outline" :disabled="coverUploading" @click="picker = { target: 'cover' }">
                {{ coverUploading ? 'Đang nén & tải…' : coverUrl ? 'Đổi ảnh' : 'Chọn ảnh bìa' }}
              </button>
              <button v-if="coverMediaId" type="button" class="ce-link danger" @click="coverMediaId = null">Bỏ ảnh bìa</button>
            </div>
            <small class="ce-muted">Mẹo: kéo-thả ảnh hoặc bấm vào khung này rồi nhấn <code>Ctrl+V</code> để dán ảnh bìa (tự nén ≤ 2 MB).</small>
            <label class="ce-field">Mô tả ảnh bìa <input v-model="coverImageAlt" class="ce-input" maxlength="200" /></label>
          </div>
        </details>

        <details class="ce-card">
          <summary>Phân loại</summary>
          <div class="ce-card-body">
            <label class="ce-field">Nhãn <input v-model="label" class="ce-input" maxlength="40" placeholder="HƯỚNG DẪN, BẢO MẬT…" /></label>
            <div class="ce-field">
              <span class="ce-counter-row">
                <span>Chủ đề</span>
                <button type="button" class="ce-link" @click="toggleQuickTopic">{{ quickTopicOpen ? 'Đóng' : '+ Tạo nhanh' }}</button>
              </span>
              <select v-model="topicId" class="ce-input"><option :value="null">— Không —</option><option v-for="t in topics" :key="t.id" :value="t.id">{{ t.name }}{{ t.isActive ? '' : ' (đang tắt)' }}</option></select>
            </div>
            <div v-if="quickTopicOpen" class="ce-quick-topic">
              <input v-model="quickTopicName" class="ce-input" maxlength="100" placeholder="Tên chủ đề mới" aria-label="Tên chủ đề mới" />
              <input v-model="quickTopicSlug" class="ce-input mono" maxlength="150" placeholder="slug-chu-de" aria-label="Slug chủ đề mới" @input="quickTopicSlugTouched = true" />
              <select v-model="quickTopicParentId" class="ce-input" aria-label="Chủ đề cha">
                <option :value="null">— Là chủ đề gốc —</option>
                <option v-for="t in topics" :key="t.id" :value="t.id">Thuộc: {{ t.name }}</option>
              </select>
              <div class="ce-toolbar-row">
                <button type="button" class="btn-primary" :disabled="quickTopicBusy || !quickTopicName.trim() || !quickTopicSlug.trim()" @click="createQuickTopic">{{ quickTopicBusy ? 'Đang tạo…' : 'Tạo & chọn' }}</button>
                <button type="button" class="btn-ghost" :disabled="quickTopicBusy" @click="quickTopicOpen = false">Huỷ</button>
              </div>
            </div>
            <label v-if="canHaveParent" class="ce-field">Thuộc trang (hạng mục con)
              <select v-model="parentId" class="ce-input"><option :value="null">— Là trang chính —</option><option v-for="p in parents" :key="p.id" :value="p.id">{{ p.title }}</option></select>
            </label>
            <label class="ce-field">Ý chính <small>Mỗi dòng một ý, tối đa 10.</small>
              <textarea v-model="keyPoints" class="ce-input" rows="3" />
            </label>
            <label class="ce-field">Thứ tự <input v-model.number="sortOrder" class="ce-input" type="number" /></label>
          </div>
        </details>

        <details class="ce-card" open>
          <summary>SEO &amp; AI Search (GEO) <span class="ce-seo-badge" :class="seoAiReport.level">{{ seoAiReport.score }}/100</span></summary>
          <div class="ce-card-body">
            <div class="ce-serp" aria-label="Xem trước kết quả tìm kiếm">
              <span class="ce-serp-url">{{ seoPath }}</span>
              <span class="ce-serp-title" :class="{ fallback: !seoTitle.trim() }">{{ seoTitleShown }}</span>
              <span class="ce-serp-desc" :class="{ fallback: !seoDescription.trim() }">{{ seoDescShown }}</span>
            </div>
            <label class="ce-field">
              <span>Từ khóa mục tiêu (Google &amp; AI)</span>
              <input v-model="focusKeyword" class="ce-input" placeholder="VD: hệ thống ERP, phần mềm MES..." />
            </label>
            <div class="ce-toolbar-row">
              <button type="button" class="btn-outline" @click="quickFillSeoMeta">Điền nhanh SEO</button>
              <button type="button" class="btn-outline" @click="insertSeoAiTemplate">✨ Chèn khung SEO AI</button>
            </div>
            <ul class="ce-seo-checklist">
              <li v-for="chk in seoAiReport.checks" :key="chk.id" :class="{ ok: chk.passed }">
                <span>{{ chk.passed ? '✓' : '○' }}</span>
                <span>{{ chk.label }}</span>
                <small>{{ chk.detail }}</small>
              </li>
            </ul>
            <label class="ce-field">
              <span class="ce-counter-row">
                <span>Tiêu đề SEO</span>
                <em :class="{ over: seoTitle.length > seoTitleMax || wm.seoTitleWords > standards.seoTitleMaxWords }">
                  {{ wm.seoTitleWords }}/{{ standards.seoTitleMinWords }}–{{ standards.seoTitleMaxWords }} chữ · {{ seoTitle.length }}/{{ seoTitleMax }} kt
                </em>
              </span>
              <input v-model="seoTitle" class="ce-input" maxlength="70" :placeholder="title" />
            </label>
            <label class="ce-field">
              <span class="ce-counter-row">
                <span>Mô tả SEO</span>
                <em :class="{ over: seoDescription.length > seoDescMax || wm.seoDescWords > standards.seoDescMaxWords }">
                  {{ wm.seoDescWords }}/{{ standards.seoDescMinWords }}–{{ standards.seoDescMaxWords }} chữ · {{ seoDescription.length }}/{{ seoDescMax }} kt
                </em>
              </span>
              <textarea v-model="seoDescription" class="ce-input" rows="3" maxlength="160" :placeholder="excerpt" />
            </label>
          </div>
        </details>

        <details v-if="post" class="ce-card">
          <summary>Lịch sử phiên bản <small>{{ revisions.length }}</small></summary>
          <div class="ce-card-body">
            <ol class="ce-timeline">
              <li v-for="(rev, i) in revisions" :key="rev.id" :class="{ current: i === 0 }">
                <span class="ce-timeline-dot" aria-hidden="true" />
                <div>
                  <strong>{{ dateTime(rev.savedAt) }}</strong>
                  <span class="ce-muted">{{ rev.title }}</span>
                </div>
                <em v-if="i === 0" class="ce-muted">hiện tại</em>
                <button v-else type="button" class="ce-link" :disabled="busy" @click="restore(rev)">Khôi phục</button>
              </li>
            </ol>
          </div>
        </details>

        <details v-if="post && type === 'training'" class="ce-card" open>
          <summary>Lịch khai giảng <small>{{ sessions.length }}</small></summary>
          <div class="ce-card-body">
            <ul class="ce-sessions">
              <li v-for="s in sessions" :key="s.id">
                <span>{{ s.startsOn }} · {{ s.format }}{{ s.location ? ` · ${s.location}` : '' }}{{ s.seats ? ` · ${s.seats} chỗ` : '' }}</span>
                <select class="ce-input ce-input-sm" :value="s.status" aria-label="Trạng thái lịch" @change="setSessionStatus(s, ($event.target as HTMLSelectElement).value as CourseSession['status'])">
                  <option value="open">Mở</option><option value="full">Đủ chỗ</option><option value="closed">Đóng</option>
                </select>
              </li>
            </ul>
            <div class="ce-session-form">
              <input v-model="sessionForm.startsOn" class="ce-input" type="date" aria-label="Ngày khai giảng" />
              <select v-model="sessionForm.format" class="ce-input" aria-label="Hình thức"><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Kết hợp</option></select>
              <input v-model="sessionForm.location" class="ce-input" placeholder="Địa điểm" />
              <input v-model="sessionForm.seats" class="ce-input" type="number" min="1" placeholder="Số chỗ" />
              <input v-model="sessionForm.priceVnd" class="ce-input" type="number" min="0" placeholder="Học phí (VND, trống = liên hệ)" />
              <button type="button" class="btn-outline" :disabled="!sessionForm.startsOn" @click="addSession">Thêm lịch</button>
            </div>
          </div>
        </details>
      </aside>
    </div>

    <MediaPickerDrawer v-if="picker" :title="picker.target === 'cover' ? 'Chọn ảnh bìa' : 'Chọn ảnh cho khối'"
      @picked="onPicked" @loaded="onMediaLoaded" @close="picker = null" />
  </section>
</template>

<style scoped>
.post-editor { display: grid; gap: 16px; }
.ce-bar { position: sticky; top: 0; z-index: 30; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 10px 12px; border: 1px solid var(--adm-line); border-radius: 22px; background: var(--adm-canvas); box-shadow: 0 8px 20px rgba(11, 26, 56, .05); }
.ce-back { padding: 8px 12px; }
.ce-bar-state { display: flex; align-items: center; gap: 10px; flex: 1 1 260px; min-width: 0; }
.ce-bar-type { font: 700 12px var(--font-heading); letter-spacing: .08em; text-transform: uppercase; color: var(--adm-ink-3); }
.ce-save-state { font-size: 13px; color: var(--adm-ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ce-save-state.warn { color: var(--adm-warning-ink); font-weight: 600; }
.ce-modes { display: flex; gap: 4px; }
.ce-modes .chip { padding: 6px 12px; }
.ce-bar-actions { display: flex; gap: 8px; align-items: center; }
.ce-bar-actions summary.btn-primary { display: inline-block; }
.ce-menu-schedule { padding: 4px 12px; }

.ce-msg { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0; }
.ce-msg > span { flex: 1 1 280px; }
.ce-draft-offer { padding: 10px 14px; border-radius: 12px; background: color-mix(in srgb, var(--adm-warning) 12%, #fff); color: var(--adm-warning-ink); font-size: 14px; }

/* Bố cục 3 chế độ bằng grid-template-areas: thẻ bên phải tụt xuống dưới cột soạn khi chia đôi. */
.ce-layout { display: grid; gap: 20px; align-items: start; grid-template-columns: minmax(0, 1fr) 340px; grid-template-areas: 'main side'; }
.mode-split .ce-layout { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: 'main preview' 'side preview'; }
.mode-preview .ce-layout { grid-template-columns: minmax(0, 1fr) 340px; grid-template-areas: 'preview side'; }
.ce-main { grid-area: main; display: grid; gap: 14px; min-width: 0; }
.ce-side { grid-area: side; display: grid; gap: 12px; min-width: 0; }
.mode-split .ce-side { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); align-items: start; }
.ce-preview { grid-area: preview; position: sticky; top: 84px; max-height: calc(100vh - 100px); overflow: auto; padding: 16px 20px; border: 1px solid var(--adm-line); border-radius: 22px; background: #fff; }
.mode-preview .ce-preview { position: static; max-height: none; }
.ce-preview-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.ce-preview-body { padding-bottom: 8px; }
.ce-preview-cover { width: 100%; max-height: 320px; object-fit: cover; border-radius: 16px; margin-bottom: 16px; }

.ce-paper { display: grid; gap: 14px; padding: 20px; border: 1px solid var(--adm-line); border-radius: 22px; background: #fff; }
.ce-title { width: 100%; box-sizing: border-box; resize: none; overflow: hidden; field-sizing: content; min-height: 1.3em; border: 0; border-bottom: 2px solid transparent; padding: 4px 0; background: transparent; font: 800 clamp(24px, 2.6vw, 32px)/1.2 var(--font-heading); color: var(--adm-ink); }
.ce-title:focus { outline: none; border-bottom-color: var(--adm-accent); }
.ce-title::placeholder { color: #c4ccd8; }
.ce-slug { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ce-slug .ce-input { flex: 1 1 220px; width: auto; padding: 7px 10px; font-size: 13px; }
.ce-slug .ce-hint { flex-basis: 100%; }
.ce-slug-prefix { font-size: 13px; color: var(--adm-ink-3); }
.ce-section-title { margin: 6px 0 0; font: 800 18px var(--font-heading); color: var(--adm-ink); }
.ce-small { margin: 0; font-size: 13px; line-height: 1.5; }
.ce-cover { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 12px; }
.ce-input-sm { width: auto; padding: 5px 8px; font-size: 13px; }

.ce-serp { display: grid; gap: 2px; padding: 12px 14px; border: 1px solid var(--adm-line); border-radius: 12px; background: #fdfcf9; font-family: arial, sans-serif; }
.ce-serp-url { font-size: 12px; color: #202124; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ce-serp-title { font-size: 18px; line-height: 1.3; color: #1a0dab; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ce-serp-desc { font-size: 13px; line-height: 1.45; color: #4d5156; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ce-serp .fallback { opacity: .55; }
.ce-counter-row { display: flex; justify-content: space-between; align-items: center; }
.ce-quick-topic { display: grid; gap: 8px; padding: 10px; border: 1px dashed var(--adm-axis); border-radius: 12px; background: #fdfcf9; }
.ce-counter-row em { font-style: normal; font-weight: 500; color: var(--adm-ink-3); font-size: 12px; }
.ce-counter-row em.ok { color: #15803d; font-weight: 600; }
.ce-counter-row em.over { color: var(--adm-critical); font-weight: 700; }
.ce-approve-top { background: #16a34a; border-color: #16a34a; }
.ce-ai-review-banner { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; padding: 14px 18px; border-radius: 18px; background: linear-gradient(135deg, #f5f3ff, #eef2ff); border: 1px solid #c4b5fd; }
.ce-ai-review-copy { display: grid; gap: 4px; flex: 1 1 320px; font-size: 13px; color: #3b0764; }
.ce-ai-review-copy strong { font-size: 14px; color: #4c1d95; }
.ce-ai-review-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.ce-word-bar { display: flex; justify-content: flex-end; font-size: 12px; color: var(--adm-ink-3); margin-top: -6px; }
.ce-word-bar .ok { color: #15803d; }
.ce-word-bar .warn { color: #b45309; }
.ce-section-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-top: 6px; }
.ce-section-head .ce-section-title { margin: 0; }
.ce-word-pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #f1f5f9; color: var(--adm-ink-2); }
.ce-word-pill.ok { background: #dcfce7; color: #166534; }
.ce-word-pill.over { background: #fee2e2; color: #991b1b; }
.ce-seo-badge { margin-left: auto; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; }
.ce-seo-badge.good { background: #dcfce7; color: #166534; }
.ce-seo-badge.fair { background: #fef3c7; color: #92400e; }
.ce-seo-badge.low { background: #fee2e2; color: #991b1b; }
.ce-seo-checklist { list-style: none; margin: 0; padding: 8px 10px; border-radius: 10px; background: #f8fafc; border: 1px solid var(--adm-line); display: grid; gap: 6px; font-size: 12px; color: var(--adm-ink-2); }
.ce-seo-checklist li { display: flex; align-items: flex-start; gap: 6px; }
.ce-seo-checklist li.ok { color: #15803d; }
.ce-seo-checklist li small { margin-left: auto; white-space: nowrap; color: var(--adm-ink-3); }

.ce-timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; max-height: 320px; overflow: auto; }
.ce-timeline li { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; gap: 10px; align-items: start; font-size: 13px; }
.ce-timeline li div { display: grid; gap: 2px; min-width: 0; }
.ce-timeline li div span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ce-timeline-dot { width: 10px; height: 10px; margin-top: 4px; border-radius: 50%; border: 2px solid var(--adm-axis); background: #fff; }
.ce-timeline li.current .ce-timeline-dot { border-color: var(--adm-good); background: var(--adm-good); }
.ce-timeline em { font-style: normal; font-size: 12px; }
.ce-sessions { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; font-size: 13px; }
.ce-sessions li { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.ce-session-form { display: grid; gap: 8px; }

@media (max-width: 1100px) {
  .ce-layout, .mode-split .ce-layout, .mode-preview .ce-layout { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'main' 'preview' 'side'; }
  .mode-split .ce-side { grid-template-columns: minmax(0, 1fr); }
  .ce-preview { position: static; max-height: none; }
}
@media (max-width: 640px) {
  .ce-bar { border-radius: 16px; gap: 8px; }
  .ce-bar-type { display: none; }
  .ce-bar-state { flex-basis: 100%; }
  .ce-modes { order: 3; flex-basis: 100%; }
  .ce-bar-actions { margin-left: auto; }
  .ce-paper { padding: 14px; }
}
</style>
