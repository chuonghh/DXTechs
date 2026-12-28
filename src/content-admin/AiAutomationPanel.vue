<script setup lang="ts">
// Khu vực quản trị Tự động AI & Tiêu chuẩn bài viết trên /dx-console/content:
// 1. Trạng thái kết nối Gemini API + Ingest API ngoài + nút "Cho Gemini viết thử ngay 1 bài (vào Chờ duyệt)"
// 2. Hàng đợi từ khoá / chủ đề lên bài hằng ngày (content.ai_topic_queue)
// 3. Cấu hình tiêu chuẩn số chữ (Tiêu đề, Tiêu đề SEO, Mô tả SEO, Tóm tắt, Nội dung bài viết), từ cấm, giọng văn & lịch hằng ngày.
import { computed, onMounted, ref, watch } from 'vue'
import {
  ApiError,
  contentAdmin,
  type AdminTopic,
  type AiTopicItem,
  type EditorialStandards,
  type EditorialStandardsInput,
  type PostType,
} from '../api'
import { askConfirm } from './confirm'
import { AI_TOPIC_STATUS, dateTime, TYPE_LABELS } from './meta'
import { DEFAULT_EDITORIAL_STANDARDS } from './seoAi'

const emit = defineEmits<{ openPost: [id: string]; changed: [] }>()

const loading = ref(false)
const savingStandards = ref(false)
const generatingNow = ref(false)
const addingTopics = ref(false)

const message = ref('')
const error = ref('')
const standardsMeta = ref<Pick<EditorialStandards, 'geminiConfigured' | 'ingestApiKeyConfigured' | 'lastDailyRunAt' | 'updatedAt'> | null>(null)

const form = ref<EditorialStandardsInput>({ ...DEFAULT_EDITORIAL_STANDARDS })
const forbiddenText = ref('')
const defaultTopics = ref<AdminTopic[]>([])

// Form viết ngay / thêm hàng đợi
const quickKeyword = ref('')
const quickHint = ref('')
const quickType = ref<PostType>('news')
const quickTopicId = ref<string | null>(null)
const quickTopics = ref<AdminTopic[]>([])
const lastGeneratedPostId = ref<string | null>(null)
const lastGeneratedSummary = ref('')

const batchKeywords = ref('')
const batchHint = ref('')
const batchType = ref<PostType>('news')
const batchPriority = ref(0)
const batchScheduledFor = ref('')

const queueItems = ref<AiTopicItem[]>([])
const activeSubTab = ref<'queue' | 'standards' | 'api'>('queue')

const queuedCount = computed(() => queueItems.value.filter((x) => x.status === 'queued').length)

function notify(msg: string, isErr = false) {
  if (isErr) {
    error.value = msg
    message.value = ''
  } else {
    message.value = msg
    error.value = ''
  }
}

function describeError(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    const fields = Object.entries(e.problem?.errors ?? {}).map(([k, v]) => `${k}: ${v.join(' ')}`)
    return fields.length ? `${e.message} (${fields.join(' · ')})` : e.message
  }
  return fallback
}

async function loadTopicsFor(t: PostType): Promise<AdminTopic[]> {
  return contentAdmin.topics(t).catch(() => [])
}

async function loadAll() {
  loading.value = true
  try {
    const [std, topics] = await Promise.all([contentAdmin.getStandards(), contentAdmin.listAiTopics()])
    const { geminiConfigured, ingestApiKeyConfigured, lastDailyRunAt, updatedAt, ...editable } = std
    standardsMeta.value = { geminiConfigured, ingestApiKeyConfigured, lastDailyRunAt, updatedAt }
    form.value = { ...editable, forbiddenWords: [...editable.forbiddenWords] }
    forbiddenText.value = editable.forbiddenWords.join('\n')
    quickType.value = editable.defaultPostType
    batchType.value = editable.defaultPostType
    queueItems.value = topics

    const [defT, qT] = await Promise.all([loadTopicsFor(editable.defaultPostType), loadTopicsFor(quickType.value)])
    defaultTopics.value = defT
    quickTopics.value = qT
    quickTopicId.value = editable.defaultTopicId
  } catch (e) {
    notify(describeError(e, 'Không tải được cấu hình AI & tiêu chuẩn bài viết.'), true)
  } finally {
    loading.value = false
  }
}

watch(
  () => form.value.defaultPostType,
  async (t) => {
    defaultTopics.value = await loadTopicsFor(t)
    if (form.value.defaultTopicId && !defaultTopics.value.some((x) => x.id === form.value.defaultTopicId)) {
      form.value.defaultTopicId = null
    }
  },
)

watch(quickType, async (t) => {
  quickTopics.value = await loadTopicsFor(t)
  if (quickTopicId.value && !quickTopics.value.some((x) => x.id === quickTopicId.value)) {
    quickTopicId.value = null
  }
})

async function saveStandards() {
  savingStandards.value = true
  notify('')
  try {
    const words = forbiddenText.value
      .split(/[\r\n,]+/)
      .map((w) => w.trim())
      .filter(Boolean)
    const updated = await contentAdmin.updateStandards({
      ...form.value,
      forbiddenWords: words,
      brandGuidelines: form.value.brandGuidelines?.trim() || null,
    })
    const { geminiConfigured, ingestApiKeyConfigured, lastDailyRunAt, updatedAt, ...editable } = updated
    standardsMeta.value = { geminiConfigured, ingestApiKeyConfigured, lastDailyRunAt, updatedAt }
    form.value = { ...editable, forbiddenWords: [...editable.forbiddenWords] }
    forbiddenText.value = editable.forbiddenWords.join('\n')
    notify('Đã lưu tiêu chuẩn số chữ, SEO và lịch tự động Gemini hằng ngày.')
  } catch (e) {
    notify(describeError(e, 'Lưu cấu hình tiêu chuẩn thất bại.'), true)
  } finally {
    savingStandards.value = false
  }
}

async function generateNow(queueItem?: AiTopicItem) {
  generatingNow.value = true
  lastGeneratedPostId.value = null
  lastGeneratedSummary.value = ''
  notify('Gemini đang nghiên cứu chủ đề, viết bài và kiểm tra tiêu chuẩn số chữ (có thể mất 15–40 giây)…')
  try {
    const res = await contentAdmin.generateAiNow(
      queueItem
        ? { queueItemId: queueItem.id }
        : {
            keyword: quickKeyword.value.trim() || undefined,
            promptHint: quickHint.value.trim() || null,
            postType: quickType.value,
            topicId: quickTopicId.value,
          },
    )
    lastGeneratedPostId.value = res.post.id
    lastGeneratedSummary.value = `"${res.post.title}" · Điểm tiêu chuẩn: ${res.qualityScore}/100${res.selfCorrectionRounds ? ' (đã tự hiệu chỉnh số chữ)' : ''}`
    if (!queueItem) {
      quickKeyword.value = ''
      quickHint.value = ''
    }
    notify(`Đã tạo bài viết vào hàng đợi Chờ duyệt AI!`)
    queueItems.value = await contentAdmin.listAiTopics().catch(() => queueItems.value)
    emit('changed')
  } catch (e) {
    notify(describeError(e, 'Gemini chưa sinh được bài viết — kiểm tra GEMINI_API_KEY.'), true)
    queueItems.value = await contentAdmin.listAiTopics().catch(() => queueItems.value)
  } finally {
    generatingNow.value = false
  }
}

async function addTopicsToQueue() {
  const lines = batchKeywords.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) return notify('Nhập ít nhất 1 chủ đề / từ khoá (mỗi dòng 1 chủ đề).', true)

  addingTopics.value = true
  notify('')
  try {
    await contentAdmin.addAiTopics({
      keywords: lines,
      promptHint: batchHint.value.trim() || null,
      postType: batchType.value,
      priority: batchPriority.value,
      scheduledFor: batchScheduledFor.value || null,
    })
    batchKeywords.value = ''
    batchHint.value = ''
    queueItems.value = await contentAdmin.listAiTopics()
    notify(`Đã thêm ${lines.length} chủ đề vào hàng đợi AI lên bài hằng ngày.`)
  } catch (e) {
    notify(describeError(e, 'Không thêm được chủ đề vào hàng đợi.'), true)
  } finally {
    addingTopics.value = false
  }
}

async function retryTopic(item: AiTopicItem) {
  try {
    await contentAdmin.retryAiTopic(item.id)
    queueItems.value = await contentAdmin.listAiTopics()
    notify(`Đã đưa "${item.keyword}" trở lại hàng đợi chờ viết.`)
  } catch (e) {
    notify(describeError(e, 'Không đặt lại được chủ đề.'), true)
  }
}

async function removeTopic(item: AiTopicItem) {
  const ok = await askConfirm({
    title: 'Xoá chủ đề khỏi hàng đợi?',
    message: `Xoá "${item.keyword}" khỏi danh sách lên bài tự động? (Bài viết đã sinh nếu có vẫn được giữ nguyên).`,
    confirmLabel: 'Xoá',
    danger: true,
  })
  if (!ok) return
  try {
    await contentAdmin.deleteAiTopic(item.id)
    queueItems.value = queueItems.value.filter((x) => x.id !== item.id)
  } catch (e) {
    notify(describeError(e, 'Xoá chủ đề thất bại.'), true)
  }
}

const apiOrigin = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'https://dxtechs.com'))

onMounted(() => void loadAll())
</script>

<template>
  <section class="ai-panel">
    <!-- Trạng thái hệ thống AI & Viết nhanh 1 bài -->
    <div class="adm-card ai-status-card">
      <div class="ai-status-top">
        <div>
          <h2>Tự động lên bài AI &amp; Tiêu chuẩn kiểm duyệt</h2>
          <p class="ce-muted">
            Mọi bài do Gemini tự viết hằng ngày hoặc đẩy qua API ngoài đều vào trạng thái <strong>Chờ duyệt AI</strong> —
            chỉ khi quản trị viên bấm <strong>Duyệt &amp; Đăng</strong> bài mới hiển thị công khai trên website.
          </p>
        </div>
        <div v-if="standardsMeta" class="ai-conn-pills">
          <span class="ai-conn" :class="standardsMeta.geminiConfigured ? 'ok' : 'warn'">
            {{ standardsMeta.geminiConfigured ? '● Gemini API: Sẵn sàng' : '○ Gemini API: Chưa đặt GEMINI_API_KEY' }}
          </span>
          <span class="ai-conn" :class="standardsMeta.ingestApiKeyConfigured ? 'ok' : 'warn'">
            {{ standardsMeta.ingestApiKeyConfigured ? '● Ingest API: Đã bật' : '○ Ingest API: Chưa đặt CONTENT_AI_INGEST_KEY' }}
          </span>
          <span class="ai-conn" :class="form.dailyEnabled ? 'ok' : 'neutral'">
            {{ form.dailyEnabled ? `⏱ Tự động ${form.dailyQuota} bài/ngày lúc ${form.dailyHourVn}:00 (VN)` : '⏸ Lịch hằng ngày: Đang tắt' }}
          </span>
        </div>
      </div>

      <div class="ai-instant-box">
        <div class="ai-instant-fields">
          <input
            v-model="quickKeyword"
            class="ce-input"
            maxlength="200"
            :disabled="generatingNow"
            placeholder="Nhập từ khoá/chủ đề (để trống = Gemini tự đề xuất chủ đề công nghệ mới cho DXTechs)"
            aria-label="Từ khoá viết ngay"
          />
          <select v-model="quickType" class="ce-input" :disabled="generatingNow" aria-label="Loại bài">
            <option v-for="(label, t) in TYPE_LABELS" :key="t" :value="t">{{ label }}</option>
          </select>
          <select v-model="quickTopicId" class="ce-input" :disabled="generatingNow" aria-label="Chủ đề">
            <option :value="null">— Chủ đề mặc định —</option>
            <option v-for="t in quickTopics" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
          <button type="button" class="btn-primary" :disabled="generatingNow" @click="generateNow()">
            {{ generatingNow ? '✦ Gemini đang viết…' : '✦ Viết ngay 1 bài bằng Gemini' }}
          </button>
        </div>
        <input
          v-model="quickHint"
          class="ce-input"
          maxlength="500"
          :disabled="generatingNow"
          placeholder="Gợi ý góc nhìn / đối tượng độc giả tuỳ chọn (VD: tập trung cho giám đốc sản xuất doanh nghiệp vừa, nêu số liệu ROI thực tế…)"
        />
      </div>

      <div v-if="lastGeneratedPostId" class="ai-generated-banner">
        <span><strong>✓ Đã sinh bài chờ duyệt:</strong> {{ lastGeneratedSummary }}</span>
        <button type="button" class="btn-primary" @click="emit('openPost', lastGeneratedPostId!)">Mở kiểm duyệt &amp; đăng →</button>
      </div>
    </div>

    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
    <p v-else-if="message" class="adm-ok" role="status">{{ message }}</p>

    <!-- Chuyển đổi 3 khu vực con -->
    <div class="ce-toolbar-row ai-subtabs" role="tablist">
      <button type="button" class="chip" :class="{ on: activeSubTab === 'queue' }" @click="activeSubTab = 'queue'">
        📅 Hàng đợi chủ đề hằng ngày ({{ queuedCount }} chờ viết)
      </button>
      <button type="button" class="chip" :class="{ on: activeSubTab === 'standards' }" @click="activeSubTab = 'standards'">
        📏 Tiêu chuẩn số chữ, SEO &amp; Lịch chạy
      </button>
      <button type="button" class="chip" :class="{ on: activeSubTab === 'api' }" @click="activeSubTab = 'api'">
        🔌 Tài liệu gắn API bên ngoài (n8n / Make)
      </button>
    </div>

    <!-- 1. HÀNG ĐỢI CHỦ ĐỀ HẰNG NGÀY -->
    <div v-if="activeSubTab === 'queue'" class="ai-grid-2">
      <div class="adm-card ai-form-card">
        <h3>Thêm chủ đề / từ khoá vào lịch hằng ngày</h3>
        <p class="ce-muted ce-small">
          Mỗi ngày đúng giờ đã hẹn, hệ thống tự lấy tuần tự từ khoá từ danh sách này để Gemini viết bài theo đúng chuẩn số chữ và đưa vào mục
          <strong>Chờ duyệt AI</strong>.
        </p>
        <label class="ce-field">
          <span>Danh sách từ khoá / chủ đề <small>(mỗi dòng 1 bài, tối đa 50 dòng/lần)</small></span>
          <textarea
            v-model="batchKeywords"
            class="ce-input"
            rows="6"
            placeholder="Phần mềm ERP cho doanh nghiệp sản xuất vừa và nhỏ&#10;Cách kiểm tra bản quyền Microsoft 365 cho doanh nghiệp&#10;Lộ trình triển khai MES giám sát xưởng thời gian thực"
          />
        </label>
        <div class="ai-row-3">
          <label class="ce-field">
            <span>Loại bài</span>
            <select v-model="batchType" class="ce-input">
              <option v-for="(label, t) in TYPE_LABELS" :key="t" :value="t">{{ label }}</option>
            </select>
          </label>
          <label class="ce-field">
            <span>Độ ưu tiên</span>
            <input v-model.number="batchPriority" type="number" min="0" max="100" class="ce-input" />
          </label>
          <label class="ce-field">
            <span>Ngày dự kiến (tuỳ chọn)</span>
            <input v-model="batchScheduledFor" type="date" class="ce-input" />
          </label>
        </div>
        <label class="ce-field">
          <span>Yêu cầu riêng cho đợt bài này (tuỳ chọn)</span>
          <input v-model="batchHint" class="ce-input" maxlength="1000" placeholder="VD: Bổ sung bảng so sánh chi phí và liên kết về /giai-phap" />
        </label>
        <button type="button" class="btn-primary" :disabled="addingTopics" @click="addTopicsToQueue">
          {{ addingTopics ? 'Đang thêm…' : '+ Đưa vào hàng đợi hằng ngày' }}
        </button>
      </div>

      <div class="adm-card flush">
        <div class="table-scroll">
          <table class="adm-table">
            <thead>
              <tr>
                <th>Từ khoá / Chủ đề</th>
                <th>Loại</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in queueItems" :key="item.id">
                <td>
                  <span class="cell-title">{{ item.keyword }}</span>
                  <span v-if="item.promptHint" class="cell-sub">{{ item.promptHint }}</span>
                  <span v-if="item.scheduledFor" class="cell-sub">Lịch: {{ item.scheduledFor }} · Ưu tiên {{ item.priority }}</span>
                  <span v-if="item.lastError" class="cell-sub ai-err">{{ item.lastError }}</span>
                </td>
                <td>{{ TYPE_LABELS[item.postType] }}</td>
                <td>
                  <span class="ai-pill" :style="{ '--c': AI_TOPIC_STATUS[item.status].color }">
                    {{ AI_TOPIC_STATUS[item.status].label }}
                  </span>
                </td>
                <td>
                  <div class="ai-actions">
                    <button
                      v-if="item.generatedPostId"
                      type="button"
                      class="ce-link"
                      @click="emit('openPost', item.generatedPostId!)"
                    >
                      Mở bài duyệt →
                    </button>
                    <button
                      v-if="item.status === 'queued'"
                      type="button"
                      class="ce-link"
                      :disabled="generatingNow"
                      @click="generateNow(item)"
                    >
                      Viết ngay
                    </button>
                    <button v-if="item.status === 'failed'" type="button" class="ce-link" @click="retryTopic(item)">Thử lại</button>
                    <button type="button" class="ce-link danger" @click="removeTopic(item)">Xoá</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!queueItems.length && !loading">
                <td colspan="4" class="empty-cell">
                  Hàng đợi đang trống. Thêm danh sách từ khoá bên trái (hoặc bật "Tự đề xuất chủ đề mới khi hàng đợi trống" trong tab Tiêu chuẩn).
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 2. TIÊU CHUẨN SỐ CHỮ, SEO & LỊCH CHẠY HẰNG NGÀY -->
    <form v-else-if="activeSubTab === 'standards'" class="ai-standards-grid" @submit.prevent="saveStandards">
      <div class="adm-card ai-form-card">
        <h3>1. Tiêu chuẩn số chữ Tiêu đề &amp; Tóm tắt</h3>
        <div class="ai-row-3">
          <label class="ce-field">
            <span>Tiêu đề — tối thiểu (chữ)</span>
            <input v-model.number="form.titleMinWords" type="number" min="1" max="60" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Tiêu đề — tối đa (chữ)</span>
            <input v-model.number="form.titleMaxWords" type="number" min="2" max="80" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Tiêu đề — trần ký tự</span>
            <input v-model.number="form.titleMaxChars" type="number" min="20" max="200" class="ce-input" required />
          </label>
        </div>

        <div class="ai-row-2">
          <label class="ce-field">
            <span>Tóm tắt (Excerpt) — tối thiểu (chữ)</span>
            <input v-model.number="form.excerptMinWords" type="number" min="0" max="120" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Tóm tắt (Excerpt) — tối đa (chữ)</span>
            <input v-model.number="form.excerptMaxWords" type="number" min="5" max="150" class="ce-input" required />
          </label>
        </div>

        <h3>2. Tiêu chuẩn số chữ &amp; ký tự SEO</h3>
        <div class="ai-row-4">
          <label class="ce-field">
            <span>SEO Title min (chữ)</span>
            <input v-model.number="form.seoTitleMinWords" type="number" min="1" max="50" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>SEO Title max (chữ)</span>
            <input v-model.number="form.seoTitleMaxWords" type="number" min="2" max="60" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>SEO Title min (ký tự)</span>
            <input v-model.number="form.seoTitleMinChars" type="number" min="10" max="70" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>SEO Title max (ký tự)</span>
            <input v-model.number="form.seoTitleMaxChars" type="number" min="20" max="70" class="ce-input" required />
          </label>
        </div>

        <div class="ai-row-4">
          <label class="ce-field">
            <span>Mô tả SEO min (chữ)</span>
            <input v-model.number="form.seoDescMinWords" type="number" min="1" max="80" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Mô tả SEO max (chữ)</span>
            <input v-model.number="form.seoDescMaxWords" type="number" min="5" max="100" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Mô tả SEO min (ký tự)</span>
            <input v-model.number="form.seoDescMinChars" type="number" min="30" max="160" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Mô tả SEO max (ký tự)</span>
            <input v-model.number="form.seoDescMaxChars" type="number" min="50" max="160" class="ce-input" required />
          </label>
        </div>

        <h3>3. Tiêu chuẩn số chữ Nội dung bài viết &amp; Bố cục</h3>
        <div class="ai-row-3">
          <label class="ce-field">
            <span>Thân bài — tối thiểu (chữ)</span>
            <input v-model.number="form.bodyMinWords" type="number" min="30" max="10000" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Thân bài — tối đa (chữ)</span>
            <input v-model.number="form.bodyMaxWords" type="number" min="50" max="20000" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Tối đa chữ / 1 đoạn văn</span>
            <input v-model.number="form.maxParagraphWords" type="number" min="20" max="500" class="ce-input" required />
          </label>
        </div>

        <div class="ai-row-3">
          <label class="ce-field">
            <span>Số mục H2 tối thiểu</span>
            <input v-model.number="form.minH2Count" type="number" min="0" max="20" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Số câu FAQ tối thiểu</span>
            <input v-model.number="form.minFaqCount" type="number" min="0" max="20" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Số Ý chính tối thiểu</span>
            <input v-model.number="form.minKeyPoints" type="number" min="0" max="10" class="ce-input" required />
          </label>
        </div>

        <div class="ai-checks-grid">
          <label class="ce-check"><input v-model="form.requireQuestionH2" type="checkbox" /> Bắt buộc có H2 dạng câu hỏi (tối ưu AI Overview)</label>
          <label class="ce-check"><input v-model="form.requireCallout" type="checkbox" /> Bắt buộc có hộp ghi chú nổi bật (Callout)</label>
          <label class="ce-check"><input v-model="form.requireInternalLinkOrCta" type="checkbox" /> Bắt buộc có liên kết nội bộ hoặc nút CTA</label>
          <label class="ce-check"><input v-model="form.requireCoverImage" type="checkbox" /> Nhắc kiểm ảnh bìa trước khi duyệt</label>
        </div>
      </div>

      <div class="adm-card ai-form-card">
        <h3>4. Lịch chạy tự động hằng ngày (Google Gemini)</h3>
        <label class="ce-check ai-toggle-main">
          <input v-model="form.dailyEnabled" type="checkbox" />
          <strong>Bật chế độ AI tự động viết bài mỗi ngày (vào hàng chờ Kiểm duyệt)</strong>
        </label>

        <div class="ai-row-3">
          <label class="ce-field">
            <span>Giờ chạy (Giờ Việt Nam UTC+7)</span>
            <select v-model.number="form.dailyHourVn" class="ce-input">
              <option v-for="h in 24" :key="h - 1" :value="h - 1">{{ String(h - 1).padStart(2, '0') }}:00</option>
            </select>
          </label>
          <label class="ce-field">
            <span>Số bài tự động / ngày</span>
            <input v-model.number="form.dailyQuota" type="number" min="1" max="10" class="ce-input" required />
          </label>
          <label class="ce-field">
            <span>Model Gemini</span>
            <input v-model="form.aiModel" class="ce-input mono" list="gemini-models" maxlength="80" required />
            <datalist id="gemini-models">
              <option value="gemini-2.5-flash" />
              <option value="gemini-2.5-pro" />
              <option value="gemini-2.0-flash" />
            </datalist>
          </label>
        </div>

        <div class="ai-row-2">
          <label class="ce-field">
            <span>Loại bài mặc định</span>
            <select v-model="form.defaultPostType" class="ce-input">
              <option v-for="(label, t) in TYPE_LABELS" :key="t" :value="t">{{ label }}</option>
            </select>
          </label>
          <label class="ce-field">
            <span>Chủ đề mặc định</span>
            <select v-model="form.defaultTopicId" class="ce-input">
              <option :value="null">— Không gán cố định —</option>
              <option v-for="t in defaultTopics" :key="t.id" :value="t.id">{{ t.name }}</option>
            </select>
          </label>
        </div>

        <label class="ce-check">
          <input v-model="form.autoSuggestTopicWhenQueueEmpty" type="checkbox" />
          Tự động đề xuất chủ đề công nghệ B2B mới (không trùng bài cũ) khi hàng đợi từ khoá trống
        </label>

        <p v-if="standardsMeta?.lastDailyRunAt" class="ce-muted ce-small">
          Lần tự động chạy gần nhất: <strong>{{ dateTime(standardsMeta.lastDailyRunAt) }}</strong>
        </p>

        <h3>5. Giọng văn thương hiệu &amp; Từ ngữ cấm</h3>
        <label class="ce-field">
          <span>Hướng dẫn giọng văn &amp; định hướng nội dung cho Gemini</span>
          <textarea
            v-model="form.brandGuidelines"
            class="ce-input"
            rows="4"
            maxlength="3000"
            placeholder="VD: Xưng hô chuyên nghiệp dành cho doanh nghiệp Việt Nam; nhấn mạnh tính pháp lý của phần mềm bản quyền và hiệu quả vận hành thực tế của DXTechs…"
          />
        </label>

        <label class="ce-field">
          <span>Danh sách từ / cụm từ cấm <small>(mỗi dòng hoặc dấu phẩy 1 từ — vi phạm sẽ bị trừ điểm &amp; yêu cầu AI viết lại)</small></span>
          <textarea
            v-model="forbiddenText"
            class="ce-input"
            rows="3"
            placeholder="cam kết 100%&#10;rẻ nhất thị trường&#10;crack"
          />
        </label>

        <div class="ai-save-bar">
          <button type="submit" class="btn-primary" :disabled="savingStandards">
            {{ savingStandards ? 'Đang lưu tiêu chuẩn…' : 'Lưu toàn bộ tiêu chuẩn & lịch AI' }}
          </button>
        </div>
      </div>
    </form>

    <!-- 3. TÀI LIỆU GẮN API BÊN NGOÀI -->
    <div v-else class="adm-card ai-form-card">
      <h3>Kết nối hệ thống tự động bên ngoài (n8n, Make.com, Custom AI Agent)</h3>
      <p class="ce-muted">
        Đặt biến môi trường <code>CONTENT_AI_INGEST_KEY</code> (hoặc <code>Content__Ai__IngestApiKey</code>) trên máy chủ API, sau đó gửi header
        <code>X-Content-Api-Key</code>. Server tự động chuyển đổi Markdown sang khối chuẩn, chấm điểm theo bảng Tiêu chuẩn số chữ ở trên,
        <strong>tự giải mã &amp; nén mọi ảnh &gt; 2 MB (tối đa 20 MB) xuống WebP ≤ 2 MB</strong>, và đưa bài vào danh sách
        <strong>Chờ duyệt AI</strong>.
      </p>

      <div class="ai-code-block">
        <strong>1. Đẩy bài viết mới (kèm ảnh bìa Base64 tự động nén ≤ 2 MB)</strong>
        <pre class="mono">POST {{ apiOrigin }}/api/integrations/content/ai-drafts
X-Content-Api-Key: &lt;CONTENT_AI_INGEST_KEY&gt;
Content-Type: application/json

{
  "type": "news",
  "targetKeyword": "hệ thống ERP sản xuất",
  "title": "Lộ trình triển khai hệ thống ERP sản xuất tinh gọn cho doanh nghiệp vừa",
  "excerpt": "Hướng dẫn từng bước chuẩn hoá quy trình kho vận, định mức vật tư và kết nối dữ liệu sản xuất trên nền tảng ERP.",
  "seoTitle": "Triển khai hệ thống ERP sản xuất cho doanh nghiệp SME | DXTechs",
  "seoDescription": "Phân tích lộ trình triển khai hệ thống ERP sản xuất giúp doanh nghiệp vừa giảm sai lệch tồn kho và theo dõi giá thành thời gian thực.",
  "keyPoints": ["Đồng bộ kho - mua hàng - sản xuất", "Triển khai cuốn chiếu trong 6 tuần", "Kết nối mở với hệ thống MES"],
  "markdown": "&gt; [!INFO] Tóm tắt cốt lõi cho ban điều hành...\n\n## Hệ thống ERP sản xuất giải quyết điểm nghẽn nào?\n\nNội dung bài viết hỗ trợ **in đậm**, *in nghiêng* và [liên kết nội bộ](/giai-phap)...\n\nQ: Chi phí triển khai ra sao?\nA: Triển khai linh hoạt theo từng phân hệ ưu tiên.",
  "coverImageBase64": "data:image/png;base64,iVBORw0KGgo...",
  "coverImageAlt": "Sơ đồ kiến trúc ERP sản xuất DXTechs"
}</pre>
      </div>

      <div class="ai-code-block">
        <strong>2. Tải riêng file ảnh thô &gt; 2 MB qua Multipart (tự nén xuống WebP ≤ 2 MB, xoá EXIF/GPS)</strong>
        <pre class="mono">curl -X POST "{{ apiOrigin }}/api/integrations/content/media" \
  -H "X-Content-Api-Key: &lt;CONTENT_AI_INGEST_KEY&gt;" \
  -F "file=@/path/to/anh-chup-8mb.png" \
  -F "alt=Ảnh minh hoạ hệ thống"</pre>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ai-panel { display: grid; gap: 18px; }
.ai-status-card { display: grid; gap: 16px; }
.ai-status-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.ai-status-top h2 { margin: 0 0 6px; font: 800 22px var(--font-heading); color: var(--adm-ink); }
.ai-status-top p { margin: 0; max-width: 680px; font-size: 14px; line-height: 1.5; }
.ai-conn-pills { display: flex; flex-wrap: wrap; gap: 8px; }
.ai-conn { padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }
.ai-conn.ok { background: #dcfce7; color: #166534; }
.ai-conn.warn { background: #fef3c7; color: #92400e; }
.ai-conn.neutral { background: #f1f5f9; color: #475569; }

.ai-instant-box { display: grid; gap: 10px; padding: 14px; border-radius: 18px; background: #f8fafc; border: 1px solid var(--adm-line); }
.ai-instant-fields { display: grid; grid-template-columns: minmax(220px, 1fr) 150px 200px auto; gap: 10px; align-items: center; }
.ai-generated-banner { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 16px; border-radius: 16px; background: #f3e8ff; border: 1px solid #d8b4fe; color: #4c1d95; font-size: 14px; }

.ai-subtabs .chip { padding: 8px 16px; font-size: 13px; }

.ai-grid-2 { display: grid; grid-template-columns: minmax(320px, 430px) minmax(0, 1fr); gap: 18px; align-items: start; }
.ai-standards-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: start; }
.ai-form-card { display: grid; gap: 14px; }
.ai-form-card h3 { margin: 4px 0 0; font: 800 16px var(--font-heading); color: var(--adm-ink); }
.ai-row-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ai-row-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.ai-row-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.ai-checks-grid { display: grid; gap: 8px; padding-top: 4px; }
.ai-toggle-main { padding: 10px 12px; border-radius: 12px; background: var(--adm-accent-wash); }
.ai-save-bar { display: flex; justify-content: flex-end; padding-top: 6px; }

.ai-pill { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; color: var(--c); background: color-mix(in srgb, var(--c) 12%, #fff); }
.ai-actions { display: flex; gap: 10px; flex-wrap: wrap; }
.ai-err { color: var(--adm-critical); }

.ai-code-block { display: grid; gap: 8px; }
.ai-code-block pre { margin: 0; padding: 14px 16px; border-radius: 14px; background: #0f172a; color: #e2e8f0; font-size: 12px; line-height: 1.55; overflow-x: auto; }

@media (max-width: 1100px) {
  .ai-instant-fields { grid-template-columns: 1fr 1fr; }
  .ai-grid-2, .ai-standards-grid { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .ai-instant-fields, .ai-row-2, .ai-row-3, .ai-row-4 { grid-template-columns: 1fr; }
}
</style>
