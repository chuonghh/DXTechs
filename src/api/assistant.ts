// API client cho module Assistant (ADR-016, PR-C8): status, chat SSE (fetch + ReadableStream),
// lịch sử hội thoại, đánh giá 👍/👎 và API quản trị AI-P.
import { api, apiStream } from './client'

export interface AssistantStatus {
  enabled: boolean
  requiresLogin: boolean
  notice: string
}

export interface AssistantProductCard {
  slug: string
  name: string
  variantName: string | null
  priceVnd: number
  compareAtPriceVnd: number | null
  inStock: boolean
  url: string
}

export interface AssistantMessageItem {
  id: string
  seq: number
  role: 'user' | 'assistant'
  text: string
  createdAt: string
  feedbackRating: -1 | 1 | null
}

export interface AssistantConversation {
  id: string
  status: 'open' | 'closed' | 'handed_off'
  turnCount: number
  createdAt: string
  lastMessageAt: string
  messages: AssistantMessageItem[]
}

export interface AssistantStreamHandlers {
  onMeta?: (data: { conversationId: string; messageId: string }) => void
  onStatus?: (data: { text: string }) => void
  onDelta?: (data: { text: string }) => void
  onCard?: (card: AssistantProductCard) => void
  onHandoff?: (data: { summary: string }) => void
  onNotice?: (data: { code: string; text: string }) => void
  onDone?: (data: { messageId: string | null; stopReason: string }) => void
  onError?: (data: { code: string; message: string; retryAfterSeconds?: number | null }) => void
}

export function getAssistantStatus(signal?: AbortSignal): Promise<AssistantStatus> {
  return api.get<AssistantStatus>('/assistant/status', { signal })
}

export function getAssistantConversation(id: string, signal?: AbortSignal): Promise<AssistantConversation> {
  return api.get<AssistantConversation>(`/assistant/conversations/${encodeURIComponent(id)}`, { signal })
}

export function submitAssistantFeedback(
  messageId: string,
  rating: 1 | -1,
  reason?: string,
): Promise<void> {
  return api.post<void>(`/assistant/messages/${encodeURIComponent(messageId)}/feedback`, {
    rating,
    reason: reason?.trim() || null,
  })
}

/**
 * Gửi tin nhắn tới `POST /api/assistant/chat` và đọc luồng SSE bằng ReadableStream + TextDecoder.
 * Tự tách các khối sự kiện theo dòng trống (`\n\n` hoặc `\r\n\r\n`).
 */
export async function streamAssistantChat(
  payload: { conversationId: string | null; message: string },
  handlers: AssistantStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  await apiStream(
    '/assistant/chat',
    { method: 'POST', body: payload, signal },
    async (response) => {
      const reader = response.body?.getReader()
      if (!reader) return

      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          buffer = drainSseBuffer(buffer, handlers)
        }
        buffer += decoder.decode()
        if (buffer.trim()) drainSseBuffer(`${buffer}\n\n`, handlers)
      } finally {
        reader.releaseLock()
      }
    },
  )
}

/** Parse các frame SSE đã hoàn chỉnh trong buffer, trả về phần dư chưa đủ frame. */
export function drainSseBuffer(buffer: string, handlers: AssistantStreamHandlers): string {
  const normalized = buffer.replace(/\r\n/g, '\n')
  const parts = normalized.split('\n\n')
  const remainder = parts.pop() ?? ''

  for (const frame of parts) {
    if (!frame.trim()) continue
    let eventName = 'message'
    const dataLines: string[] = []

    for (const line of frame.split('\n')) {
      if (line.startsWith(':')) continue
      if (line.startsWith('event:')) eventName = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }

    if (dataLines.length === 0) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(dataLines.join('\n'))
    } catch {
      continue
    }

    switch (eventName) {
      case 'meta':
        handlers.onMeta?.(parsed as { conversationId: string; messageId: string })
        break
      case 'status':
        handlers.onStatus?.(parsed as { text: string })
        break
      case 'delta':
        handlers.onDelta?.(parsed as { text: string })
        break
      case 'card':
        handlers.onCard?.(parsed as AssistantProductCard)
        break
      case 'handoff':
        handlers.onHandoff?.(parsed as { summary: string })
        break
      case 'notice':
        handlers.onNotice?.(parsed as { code: string; text: string })
        break
      case 'done':
        handlers.onDone?.(parsed as { messageId: string | null; stopReason: string })
        break
      case 'error':
        handlers.onError?.(parsed as { code: string; message: string; retryAfterSeconds?: number | null })
        break
    }
  }

  return remainder
}
