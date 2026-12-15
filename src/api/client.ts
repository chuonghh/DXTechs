// Lớp gọi API dùng chung cho toàn bộ client.
// - Base URL: dev/preview '/api' (Vite proxy, cùng origin); production 'https://api.dxtechs.com/api'.
// - Mọi request đi qua đây: một chỗ duy nhất để gắn base URL, timeout, header, xử lý lỗi,
//   gắn access token (Bearer) và tự làm mới phiên một lần khi server báo token hết hạn (401) — xem api/auth.ts.
// - Chỉ dùng fetch có sẵn của trình duyệt, không thêm thư viện.

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '')
const DEFAULT_TIMEOUT_MS = 15_000

/** Lỗi theo chuẩn RFC 7807 mà ASP.NET Core trả về (AddProblemDetails / ValidationProblem). */
export interface ProblemDetails {
  type?: string
  title?: string
  status?: number
  detail?: string
  /** Lỗi validation theo từng field: { "Email": ["Email không hợp lệ"] }. */
  errors?: Record<string, string[]>
  [key: string]: unknown
}

/**
 * Lỗi khi gọi API.
 * status = 0 nghĩa là không nhận được phản hồi (mất mạng, server sập, quá thời gian chờ).
 */
export class ApiError extends Error {
  readonly status: number
  readonly problem?: ProblemDetails

  constructor(status: number, message: string, problem?: ProblemDetails) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }

  get isNetworkError(): boolean {
    return this.status === 0
  }

  /** Mã lỗi nghiệp vụ của server (ProblemDetails.extensions.code), ví dụ "sales.price_changed". */
  get code(): string | undefined {
    const c = this.problem?.code
    return typeof c === 'string' ? c : undefined
  }

  /**
   * Số giây nên chờ trước khi thử lại (429). Ưu tiên `retryAfterSeconds` trong body, sau đó header `Retry-After`
   * (server đã expose header này qua CORS — PR-25b).
   */
  get retryAfterSeconds(): number | undefined {
    const fromBody = this.problem?.retryAfterSeconds
    if (typeof fromBody === 'number' && fromBody > 0) return fromBody
    const fromHeader = this.problem?.[RETRY_AFTER_KEY]
    return typeof fromHeader === 'number' && fromHeader > 0 ? fromHeader : undefined
  }
}

/** Khoá nội bộ lưu giá trị header Retry-After vào problem (không trùng field nào của server). */
const RETRY_AFTER_KEY = '__retryAfterHeader'

/** "thử lại sau 12 phút" / "sau 40 giây" — dùng cho thông báo 429. */
export function retryAfterText(seconds: number | undefined): string {
  if (!seconds) return 'sau ít phút'
  if (seconds < 60) return `sau ${Math.ceil(seconds)} giây`
  return `sau ${Math.ceil(seconds / 60)} phút`
}

type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  /** Object/array sẽ được gửi dạng JSON; FormData được gửi nguyên trạng (upload file). */
  body?: unknown
  /** Query string; giá trị null/undefined bị bỏ qua. */
  query?: Record<string, QueryValue>
  timeoutMs?: number
  /** Không gắn Bearer và không tự refresh (dùng cho chính các endpoint /auth/*). */
  skipAuth?: boolean
}

/** Do api/auth.ts đăng ký — tránh import vòng giữa client.ts và auth.ts. */
interface AuthHooks {
  getAccessToken: () => string | null
  /** true = đã có access token mới, gửi lại request được. */
  refresh: () => Promise<boolean>
}

let authHooks: AuthHooks | undefined

export function setAuthHooks(hooks: AuthHooks) {
  authHooks = hooks
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) params.append(key, String(value))
  }
  const qs = params.toString()
  return `${BASE_URL}${normalizedPath}${qs ? `?${qs}` : ''}`
}

async function toApiError(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? ''
  let problem: ProblemDetails | undefined
  if (contentType.includes('json')) {
    try {
      problem = (await response.json()) as ProblemDetails
    } catch {
      problem = undefined
    }
  }
  const retryAfter = Number(response.headers.get('retry-after'))
  if (Number.isFinite(retryAfter) && retryAfter > 0) problem = { ...problem, [RETRY_AFTER_KEY]: retryAfter }
  const message = problem?.detail || problem?.title || `Yêu cầu thất bại (HTTP ${response.status})`
  return new ApiError(response.status, message, problem)
}

/** Cách đọc phần thân của một phản hồi thành công. Chạy TRONG thời gian chờ (timeout tính cả lúc tải body). */
type ReadBody<T> = (response: Response) => Promise<T>

const readJsonOrText = async <T>(response: Response): Promise<T> => {
  if (response.status === 204) return undefined as T
  const contentType = response.headers.get('content-type') ?? ''
  return (contentType.includes('json') ? await response.json() : await response.text()) as T
}

/**
 * Bọc một lần gửi: access token hết hạn/không hợp lệ (401) ⇒ làm mới phiên một lần rồi gửi lại. Không lặp vô hạn:
 * nếu lần gửi lại vẫn 401 thì lỗi được trả thẳng cho nơi gọi.
 */
async function withAuthRetry<T>(options: RequestOptions, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    const hadToken = !options.skipAuth && !!authHooks?.getAccessToken()
    if (error instanceof ApiError && error.status === 401 && hadToken && authHooks && (await authHooks.refresh())) {
      return run()
    }
    throw error
  }
}

export function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return withAuthRetry(options, () => send(path, options, readJsonOrText<T>))
}

/**
 * Như apiRequest nhưng trả kèm header phản hồi — dùng khi server đặt thông tin ở header
 * (ví dụ `X-Total-Count` của hàng chờ đối soát). Header phải được server expose qua CORS mới đọc được.
 */
export function apiRequestWithHeaders<T>(path: string, options: RequestOptions = {}): Promise<{ data: T; headers: Headers }> {
  return withAuthRetry(options, () =>
    send(path, options, async (response) => ({ data: await readJsonOrText<T>(response), headers: response.headers })),
  )
}

/**
 * Mở stream SSE (ví dụ `POST /api/assistant/chat`) qua fetch + ReadableStream để gửi kèm Bearer token,
 * tự làm mới token khi 401 và parse `ProblemDetails` cho lỗi trước khi mở stream.
 */
export function apiStream(
  path: string,
  options: RequestOptions,
  onResponse: (response: Response) => Promise<void>,
): Promise<void> {
  const opts: RequestOptions = {
    timeoutMs: 110_000,
    ...options,
    headers: { Accept: 'text/event-stream', ...(options.headers as Record<string, string> | undefined) },
  }
  return withAuthRetry(opts, () => send(path, opts, onResponse))
}

export interface DownloadedFile {
  blob: Blob
  fileName: string
}

/**
 * Tải file (CSV/XLSX…) qua fetch để gắn được Bearer token — web và API khác origin nên không dùng được
 * `<a href download>` (link thường không mang header Authorization). Tên file lấy từ `Content-Disposition`.
 * Mặc định chờ tối đa 2 phút vì file lớn được server sinh và đẩy về sau khi ghi xong.
 */
export function apiDownload(path: string, options: RequestOptions & { fallbackName: string }): Promise<DownloadedFile> {
  const { fallbackName, ...rest } = options
  const opts: RequestOptions = { timeoutMs: 120_000, ...rest, headers: { Accept: '*/*', ...(rest.headers as Record<string, string> | undefined) } }
  return withAuthRetry(opts, () =>
    send(path, opts, async (response) => ({
      blob: await response.blob(),
      fileName: fileNameFrom(response.headers.get('content-disposition')) ?? fallbackName,
    })),
  )
}

/** Đọc tên file từ `attachment; filename="x.csv"` hoặc `filename*=UTF-8''x.csv`. Bỏ ký tự đường dẫn để an toàn. */
export function fileNameFrom(header: string | null): string | undefined {
  if (!header) return undefined
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header)
  let name: string | undefined
  if (star?.[1]) {
    try {
      name = decodeURIComponent(star[1].trim())
    } catch {
      name = undefined
    }
  }
  name ??= /filename\s*=\s*"?([^";]+)"?/i.exec(header)?.[1]?.trim()
  const safe = name?.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim()
  return safe || undefined
}

/** Đưa blob cho trình duyệt lưu (tạo object URL tạm rồi thu hồi). */
export function saveFile({ blob, fileName }: DownloadedFile) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Thu hồi sau một nhịp: một số trình duyệt bắt đầu tải bất đồng bộ sau click().
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

async function send<T>(path: string, options: RequestOptions, read: ReadBody<T>): Promise<T> {
  const { body, query, timeoutMs = DEFAULT_TIMEOUT_MS, headers, signal, skipAuth, ...init } = options

  // Gộp timeout với signal của nơi gọi (ví dụ huỷ request khi rời trang).
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const forwardAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) forwardAbort()
  else signal?.addEventListener('abort', forwardAbort, { once: true })

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const requestHeaders = new Headers(headers)
  if (!requestHeaders.has('Accept')) requestHeaders.set('Accept', 'application/json')
  if (body !== undefined && !isFormData && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json')
  }
  const token = skipAuth ? null : authHooks?.getAccessToken()
  if (token && !requestHeaders.has('Authorization')) requestHeaders.set('Authorization', `Bearer ${token}`)

  try {
    const response = await fetch(buildUrl(path, query), {
      ...init,
      headers: requestHeaders,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
      // API ở https://api.dxtechs.com — khác origin nhưng cùng site với https://dxtechs.com:
      // 'include' để cookie phiên đăng nhập (httpOnly, SameSite=Strict, Phase 2) đi kèm request.
      // Server chỉ cho phép đúng origin của web (CORS AllowCredentials), không dùng '*'.
      credentials: init.credentials ?? 'include',
      signal: controller.signal,
    })

    if (!response.ok) throw await toApiError(response)
    return await read(response)
  } catch (error) {
    if (error instanceof ApiError) throw error
    // Nơi gọi tự huỷ → ném lại nguyên lỗi AbortError để họ bỏ qua.
    if (signal?.aborted) throw error
    if (timedOut) throw new ApiError(0, 'Máy chủ phản hồi quá lâu, vui lòng thử lại.')
    throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}

type BodylessOptions = Omit<RequestOptions, 'method' | 'body'>
type BodyOptions = Omit<RequestOptions, 'method'>

export const api = {
  get: <T>(path: string, options?: BodylessOptions) => apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: BodyOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: BodyOptions) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: BodyOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: BodylessOptions) => apiRequest<T>(path, { ...options, method: 'DELETE' }),
}
