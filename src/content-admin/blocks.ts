// Soạn khối nội dung (CT-C2): đổi qua lại giữa khối của server và dạng dễ sửa trên form.
// Định dạng trong đoạn chữ dùng cú pháp ngắn — **đậm**, *nghiêng*, [chữ](đường-dẫn) — rồi đổi thành mảng "đoạn chữ" có cờ
// (ADR-015 §3: không có HTML). Server vẫn kiểm lại mọi khối (loại, độ dài, link chỉ /… hoặc https://).
import type { ContentBlock, Span } from '../api'

export type BlockType = ContentBlock['type']

/** Một khối trên form: mọi trường ở dạng chữ để gắn v-model. */
export interface EditBlock {
  id: string
  type: BlockType
  level: 2 | 3
  text: string
  ordered: boolean
  items: string
  mediaId: string
  alt: string
  caption: string
  tone: 'info' | 'warn'
  cite: string
  label: string
  href: string
  question: string
}

export const BLOCK_TYPES: { type: BlockType; label: string; icon: string; hint: string }[] = [
  { type: 'heading', label: 'Tiêu đề', icon: 'H', hint: 'Mục lớn (H2) hoặc mục nhỏ (H3)' },
  { type: 'paragraph', label: 'Đoạn văn', icon: '¶', hint: 'Chữ thường, có đậm/nghiêng/link' },
  { type: 'list', label: 'Danh sách', icon: '≡', hint: 'Gạch đầu dòng hoặc đánh số' },
  { type: 'image', label: 'Ảnh', icon: '▣', hint: 'Ảnh từ thư viện + mô tả' },
  { type: 'callout', label: 'Ghi chú nổi bật', icon: '!', hint: 'Hộp thông tin / cảnh báo' },
  { type: 'quote', label: 'Trích dẫn', icon: '❝', hint: 'Câu trích + nguồn' },
  { type: 'cta', label: 'Nút kêu gọi', icon: '→', hint: 'Nút dẫn tới trang khác' },
  { type: 'faq', label: 'Hỏi – đáp', icon: '?', hint: 'Một cặp câu hỏi – trả lời' },
]

const TOKEN = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g

/** "Xem **bảng giá** tại [đây](/bang-gia)" ⇒ các đoạn chữ có cờ. */
export function parseMarkup(source: string): Span[] {
  const spans: Span[] = []
  let last = 0
  for (const match of source.matchAll(TOKEN)) {
    const index = match.index ?? 0
    if (index > last) spans.push({ text: source.slice(last, index) })
    if (match[1] !== undefined) spans.push({ text: match[1], bold: true })
    else if (match[2] !== undefined) spans.push({ text: match[2], italic: true })
    else spans.push({ text: match[3], href: match[4] })
    last = index + match[0].length
  }
  if (last < source.length) spans.push({ text: source.slice(last) })
  return spans.filter((s) => s.text.length > 0)
}

/** Ngược lại của parseMarkup (link giữ chữ, bỏ đậm/nghiêng bên trong link). */
export function toMarkup(spans: Span[] | undefined): string {
  return (spans ?? [])
    .map((s) => (s.href ? `[${s.text}](${s.href})` : s.bold ? `**${s.text}**` : s.italic ? `*${s.text}*` : s.text))
    .join('')
}

export function newBlockId(): string {
  return `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function emptyBlock(type: BlockType): EditBlock {
  return {
    id: newBlockId(), type, level: 2, text: '', ordered: false, items: '', mediaId: '', alt: '', caption: '',
    tone: 'info', cite: '', label: '', href: '', question: '',
  }
}

export function toEditBlock(block: ContentBlock): EditBlock {
  const e = emptyBlock(block.type)
  e.id = block.id
  switch (block.type) {
    case 'heading': e.level = block.level; e.text = block.text; break
    case 'paragraph': e.text = toMarkup(block.spans); break
    case 'list': e.ordered = !!block.ordered; e.items = block.items.map((item) => toMarkup(item)).join('\n'); break
    case 'image': e.mediaId = block.mediaId; e.alt = block.alt; e.caption = block.caption ?? ''; break
    case 'callout': e.tone = block.tone; e.text = toMarkup(block.spans); break
    case 'quote': e.text = toMarkup(block.spans); e.cite = block.cite ?? ''; break
    case 'cta': e.label = block.label; e.href = block.href; break
    case 'faq': e.question = block.question; e.text = toMarkup(block.answer); break
  }
  return e
}

/** Khối trên form ⇒ khối gửi server. Khối rỗng (chưa nhập gì) bị bỏ để không bị server từ chối vì thiếu chữ. */
export function fromEditBlock(e: EditBlock): ContentBlock | null {
  const text = e.text.trim()
  switch (e.type) {
    case 'heading': return text ? { id: e.id, type: 'heading', level: e.level, text } : null
    case 'paragraph': return text ? { id: e.id, type: 'paragraph', spans: parseMarkup(text) } : null
    case 'list': {
      const items = e.items.split('\n').map((l) => l.trim()).filter(Boolean).map(parseMarkup)
      return items.length ? { id: e.id, type: 'list', ordered: e.ordered, items } : null
    }
    case 'image':
      return e.mediaId ? { id: e.id, type: 'image', mediaId: e.mediaId, alt: e.alt.trim(), caption: e.caption.trim() || null } : null
    case 'callout': return text ? { id: e.id, type: 'callout', tone: e.tone, spans: parseMarkup(text) } : null
    case 'quote': return text ? { id: e.id, type: 'quote', spans: parseMarkup(text), cite: e.cite.trim() || null } : null
    case 'cta': return e.label.trim() || e.href.trim() ? { id: e.id, type: 'cta', label: e.label.trim(), href: e.href.trim() } : null
    case 'faq': return e.question.trim() || text ? { id: e.id, type: 'faq', question: e.question.trim(), answer: parseMarkup(text) } : null
  }
}

export function toContentBlocks(edits: EditBlock[]): ContentBlock[] {
  return edits.map(fromEditBlock).filter((b): b is ContentBlock => b !== null)
}

/** Slug gợi ý từ tiêu đề (giống cách web tạo slug cũ) — chỉ dùng khi TẠO bài; sau đó slug cố định. */
export function suggestSlug(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 150)
    .replace(/-$/, '')
}


// ---------------------------------------------------------------------------------------------------------------------
// "Viết nhanh" (CT-UI-6): cả thân bài là MỘT ô văn bản, giống soạn trên WordPress/Word.
//   Enter            = đoạn văn mới                      (mỗi dòng có chữ là một đoạn; dòng trống chỉ để cho dễ nhìn)
//   dòng kết thúc `\` = xuống dòng mềm, vẫn cùng đoạn
//   ## / ### / #     = tiêu đề H2 / H3 / H2
//   - mục            = gạch đầu dòng · 1. mục = đánh số   (các dòng liền nhau là một danh sách; dòng trống ngắt danh sách)
//   > câu trích      = trích dẫn (dòng cuối `> — Nguồn` = nguồn)
//   [[khối id: …]]   = khối KHÔNG biểu diễn được bằng chữ (ảnh, ghi chú, nút, hỏi–đáp): giữ nguyên, chỉ đổi chỗ/xoá bằng cách
//                      cắt/dán/xoá dòng này; sửa nội dung ở chế độ Khối.
// Đổi qua lại không mất gì: blocksToQuickText → quickTextToBlocks cho ra đúng các khối ban đầu (có test trong tài liệu CT-UI-6).
// ---------------------------------------------------------------------------------------------------------------------

/** Khối chỉ có ở dạng thẻ: không thể viết thành chữ thường. */
const OPAQUE: BlockType[] = ['image', 'callout', 'cta', 'faq']
export const isOpaque = (b: EditBlock) => OPAQUE.includes(b.type)

const TOKEN_LINE = /^\[\[khối ([^\s:\]]+):.*\]\]$/
/** Dòng chữ thường mà nếu đứng đầu dòng sẽ bị hiểu thành cú pháp khối ⇒ phải thêm `\` phía trước. */
const SYNTAX_START = /^(#{1,3} |[-*] |\d+[.)] |> ?|\[\[khối |\\)/

function opaqueLabel(b: EditBlock): string {
  const text = (b.type === 'image' ? `Ảnh — ${b.alt || 'chưa có mô tả'}` : b.type === 'callout' ? `Ghi chú — ${b.text}`
    : b.type === 'cta' ? `Nút — ${b.label}` : `Hỏi–đáp — ${b.question}`)
  return text.replace(/\s+/g, ' ').replace(/[\]\[]/g, '').slice(0, 60)
}

/** Một dòng chữ thường của đoạn văn ⇒ dòng trong ô viết nhanh (escape đầu dòng, nhân đôi `\` ở cuối). */
function escapeLine(line: string, hardBreak: boolean): string {
  const escaped = SYNTAX_START.test(line) ? `\\${line}` : line
  const trailing = /\\*$/.exec(escaped)![0].length
  return escaped + '\\'.repeat(trailing) + (hardBreak ? '\\' : '')
}

export function blocksToQuickText(blocks: EditBlock[]): string {
  const out: string[] = []
  for (const b of blocks) {
    const text = b.text.trim()
    switch (b.type) {
      case 'heading': if (text) out.push(`${b.level === 3 ? '###' : '##'} ${text.replace(/\s*\n\s*/g, ' ')}`); break
      case 'paragraph': {
        // Đoạn cũ có dòng trống bên trong ⇒ tách thành nhiều đoạn (đúng ý người viết).
        for (const para of text.split(/\n\s*\n/)) {
          const lines = para.split('\n').map((l) => l.trim()).filter(Boolean)
          if (lines.length) out.push(lines.map((l, i) => escapeLine(l, i < lines.length - 1)).join('\n'))
        }
        break
      }
      case 'list': {
        const items = b.items.split('\n').map((l) => l.trim()).filter(Boolean)
        if (items.length) out.push(items.map((item, i) => `${b.ordered ? `${i + 1}.` : '-'} ${item}`).join('\n'))
        break
      }
      case 'quote': {
        if (!text) break
        const lines = text.split('\n').map((l) => `> ${l.trim()}`)
        if (b.cite.trim()) lines.push(`> — ${b.cite.trim()}`)
        out.push(lines.join('\n'))
        break
      }
      default: out.push(`[[khối ${b.id}: ${opaqueLabel(b)}]]`)
    }
  }
  return out.join('\n\n')
}

/**
 * Ngược lại của blocksToQuickText. `opaque` = các khối dạng thẻ đã biết (theo id) — dòng [[khối id: …]] trả lại đúng đối tượng đó
 * (giữ nguyên tham chiếu để chọn ảnh ở bảng chọn vẫn sửa đúng khối). `previous` chỉ để GIỮ id cũ theo vị trí khi gõ liên tục
 * (id ổn định ⇒ Vue không dựng lại khung xem trước).
 */
export function quickTextToBlocks(source: string, opaque: Map<string, EditBlock>, previous: EditBlock[] = []): EditBlock[] {
  const out: EditBlock[] = []
  let list = null as EditBlock | null // gán trong hàm lồng nhau ⇒ ép kiểu để TypeScript không thu hẹp thành `null`
  let quote = null as string[] | null
  const used = new Set<string>()

  const push = (type: BlockType, fill: (b: EditBlock) => void) => {
    const reuse = previous[out.length]
    const b = emptyBlock(type)
    if (reuse && reuse.type === type && !isOpaque(reuse) && !used.has(reuse.id)) b.id = reuse.id
    used.add(b.id)
    fill(b)
    out.push(b)
  }
  const flush = () => {
    list = null
    if (quote) {
      const lines = quote
      quote = null
      let cite = ''
      const last = lines[lines.length - 1]
      if (lines.length > 1 && last !== undefined && last.startsWith('— ')) cite = lines.pop()!.slice(2).trim()
      const text = lines.join('\n').trim()
      if (text) push('quote', (b) => { b.text = text; b.cite = cite })
    }
  }
  /** Gỡ escape + tách dấu xuống dòng mềm ở cuối: trả về chữ và cờ "đoạn còn tiếp ở dòng sau". */
  const unescapeLine = (line: string): { text: string; more: boolean } => {
    const run = /\\*$/.exec(line)![0].length
    const body = line.slice(0, line.length - run)
    const text = body + '\\'.repeat(Math.floor(run / 2))
    return { text: text.replace(/^\\(?=#{1,3} |[-*] |\d+[.)] |> ?|\[\[khối |\\)/, ''), more: run % 2 === 1 }
  }

  let para = null as string | null // đoạn đang nối bằng dấu `\`
  const endPara = () => {
    if (para !== null) {
      const text = para.trim()
      if (text) push('paragraph', (b) => { b.text = text })
      para = null
    }
  }

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (para !== null) { // dòng tiếp theo của đoạn đang nối
      const { text, more } = unescapeLine(line)
      para += `\n${text}`
      if (!more) endPara()
      continue
    }
    if (!line) { flush(); continue }

    const token = TOKEN_LINE.exec(line)
    const heading = /^(#{1,3}) (.+)$/.exec(line)
    const bullet = /^[-*] (.+)$/.exec(line)
    const numbered = /^\d+[.)] (.+)$/.exec(line)
    const quoted = /^>\s?(.*)$/.exec(line)

    if (token && opaque.has(token[1]!)) {
      flush()
      const b = opaque.get(token[1]!)!
      if (!used.has(b.id)) { used.add(b.id); out.push(b) }
    } else if (heading) {
      flush()
      push('heading', (b) => { b.level = heading[1] === '###' ? 3 : 2; b.text = heading[2]!.trim() })
    } else if (bullet || numbered) {
      const ordered = !!numbered
      if (!list || list.ordered !== ordered) {
        flush()
        push('list', (b) => { b.ordered = ordered })
        list = out[out.length - 1]!
      }
      list.items += `${list.items ? '\n' : ''}${(bullet ?? numbered)![1]!.trim()}`
    } else if (quoted) {
      if (list) flush()
      ;(quote ??= []).push(quoted[1]!.trim())
    } else {
      flush()
      const { text, more } = unescapeLine(line)
      para = text
      if (!more) endPara()
    }
  }
  endPara()
  flush()
  return out
}
