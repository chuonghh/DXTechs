<script setup lang="ts">
// Widget Trợ lý AI tư vấn sản phẩm (ADR-016, PR-C8):
// - Tự ẩn khi GET /api/assistant/status trả enabled = false.
// - Bắt buộc đăng nhập (B22): khách chưa đăng nhập thấy nút "Đăng nhập để hỏi trợ lý".
// - Đọc SSE bằng fetch + ReadableStream; chỉ render văn bản thuần (không v-html), thẻ sản phẩm lấy giá từ server.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  ApiError,
  getAssistantConversation,
  getAssistantStatus,
  retryAfterText,
  streamAssistantChat,
  submitAssistantFeedback,
  type AssistantProductCard,
  type AssistantStatus,
} from '../../api'
import { useAuthStore } from '../../stores/auth'

const CONV_STORAGE_KEY = 'dxtechs:assistant:conversationId'

interface UiMessage {
  localId: string
  serverMessageId: string | null
  role: 'user' | 'assistant'
  text: string
  cards: AssistantProductCard[]
  handoffSummary: string | null
  notice: string | null
  feedback: -1 | 1 | null
  showReasonBox?: boolean
  reasonDraft?: string
  reasonSaved?: boolean
}

const route = useRoute()
const auth = useAuthStore()

const status = ref<AssistantStatus | null>(null)
const isOpen = ref(false)
const conversationId = ref<string | null>(null)
const conversationClosed = ref(false)
const messages = ref<UiMessage[]>([])
const inputText = ref('')
const isStreaming = ref(false)
const liveStatus = ref('')
const errorBanner = ref('')
const logEl = ref<HTMLElement | null>(null)

let abortController: AbortController | null = null
let seq = 0

const visible = computed(() => status.value?.enabled === true)
const loginTarget = computed(() => ({ name: 'login', query: { redirect: route.fullPath } }))

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} ₫`
}

function scrollToBottom() {
  nextTick(() => {
    if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight
  })
}

async function refreshStatus() {
  try {
    status.value = await getAssistantStatus()
  } catch {
    status.value = null
  }
}

function saveConversationId(id: string | null) {
  try {
    if (id) sessionStorage.setItem(CONV_STORAGE_KEY, id)
    else sessionStorage.removeItem(CONV_STORAGE_KEY)
  } catch {
    // sessionStorage bị chặn
  }
}

async function restoreConversationIfAny() {
  if (!auth.isAuthenticated || messages.value.length > 0) return
  let savedId: string | null = null
  try {
    savedId = sessionStorage.getItem(CONV_STORAGE_KEY)
  } catch {
    savedId = null
  }
  if (!savedId) return
  try {
    const conv = await getAssistantConversation(savedId)
    conversationId.value = conv.id
    conversationClosed.value = conv.status !== 'open'
    messages.value = conv.messages.map((m) => ({
      localId: `r-${m.id}`,
      serverMessageId: m.id,
      role: m.role,
      text: m.text,
      cards: [],
      handoffSummary: null,
      notice: null,
      feedback: m.feedbackRating,
    }))
    scrollToBottom()
  } catch {
    saveConversationId(null)
  }
}

function resetConversation() {
  abortController?.abort()
  abortController = null
  isStreaming.value = false
  liveStatus.value = ''
  errorBanner.value = ''
  conversationId.value = null
  conversationClosed.value = false
  messages.value = []
  saveConversationId(null)
}

function toggleOpen() {
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    void restoreConversationIfAny()
    scrollToBottom()
  }
}

async function sendMessage() {
  const text = inputText.value.trim()
  if (!text || isStreaming.value || !auth.isAuthenticated) return

  errorBanner.value = ''
  inputText.value = ''

  messages.value.push({
    localId: `u-${++seq}`,
    serverMessageId: null,
    role: 'user',
    text,
    cards: [],
    handoffSummary: null,
    notice: null,
    feedback: null,
  })

  const assistantMsg: UiMessage = {
    localId: `a-${++seq}`,
    serverMessageId: null,
    role: 'assistant',
    text: '',
    cards: [],
    handoffSummary: null,
    notice: null,
    feedback: null,
  }
  messages.value.push(assistantMsg)
  scrollToBottom()

  isStreaming.value = true
  liveStatus.value = 'Đang suy nghĩ…'
  abortController = new AbortController()

  try {
    await streamAssistantChat(
      { conversationId: conversationId.value, message: text },
      {
        onMeta: (data) => {
          conversationId.value = data.conversationId
          saveConversationId(data.conversationId)
        },
        onStatus: (data) => {
          liveStatus.value = data.text
          scrollToBottom()
        },
        onDelta: (data) => {
          liveStatus.value = ''
          assistantMsg.text += data.text
          scrollToBottom()
        },
        onCard: (card) => {
          if (!assistantMsg.cards.some((c) => c.slug === card.slug)) {
            assistantMsg.cards.push(card)
            scrollToBottom()
          }
        },
        onHandoff: (data) => {
          assistantMsg.handoffSummary = data.summary
          scrollToBottom()
        },
        onNotice: (data) => {
          assistantMsg.notice = data.text
          scrollToBottom()
        },
        onDone: (data) => {
          assistantMsg.serverMessageId = data.messageId
          liveStatus.value = ''
        },
        onError: (data) => {
          const wait = data.retryAfterSeconds ? ` (${retryAfterText(data.retryAfterSeconds)})` : ''
          errorBanner.value = `${data.message}${wait}`
          liveStatus.value = ''
        },
      },
      abortController.signal,
    )
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    if (err instanceof ApiError) {
      if (err.code === 'assistant.conversation_closed') {
        conversationClosed.value = true
        errorBanner.value = err.message
      } else if (err.status === 429) {
        errorBanner.value = `Bạn gửi tin quá nhanh. Vui lòng thử lại ${retryAfterText(err.retryAfterSeconds)}.`
      } else {
        errorBanner.value = err.message
      }
    } else {
      errorBanner.value = 'Không kết nối được trợ lý AI. Vui lòng thử lại.'
    }
    if (!assistantMsg.text && assistantMsg.cards.length === 0 && !assistantMsg.notice) {
      messages.value.pop()
    }
  } finally {
    isStreaming.value = false
    liveStatus.value = ''
    abortController = null
    scrollToBottom()
  }
}

async function rateMessage(msg: UiMessage, rating: 1 | -1) {
  if (!msg.serverMessageId) return
  const prev = msg.feedback
  msg.feedback = rating
  msg.showReasonBox = rating === -1
  msg.reasonSaved = false
  try {
    await submitAssistantFeedback(msg.serverMessageId, rating, rating === -1 ? msg.reasonDraft : undefined)
  } catch {
    msg.feedback = prev
  }
}

async function submitDislikeReason(msg: UiMessage) {
  if (!msg.serverMessageId || !msg.reasonDraft?.trim()) return
  try {
    await submitAssistantFeedback(msg.serverMessageId, -1, msg.reasonDraft.trim())
    msg.reasonSaved = true
    msg.showReasonBox = false
  } catch {
    // giữ nguyên để thử lại
  }
}

watch(
  () => auth.isAuthenticated,
  (authed) => {
    if (!authed) resetConversation()
    void refreshStatus()
  },
)
onMounted(() => void refreshStatus())
onBeforeUnmount(() => abortController?.abort())
</script>

<template>
  <div v-if="visible" class="ai-widget-root">
    <button
      type="button"
      class="ai-fab"
      :aria-expanded="isOpen"
      aria-label="Mở trợ lý AI DXTechs"
      @click="toggleOpen"
    >
      <span class="ai-fab-dot" aria-hidden="true"></span>
      <span>{{ isOpen ? 'Đóng trợ lý' : 'Hỏi trợ lý AI' }}</span>
    </button>

    <section v-if="isOpen" class="ai-panel" role="dialog" aria-label="Trợ lý AI DXTechs">
      <header class="ai-header">
        <div>
          <h2 class="ai-title">Trợ lý AI DXTechs</h2>
          <p class="ai-sub">Tư vấn sản phẩm &amp; gói bản quyền</p>
        </div>
        <div class="ai-header-actions">
          <button
            v-if="auth.isAuthenticated && messages.length > 0"
            type="button"
            class="ai-icon-btn"
            title="Hội thoại mới"
            @click="resetConversation"
          >
            Mới
          </button>
          <button type="button" class="ai-icon-btn" aria-label="Đóng" @click="isOpen = false">✕</button>
        </div>
      </header>

      <p class="ai-notice">{{ status?.notice }}</p>

      <div v-if="!auth.isAuthenticated" class="ai-auth-gate">
        <p>Vui lòng đăng nhập tài khoản DXTechs để trò chuyện với trợ lý AI và tra cứu gợi ý gói phù hợp.</p>
        <RouterLink class="ai-primary-btn" :to="loginTarget" @click="isOpen = false">
          Đăng nhập để hỏi trợ lý
        </RouterLink>
      </div>

      <template v-else>
        <div ref="logEl" class="ai-log">
          <p v-if="messages.length === 0" class="ai-empty">
            Chào bạn! Bạn đang tìm phần mềm bản quyền hay gói dịch vụ nào? Hãy mô tả nhu cầu để mình tra giá và gợi ý nhé.
          </p>

          <div v-for="msg in messages" :key="msg.localId" class="ai-msg" :class="`ai-msg--${msg.role}`">
            <div v-if="msg.text" class="ai-bubble">{{ msg.text }}</div>

            <div v-if="msg.cards.length > 0" class="ai-cards">
              <RouterLink
                v-for="card in msg.cards"
                :key="card.slug"
                :to="card.url"
                class="ai-card"
                @click="isOpen = false"
              >
                <div class="ai-card-head">
                  <strong>{{ card.name }}</strong>
                  <span class="ai-stock" :class="card.inStock ? 'in' : 'out'">
                    {{ card.inStock ? 'Còn hàng' : 'Tạm hết' }}
                  </span>
                </div>
                <div v-if="card.variantName" class="ai-card-var">{{ card.variantName }}</div>
                <div class="ai-card-price">
                  <span>{{ formatVnd(card.priceVnd) }}</span>
                  <s v-if="card.compareAtPriceVnd && card.compareAtPriceVnd > card.priceVnd">
                    {{ formatVnd(card.compareAtPriceVnd) }}
                  </s>
                </div>
              </RouterLink>
            </div>

            <div v-if="msg.notice" class="ai-inline-notice">{{ msg.notice }}</div>

            <div v-if="msg.handoffSummary" class="ai-handoff">
              <p>Đội ngũ tư vấn DXTechs sẵn sàng hỗ trợ trực tiếp cho nhu cầu này.</p>
              <RouterLink
                class="ai-primary-btn"
                :to="{ name: 'contact', query: { topic: 'assistant', note: msg.handoffSummary } }"
                @click="isOpen = false"
              >
                Gặp nhân viên tư vấn →
              </RouterLink>
            </div>

            <div v-if="msg.role === 'assistant' && msg.serverMessageId" class="ai-feedback">
              <button
                type="button"
                class="ai-fb-btn"
                :class="{ active: msg.feedback === 1 }"
                aria-label="Hữu ích"
                @click="rateMessage(msg, 1)"
              >
                👍
              </button>
              <button
                type="button"
                class="ai-fb-btn"
                :class="{ active: msg.feedback === -1 }"
                aria-label="Chưa hữu ích"
                @click="rateMessage(msg, -1)"
              >
                👎
              </button>
              <span v-if="msg.reasonSaved" class="ai-fb-saved">Đã ghi nhận góp ý</span>
            </div>

            <form
              v-if="msg.showReasonBox && msg.serverMessageId"
              class="ai-reason-form"
              @submit.prevent="submitDislikeReason(msg)"
            >
              <input
                v-model="msg.reasonDraft"
                type="text"
                maxlength="500"
                placeholder="Góp ý ngắn (tuỳ chọn)…"
                class="ai-reason-input"
              />
              <button type="submit" class="ai-fb-btn" :disabled="!msg.reasonDraft?.trim()">Gửi</button>
            </form>
          </div>

          <div v-if="liveStatus" class="ai-status-line">{{ liveStatus }}</div>
        </div>

        <div v-if="errorBanner" class="ai-error">
          <span>{{ errorBanner }}</span>
          <button v-if="conversationClosed" type="button" class="ai-link-btn" @click="resetConversation">
            Mở hội thoại mới
          </button>
        </div>

        <form class="ai-composer" @submit.prevent="sendMessage">
          <input
            v-model="inputText"
            type="text"
            maxlength="2000"
            :disabled="isStreaming || conversationClosed"
            placeholder="Nhập câu hỏi của bạn…"
            class="ai-input"
          />
          <button
            type="submit"
            class="ai-send-btn"
            :disabled="isStreaming || conversationClosed || !inputText.trim()"
          >
            Gửi
          </button>
        </form>
      </template>
    </section>
  </div>
</template>

<style scoped>
.ai-widget-root {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 1200;
  font-family: inherit;
}

.ai-fab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border: 0;
  border-radius: 999px;
  background: #0066cc;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 10px 28px rgba(0, 102, 204, 0.32);
}

.ai-fab-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #6ee7b7;
}

.ai-panel {
  position: absolute;
  right: 0;
  bottom: 58px;
  width: min(400px, calc(100vw - 24px));
  max-height: min(620px, calc(100vh - 100px));
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid rgba(15, 34, 74, 0.12);
  border-radius: 16px;
  box-shadow: 0 20px 50px rgba(7, 14, 36, 0.18);
  overflow: hidden;
}

.ai-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: #0f224a;
  color: #fff;
}

.ai-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.ai-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.78);
}

.ai-header-actions {
  display: flex;
  gap: 6px;
}

.ai-icon-btn {
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: transparent;
  color: #fff;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}

.ai-notice {
  margin: 0;
  padding: 8px 14px;
  font-size: 11px;
  line-height: 1.45;
  color: #475569;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}

.ai-auth-gate {
  padding: 24px 18px;
  text-align: center;
  font-size: 14px;
  color: #334155;
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-items: center;
}

.ai-primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 16px;
  border-radius: 10px;
  background: #0066cc;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}

.ai-log {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ai-empty {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #475569;
  background: #f1f5f9;
  padding: 12px;
  border-radius: 12px;
}

.ai-msg {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ai-msg--user {
  align-items: flex-end;
}

.ai-msg--assistant {
  align-items: flex-start;
}

.ai-bubble {
  max-width: 88%;
  padding: 10px 13px;
  border-radius: 12px;
  font-size: 13.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.ai-msg--user .ai-bubble {
  background: #0066cc;
  color: #fff;
}

.ai-msg--assistant .ai-bubble {
  background: #f1f5f9;
  color: #0f172a;
}

.ai-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.ai-card {
  display: block;
  padding: 10px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  background: #fff;
  text-decoration: none;
  color: #0f172a;
}

.ai-card:hover {
  border-color: #0066cc;
}

.ai-card-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.ai-stock {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 999px;
  white-space: nowrap;
}

.ai-stock.in {
  background: #dcfce7;
  color: #166534;
}

.ai-stock.out {
  background: #fee2e2;
  color: #991b1b;
}

.ai-card-var {
  font-size: 12px;
  color: #64748b;
  margin-top: 2px;
}

.ai-card-price {
  margin-top: 4px;
  display: flex;
  gap: 8px;
  align-items: baseline;
  font-weight: 700;
  color: #0066cc;
  font-size: 13.5px;
}

.ai-card-price s {
  color: #94a3b8;
  font-weight: 400;
  font-size: 12px;
}

.ai-inline-notice,
.ai-handoff {
  font-size: 12.5px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #eff6ff;
  color: #1e3a8a;
  width: 100%;
  box-sizing: border-box;
}

.ai-handoff p {
  margin: 0 0 8px;
}

.ai-feedback {
  display: flex;
  gap: 6px;
}

.ai-fb-btn {
  border: 1px solid #e2e8f0;
  background: #fff;
  border-radius: 6px;
  padding: 2px 8px;
  cursor: pointer;
  font-size: 12px;
}

.ai-fb-btn.active {
  border-color: #0066cc;
  background: #eff6ff;
}

.ai-fb-saved {
  font-size: 11.5px;
  color: #166534;
  align-self: center;
}

.ai-reason-form {
  display: flex;
  gap: 6px;
  width: 100%;
}

.ai-reason-input {
  flex: 1 1 auto;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 5px 8px;
  font-size: 12px;
}

.ai-status-line {
  font-size: 12px;
  color: #64748b;
  font-style: italic;
}

.ai-error {
  padding: 8px 14px;
  background: #fef2f2;
  color: #b91c1c;
  font-size: 12.5px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ai-link-btn {
  border: 0;
  background: transparent;
  color: #0066cc;
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
}

.ai-composer {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid #e2e8f0;
  background: #fff;
}

.ai-input {
  flex: 1 1 auto;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  padding: 9px 12px;
  font-size: 13.5px;
  outline: none;
}

.ai-input:focus {
  border-color: #0066cc;
}

.ai-send-btn {
  border: 0;
  border-radius: 10px;
  background: #0066cc;
  color: #fff;
  padding: 0 16px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.ai-send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
