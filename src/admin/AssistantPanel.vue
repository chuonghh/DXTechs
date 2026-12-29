<script setup lang="ts">
// Panel Quản trị Trợ lý AI (ADR-016, AI-P): theo dõi chi phí usage_daily so với trần ngày,
// tỷ lệ cache_read, danh sách hội thoại, lọc các câu bị 👎 và xem chi tiết tin nhắn + tool_calls.
import { computed, onMounted, ref, watch } from 'vue'
import {
  getAdminAssistantConversation,
  getAdminAssistantUsage,
  listAdminAssistantConversations,
  type AdminAssistantConversationDetail,
  type AdminAssistantConversationItem,
  type AdminAssistantUsageResponse,
} from '../api'

const onlyDisliked = ref(false)
const daysWindow = ref(30)
const loading = ref(false)
const error = ref('')

const usage = ref<AdminAssistantUsageResponse | null>(null)
const conversations = ref<AdminAssistantConversationItem[]>([])
const selectedId = ref<string | null>(null)
const detail = ref<AdminAssistantConversationDetail | null>(null)
const detailLoading = ref(false)

function formatUsd(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(4)}`
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso))
}

const totals = computed(() => {
  const days = usage.value?.days ?? []
  const requests = days.reduce((s, d) => s + d.requests, 0)
  const conversationsCount = days.reduce((s, d) => s + d.conversations, 0)
  const costMicroUsd = days.reduce((s, d) => s + d.costMicroUsd, 0)
  const inputTokens = days.reduce((s, d) => s + d.inputTokens, 0)
  const cacheReadTokens = days.reduce((s, d) => s + d.cacheReadTokens, 0)
  const refusals = days.reduce((s, d) => s + d.refusals, 0)
  const errors = days.reduce((s, d) => s + d.errors, 0)
  const cacheRatio =
    inputTokens + cacheReadTokens > 0 ? Math.round((cacheReadTokens / (inputTokens + cacheReadTokens)) * 100) : 0
  return { requests, conversationsCount, costMicroUsd, cacheRatio, refusals, errors }
})

const todayUsageMicroUsd = computed(() => {
  const days = usage.value?.days ?? []
  if (days.length === 0) return 0
  const latestDay = days[0]?.day
  return days.filter((d) => d.day === latestDay).reduce((s, d) => s + d.costMicroUsd, 0)
})

const budgetPct = computed(() => {
  const budget = usage.value?.dailyBudgetMicroUsd ?? 0
  if (budget <= 0) return 0
  return Math.min(100, Math.round((todayUsageMicroUsd.value / budget) * 100))
})

async function loadAll() {
  loading.value = true
  error.value = ''
  try {
    const [u, convs] = await Promise.all([
      getAdminAssistantUsage(daysWindow.value),
      listAdminAssistantConversations({ onlyDisliked: onlyDisliked.value, limit: 50 }),
    ])
    usage.value = u
    conversations.value = convs
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Không tải được dữ liệu Trợ lý AI.'
  } finally {
    loading.value = false
  }
}

async function openConversation(id: string) {
  selectedId.value = id
  detail.value = null
  detailLoading.value = true
  try {
    detail.value = await getAdminAssistantConversation(id)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Không tải được chi tiết hội thoại.'
  } finally {
    detailLoading.value = false
  }
}

watch([onlyDisliked, daysWindow], () => void loadAll())
onMounted(() => void loadAll())
</script>

<template>
  <section class="ai-adm">
    <div class="ai-adm-head">
      <div>
        <h2>Giám sát Trợ lý AI</h2>
        <p class="ai-adm-sub">Chi phí ước tính theo ngày (giờ VN), tỷ lệ Prompt Cache, hội thoại và phản hồi 👎.</p>
      </div>
      <div class="ai-adm-controls">
        <select v-model.number="daysWindow" class="ai-adm-select" aria-label="Khoảng ngày">
          <option :value="7">7 ngày gần nhất</option>
          <option :value="30">30 ngày gần nhất</option>
          <option :value="90">90 ngày gần nhất</option>
        </select>
        <label class="ai-adm-check">
          <input v-model="onlyDisliked" type="checkbox" />
          <span>Chỉ xem hội thoại bị 👎</span>
        </label>
        <button type="button" class="btn-outline" :disabled="loading" @click="loadAll">Làm mới</button>
      </div>
    </div>

    <p v-if="error" class="ai-adm-error">{{ error }}</p>

    <div class="ai-kpi-grid">
      <article class="ai-kpi">
        <span class="ai-kpi-label">Chi phí kỳ ({{ daysWindow }} ngày)</span>
        <strong class="ai-kpi-val">{{ formatUsd(totals.costMicroUsd) }}</strong>
        <span class="ai-kpi-meta">Trần ngày: ${{ usage?.dailyBudgetUsd ?? 10 }} (ngày gần nhất: {{ budgetPct }}%)</span>
      </article>
      <article class="ai-kpi">
        <span class="ai-kpi-label">Lượt gọi / Hội thoại</span>
        <strong class="ai-kpi-val">{{ totals.requests }} / {{ totals.conversationsCount }}</strong>
        <span class="ai-kpi-meta">Từ chối: {{ totals.refusals }} · Lỗi: {{ totals.errors }}</span>
      </article>
      <article class="ai-kpi">
        <span class="ai-kpi-label">Tỷ lệ đọc Cache</span>
        <strong class="ai-kpi-val">{{ totals.cacheRatio }}%</strong>
        <span class="ai-kpi-meta">Càng cao càng tiết kiệm chi phí input</span>
      </article>
    </div>

    <div class="ai-split">
      <div class="ai-card-box">
        <h3>Hội thoại gần đây ({{ conversations.length }})</h3>
        <div v-if="loading" class="ai-empty">Đang tải…</div>
        <div v-else-if="conversations.length === 0" class="ai-empty">Chưa có hội thoại nào khớp bộ lọc.</div>
        <div v-else class="ai-table-wrap">
          <table class="ai-table">
            <thead>
              <tr>
                <th>Cập nhật</th>
                <th>Model</th>
                <th>Lượt</th>
                <th>Chi phí</th>
                <th>👎</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in conversations"
                :key="c.id"
                :class="{ active: selectedId === c.id }"
                @click="openConversation(c.id)"
              >
                <td>{{ formatDateTime(c.lastMessageAt) }}</td>
                <td><code>{{ c.model }}</code></td>
                <td>{{ c.turnCount }}</td>
                <td>{{ formatUsd(c.costMicroUsd) }}</td>
                <td>
                  <span v-if="c.dislikeCount > 0" class="ai-pill-bad">{{ c.dislikeCount }}</span>
                  <span v-else>0</span>
                </td>
                <td><span class="ai-pill">{{ c.status }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="ai-card-box">
        <h3>Chi tiết hội thoại</h3>
        <div v-if="!selectedId" class="ai-empty">Chọn một hội thoại bên trái để xem tin nhắn và log gọi tool.</div>
        <div v-else-if="detailLoading" class="ai-empty">Đang tải chi tiết…</div>
        <div v-else-if="detail" class="ai-detail">
          <div class="ai-detail-meta">
            <span>Prompt: <code>{{ detail.promptVersion }}</code></span>
            <span>Chi phí: <strong>{{ formatUsd(detail.costMicroUsd) }}</strong></span>
            <span>Trạng thái: <strong>{{ detail.status }}</strong></span>
          </div>

          <div class="ai-msg-list">
            <div v-for="m in detail.messages" :key="m.id" class="ai-msg-row" :class="m.role">
              <div class="ai-msg-head">
                <strong>{{ m.role === 'user' ? 'Khách' : 'Trợ lý' }}</strong>
                <span>{{ formatDateTime(m.createdAt) }}</span>
                <span v-if="m.feedbackRating === 1">👍</span>
                <span v-else-if="m.feedbackRating === -1" class="ai-pill-bad">👎</span>
              </div>
              <p class="ai-msg-text">{{ m.text }}</p>
            </div>
          </div>

          <div v-if="detail.toolCalls.length > 0" class="ai-tools-box">
            <h4>Lịch sử gọi Tool ({{ detail.toolCalls.length }})</h4>
            <div v-for="tc in detail.toolCalls" :key="tc.id" class="ai-tool-item">
              <div class="ai-tool-head">
                <code>{{ tc.name }}</code>
                <span>{{ tc.durationMs }}ms</span>
                <span v-if="tc.isError" class="ai-pill-bad">error</span>
              </div>
              <pre class="ai-tool-json">in: {{ tc.inputJson }}&#10;out: {{ tc.resultSummaryJson ?? '{}' }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ai-adm { display: flex; flex-direction: column; gap: 20px; }
.ai-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.ai-adm-head h2 { margin: 0 0 4px; font-size: 22px; color: #0b1a38; }
.ai-adm-sub { margin: 0; color: var(--adm-ink-2); font-size: 14px; }
.ai-adm-controls { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.ai-adm-select { padding: 8px 12px; border: 1px solid var(--adm-line); border-radius: 10px; background: #fff; font-size: 13.5px; }
.ai-adm-check { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; cursor: pointer; }
.ai-adm-error { margin: 0; padding: 10px 14px; border-radius: 10px; background: #fef2f2; color: #b91c1c; font-size: 13.5px; }

.ai-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
.ai-kpi { background: #fff; border: 1px solid var(--adm-line); border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
.ai-kpi-label { font-size: 12.5px; color: var(--adm-ink-2); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
.ai-kpi-val { font-size: 24px; color: #0b1a38; }
.ai-kpi-meta { font-size: 12.5px; color: var(--adm-ink-2); }

.ai-split { display: grid; grid-template-columns: 1.1fr 1fr; gap: 16px; align-items: start; }
@media (max-width: 960px) { .ai-split { grid-template-columns: 1fr; } }

.ai-card-box { background: #fff; border: 1px solid var(--adm-line); border-radius: 14px; padding: 16px; }
.ai-card-box h3 { margin: 0 0 12px; font-size: 16px; color: #0b1a38; }
.ai-empty { padding: 20px 0; color: var(--adm-ink-2); font-size: 14px; }

.ai-table-wrap { overflow-x: auto; }
.ai-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.ai-table th, .ai-table td { text-align: left; padding: 9px 8px; border-bottom: 1px solid var(--adm-line); }
.ai-table tbody tr { cursor: pointer; }
.ai-table tbody tr:hover { background: #f8fafc; }
.ai-table tbody tr.active { background: #eff6ff; }

.ai-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #e2e8f0; font-size: 11.5px; }
.ai-pill-bad { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #fee2e2; color: #991b1b; font-weight: 700; font-size: 11.5px; }

.ai-detail { display: flex; flex-direction: column; gap: 14px; }
.ai-detail-meta { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; color: var(--adm-ink-2); padding-bottom: 8px; border-bottom: 1px solid var(--adm-line); }
.ai-msg-list { display: flex; flex-direction: column; gap: 10px; max-height: 360px; overflow-y: auto; }
.ai-msg-row { padding: 10px 12px; border-radius: 10px; background: #f8fafc; }
.ai-msg-row.user { background: #eff6ff; }
.ai-msg-head { display: flex; gap: 8px; align-items: center; font-size: 12px; color: var(--adm-ink-2); margin-bottom: 4px; }
.ai-msg-text { margin: 0; font-size: 13.5px; white-space: pre-wrap; word-break: break-word; color: #0f172a; }

.ai-tools-box h4 { margin: 0 0 8px; font-size: 14px; color: #0b1a38; }
.ai-tool-item { border: 1px solid var(--adm-line); border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; }
.ai-tool-head { display: flex; gap: 8px; align-items: center; font-size: 12.5px; margin-bottom: 4px; }
.ai-tool-json { margin: 0; font-size: 11.5px; white-space: pre-wrap; word-break: break-all; color: #334155; background: #f8fafc; padding: 6px; border-radius: 6px; }
</style>
