import type { ContentBlock, EditorialStandardsInput, PostInput } from '../api'
import { spansText } from '../api'
import { emptyBlock, quickTextToBlocks, suggestSlug, toContentBlocks, type EditBlock } from './blocks'
import { countWords } from './meta'

export const DEFAULT_EDITORIAL_STANDARDS: EditorialStandardsInput = {
  titleMinWords: 6,
  titleMaxWords: 18,
  titleMaxChars: 75,
  seoTitleMinWords: 5,
  seoTitleMaxWords: 15,
  seoTitleMinChars: 30,
  seoTitleMaxChars: 65,
  seoDescMinWords: 16,
  seoDescMaxWords: 38,
  seoDescMinChars: 100,
  seoDescMaxChars: 155,
  excerptMinWords: 15,
  excerptMaxWords: 45,
  bodyMinWords: 600,
  bodyMaxWords: 1600,
  maxParagraphWords: 110,
  minH2Count: 3,
  requireQuestionH2: true,
  minFaqCount: 2,
  minKeyPoints: 3,
  requireCallout: true,
  requireInternalLinkOrCta: true,
  requireCoverImage: false,
  forbiddenWords: [],
  brandGuidelines: null,
  dailyEnabled: false,
  dailyHourVn: 7,
  dailyQuota: 1,
  autoSuggestTopicWhenQueueEmpty: true,
  defaultPostType: 'news',
  defaultTopicId: null,
  aiModel: 'gemini-2.5-flash',
}

export interface SeoAiCheck {
  id: string
  label: string
  passed: boolean
  detail: string
  weight: number
}

export interface SeoAiWordMetrics {
  titleWords: number
  seoTitleWords: number
  seoDescWords: number
  excerptWords: number
  bodyWords: number
  maxParagraphWords: number
}

export interface SeoAiReport {
  score: number
  level: 'good' | 'fair' | 'low'
  checks: SeoAiCheck[]
  metrics: SeoAiWordMetrics
}

export interface ParsedBatchArticle {
  id: string
  slug: string
  input: PostInput
  keyword: string
  report: SeoAiReport
  warnings: string[]
}

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

export function analyzeSeoAi(
  data: {
    title: string
    slug: string
    excerpt: string
    seoTitle?: string | null
    seoDescription?: string | null
    keyPoints: string[]
    blocks: ContentBlock[]
    keyword?: string
    hasCover?: boolean
  },
  standards?: Partial<EditorialStandardsInput> | null,
): SeoAiReport {
  const std: EditorialStandardsInput = { ...DEFAULT_EDITORIAL_STANDARDS, ...(standards ?? {}) }
  const cleanTitle = data.title.trim()
  const cleanExcerpt = data.excerpt.trim()
  const effectiveTitle = (data.seoTitle?.trim() || cleanTitle).trim()
  const effectiveDesc = (data.seoDescription?.trim() || cleanExcerpt).trim()
  const h2s = data.blocks.filter((b): b is Extract<ContentBlock, { type: 'heading' }> => b.type === 'heading' && b.level === 2)
  const faqs = data.blocks.filter((b) => b.type === 'faq')
  const callouts = data.blocks.filter((b) => b.type === 'callout')
  const paragraphs = data.blocks.filter((b): b is Extract<ContentBlock, { type: 'paragraph' }> => b.type === 'paragraph')
  const hasCtaOrInternalLink = data.blocks.some(
    (b) =>
      b.type === 'cta' ||
      (b.type === 'paragraph' && b.spans.some((s) => !!s.href && s.href.startsWith('/'))) ||
      (b.type === 'callout' && b.spans.some((s) => !!s.href && s.href.startsWith('/'))) ||
      (b.type === 'list' && b.items.some((it) => it.some((s) => !!s.href && s.href.startsWith('/')))),
  )

  const bodyText = data.blocks
    .map((b) => {
      if (b.type === 'heading') return b.text
      if (b.type === 'paragraph' || b.type === 'callout' || b.type === 'quote') return spansText(b.spans)
      if (b.type === 'list') return b.items.map(spansText).join(' ')
      if (b.type === 'faq') return `${b.question} ${spansText(b.answer)}`
      if (b.type === 'cta') return b.label
      return ''
    })
    .join(' ')

  const titleWords = countWords(cleanTitle)
  const seoTitleWords = countWords(effectiveTitle)
  const seoDescWords = countWords(effectiveDesc)
  const excerptWords = countWords(cleanExcerpt)
  const bodyWords = countWords(bodyText)
  const maxParagraphWords = paragraphs.reduce((m, p) => Math.max(m, countWords(spansText(p.spans))), 0)

  const kw = normalizeForMatch(data.keyword || '')
  const hasQuestionH2 = h2s.some((h) => /\?|là gì|như thế nào|vì sao|tại sao|khi nào|bao nhiêu|ở đâu|cách|làm sao/i.test(h.text))
  const kwInTitleAndBody =
    !kw || (normalizeForMatch(`${cleanTitle} ${effectiveTitle}`).includes(kw) && normalizeForMatch(`${effectiveDesc} ${bodyText}`).includes(kw))

  const checks: SeoAiCheck[] = [
    {
      id: 'title-words',
      label: `Tiêu đề chính (${std.titleMinWords}–${std.titleMaxWords} chữ · ≤${std.titleMaxChars} ký tự)`,
      passed: titleWords >= std.titleMinWords && titleWords <= std.titleMaxWords && cleanTitle.length > 0 && cleanTitle.length <= std.titleMaxChars,
      detail: `${titleWords} chữ · ${cleanTitle.length} ký tự`,
      weight: 14,
    },
    {
      id: 'seo-title',
      label: `Tiêu đề SEO (${std.seoTitleMinWords}–${std.seoTitleMaxWords} chữ · ${std.seoTitleMinChars}–${std.seoTitleMaxChars} ký tự)`,
      passed:
        seoTitleWords >= std.seoTitleMinWords &&
        seoTitleWords <= std.seoTitleMaxWords &&
        effectiveTitle.length >= std.seoTitleMinChars &&
        effectiveTitle.length <= std.seoTitleMaxChars,
      detail: `${seoTitleWords} chữ · ${effectiveTitle.length} ký tự`,
      weight: 12,
    },
    {
      id: 'seo-desc',
      label: `Mô tả SEO (${std.seoDescMinWords}–${std.seoDescMaxWords} chữ · ${std.seoDescMinChars}–${std.seoDescMaxChars} ký tự)`,
      passed:
        seoDescWords >= std.seoDescMinWords &&
        seoDescWords <= std.seoDescMaxWords &&
        effectiveDesc.length >= std.seoDescMinChars &&
        effectiveDesc.length <= std.seoDescMaxChars,
      detail: `${seoDescWords} chữ · ${effectiveDesc.length} ký tự`,
      weight: 12,
    },
    {
      id: 'excerpt-words',
      label: `Tóm tắt mở đầu (${std.excerptMinWords}–${std.excerptMaxWords} chữ)`,
      passed:
        std.excerptMinWords === 0
          ? excerptWords <= std.excerptMaxWords
          : excerptWords >= std.excerptMinWords && excerptWords <= std.excerptMaxWords,
      detail: `${excerptWords} chữ`,
      weight: 10,
    },
    {
      id: 'body-words',
      label: `Số chữ nội dung bài viết (${std.bodyMinWords}–${std.bodyMaxWords} chữ)`,
      passed: bodyWords >= std.bodyMinWords && bodyWords <= std.bodyMaxWords,
      detail: `${bodyWords} chữ`,
      weight: 20,
    },
    {
      id: 'para-words',
      label: `Đoạn văn dễ đọc (≤ ${std.maxParagraphWords} chữ/đoạn)`,
      passed: paragraphs.length > 0 && maxParagraphWords <= std.maxParagraphWords,
      detail: paragraphs.length ? `max ${maxParagraphWords} chữ` : '0 đoạn',
      weight: 6,
    },
    {
      id: 'keyword',
      label: kw ? `Từ khóa "${data.keyword?.trim()}" ở tiêu đề & thân bài` : 'Slug & tiêu đề rõ chủ đề',
      passed: kw ? kwInTitleAndBody : !!data.slug && titleWords >= std.titleMinWords,
      detail: kw ? (kwInTitleAndBody ? 'Đã phủ từ khóa' : 'Cần xuất hiện ở tiêu đề & nội dung') : 'Chưa nhập từ khóa',
      weight: 8,
    },
    {
      id: 'keypoints',
      label: `Có ≥ ${std.minKeyPoints} Ý chính${std.requireCallout ? ' & Callout nổi bật' : ''}`,
      passed: data.keyPoints.length >= std.minKeyPoints && (!std.requireCallout || callouts.length >= 1),
      detail: `${data.keyPoints.length} ý · ${callouts.length} callout`,
      weight: 6,
    },
    {
      id: 'h2-structure',
      label: `Có ≥ ${std.minH2Count} mục H2${std.requireQuestionH2 ? ' (có H2 câu hỏi)' : ''}`,
      passed: h2s.length >= std.minH2Count && (!std.requireQuestionH2 || hasQuestionH2),
      detail: `${h2s.length} H2${hasQuestionH2 ? ' · có câu hỏi' : ''}`,
      weight: 6,
    },
    {
      id: 'faq-schema',
      label: `Có ≥ ${std.minFaqCount} khối Hỏi – Đáp (FAQ Schema)`,
      passed: faqs.length >= std.minFaqCount,
      detail: `${faqs.length} FAQ`,
      weight: 6,
    },
  ]

  if (std.requireInternalLinkOrCta) {
    checks.push({
      id: 'internal-cta',
      label: 'Có liên kết nội bộ / Nút CTA chuyển đổi',
      passed: hasCtaOrInternalLink,
      detail: hasCtaOrInternalLink ? 'Đã gắn' : 'Chưa có',
      weight: 5,
    })
  }

  if (std.requireCoverImage) {
    checks.push({
      id: 'cover',
      label: 'Bắt buộc có ảnh bìa',
      passed: !!data.hasCover,
      detail: data.hasCover ? 'Đã chọn' : 'Thiếu ảnh bìa',
      weight: 5,
    })
  }

  if (std.forbiddenWords.length > 0) {
    const combined = `${cleanTitle} ${cleanExcerpt} ${effectiveTitle} ${effectiveDesc} ${data.keyPoints.join(' ')} ${bodyText}`.toLowerCase()
    const hit = std.forbiddenWords.filter((w) => w.trim() && combined.includes(w.trim().toLowerCase()))
    checks.push({
      id: 'forbidden',
      label: 'Không chứa từ ngữ cấm',
      passed: hit.length === 0,
      detail: hit.length === 0 ? 'Hợp lệ' : `Chứa: ${hit.join(', ')}`,
      weight: 10,
    })
  }

  const totalWeight = checks.reduce((s, c) => s + c.weight, 0)
  const earned = checks.reduce((s, c) => s + (c.passed ? c.weight : 0), 0)
  const score = totalWeight > 0 ? Math.round((earned * 100) / totalWeight) : 100
  const level = score >= 80 ? 'good' : score >= 55 ? 'fair' : 'low'
  return {
    score,
    level,
    checks,
    metrics: { titleWords, seoTitleWords, seoDescWords, excerptWords, bodyWords, maxParagraphWords },
  }
}

/** Tạo bộ khối chuẩn SEO Google + AI Search (GEO) để biên tập viên điền nhanh trong PostEditor. */
export function buildSeoAiStarterBlocks(topicTitle: string, keyword: string): EditBlock[] {
  const kw = keyword.trim() || topicTitle.trim() || 'giải pháp chuyển đổi số'

  const tldr = emptyBlock('callout')
  tldr.tone = 'info'
  tldr.text = `**Tóm tắt nhanh:** ${kw} giúp doanh nghiệp chuẩn hóa quy trình vận hành, giảm thao tác thủ công và đồng bộ dữ liệu theo thời gian thực để ra quyết định chính xác hơn.`

  const h1 = emptyBlock('heading')
  h1.level = 2
  h1.text = `${kw} là gì và vì sao doanh nghiệp cần triển khai?`

  const p1 = emptyBlock('paragraph')
  p1.text = `${kw} là phương pháp ứng dụng công nghệ nhằm giải quyết bài toán rời rạc dữ liệu, chậm trễ trong phê duyệt và thiếu minh bạch chi phí ở doanh nghiệp vừa và lớn.`

  const h2 = emptyBlock('heading')
  h2.level = 2
  h2.text = `Lợi ích cốt lõi và quy trình triển khai ${kw}`

  const list = emptyBlock('list')
  list.ordered = true
  list.items = [
    'Khảo sát quy trình thực tế và xác định điểm nghẽn dữ liệu cần ưu tiên.',
    'Chuẩn hóa luồng nghiệp vụ, phân quyền người dùng và tích hợp hệ thống sẵn có.',
    'Vận hành thử nghiệm, đào tạo đội ngũ và theo dõi KPI hiệu quả sau bàn giao.',
  ].join('\n')

  const h3 = emptyBlock('heading')
  h3.level = 2
  h3.text = `Câu hỏi thường gặp về ${kw}`

  const faq1 = emptyBlock('faq')
  faq1.question = `Doanh nghiệp quy mô vừa có thể bắt đầu ${kw} từ đâu?`
  faq1.text = `Doanh nghiệp nên bắt đầu từ phân hệ phát sinh nhiều thao tác lặp lại nhất, sau đó mở rộng dần theo lộ trình 2–4 tuần để đội ngũ dễ thích nghi.`

  const faq2 = emptyBlock('faq')
  faq2.question = `Thời gian triển khai và chi phí ${kw} tại DXTechs như thế nào?`
  faq2.text = `DXTechs khảo sát hiện trạng miễn phí, đề xuất kiến trúc may đo theo đúng ngân sách và chuyển giao trọn gói cùng tài liệu hướng dẫn 1-1.`

  const cta = emptyBlock('cta')
  cta.label = `Nhận tư vấn lộ trình ${kw}`
  cta.href = '/lien-he'

  return [tldr, h1, p1, h2, list, h3, faq1, faq2, cta]
}

/** Sinh Prompt tối ưu SEO + AI Search (GEO) để dán vào ChatGPT / Claude / Gemini viết hàng loạt. */
export function buildBatchAiPrompt(keywordsRaw: string): string {
  const keywords = keywordsRaw
    .split(/[\n,;]+/)
    .map((k) => k.trim())
    .filter(Boolean)
  const listText = keywords.length
    ? keywords.map((k, i) => `${i + 1}. ${k}`).join('\n')
    : '1. Hệ thống ERP cho doanh nghiệp sản xuất\n2. Hệ thống MES quản lý xưởng\n3. Tự động hóa chăm sóc khách hàng Fanpage bằng AI'

  return `Bạn là chuyên gia SEO & AI Search (GEO - Generative Engine Optimization) cho thương hiệu công nghệ DXTechs (website: https://dxtechs.com — chuyên phần mềm may đo, ERP, MES, MRP, Cloud, bảo mật dữ liệu và AI tự động hóa doanh nghiệp tại Việt Nam).

Hãy viết trọn vẹn ${keywords.length || 3} bài chia sẻ kiến thức chuyên sâu theo danh sách từ khóa sau:
${listText}

YÊU CẦU ĐỊNH DẠNG ĐẦU RA (bắt buộc đúng cấu trúc để hệ thống import hàng loạt):
- Ngăn cách giữa các bài bằng đúng một dòng: ===
- Mỗi bài gồm phần metadata ở đầu, ngăn với thân bài bằng một dòng: ---
- Các trường metadata:
  title: <Tiêu đề bài viết tự nhiên, chứa từ khóa chính, 45–62 ký tự>
  slug: <url-khong-dau-gach-ngang>
  label: <NHÃN NGẮN: GIẢI PHÁP | HƯỚNG DẪN | XU HƯỚNG | BẢO MẬT | AI & TỰ ĐỘNG HÓA>
  keyword: <Từ khóa mục tiêu chính>
  excerpt: <Đoạn trả lời trực tiếp vấn đề trong 115–155 ký tự, để Google & AI trích dẫn ngay>
  seoTitle: <Tiêu đề SEO 45–60 ký tự có từ khóa>
  seoDescription: <Mô tả SEO 120–155 ký tự có từ khóa và lời kêu gọi đọc>
  keyPoints: <Ý chính 1> | <Ý chính 2> | <Ý chính 3> | <Ý chính 4>
- Thân bài tuân thủ chuẩn SEO AI:
  1. Mở đầu bằng một hộp tóm tắt: [!TIP] <Tóm tắt câu trả lời cốt lõi trong 2-3 câu ngắn gọn, có số liệu/giá trị cụ thể>
  2. Ít nhất 3 tiêu đề ## dạng câu hỏi người dùng hay tra trên Google/AI (VD: "## <Từ khóa> là gì?", "## Quy trình triển khai <từ khóa> hiệu quả?")
  3. Dùng đoạn văn ngắn (2–3 câu), danh sách gạch đầu dòng (-) hoặc đánh số (1.) rõ ràng để AI dễ trích xuất.
  4. Nhắc tự nhiên tới giải pháp thực tế của **DXTechs** ở góc độ chuyên gia chia sẻ kinh nghiệm (không quảng cáo thô).
  5. Cuối bài có ít nhất 2 cặp hỏi–đáp đúng cú pháp:
     Q: <Câu hỏi thực tế của khách hàng?>
     A: <Câu trả lời trực diện 2-3 câu>
  6. Kết bài bằng nút điều hướng nội bộ: [CTA: Tư vấn giải pháp tại DXTechs](/lien-he)`
}

/** Bộ 3 bài mẫu chuẩn SEO AI để người dùng thử nạp và đăng hàng loạt ngay. */
export const SAMPLE_BATCH_MARKDOWN = `title: Hệ thống ERP là gì? Lộ trình triển khai ERP cho doanh nghiệp sản xuất SME
slug: he-thong-erp-cho-doanh-nghiep-san-xuat-sme
label: GIẢI PHÁP
keyword: hệ thống ERP cho doanh nghiệp sản xuất
excerpt: Tìm hiểu hệ thống ERP là gì, lợi ích quản trị tập trung tài chính – kho – sản xuất và lộ trình triển khai ERP chuẩn cho doanh nghiệp SME.
seoTitle: Hệ thống ERP cho doanh nghiệp sản xuất SME | DXTechs
seoDescription: Giải thích hệ thống ERP là gì, bảng tiêu chí chọn ERP phù hợp và lộ trình triển khai từng giai đoạn giúp doanh nghiệp SME tối ưu vận hành.
keyPoints: Hợp nhất dữ liệu bán hàng, kho vận, mua hàng và kế toán | Giảm 40% thời gian tổng hợp báo cáo thủ công | Triển khai theo từng phân hệ giúp tối ưu chi phí | Kết nối linh hoạt với MES và CRM
---
[!TIP] Hệ thống ERP (Enterprise Resource Planning) là phần mềm hoạch định nguồn lực doanh nghiệp giúp kết nối toàn bộ dữ liệu từ bán hàng, mua hàng, tồn kho, sản xuất đến tài chính kế toán trên một nền tảng duy nhất.

## Hệ thống ERP cho doanh nghiệp sản xuất giải quyết vấn đề gì?

Nhiều doanh nghiệp sản xuất vẫn vận hành bằng file Excel rời rạc giữa các phòng ban, dẫn đến sai lệch tồn kho, chậm tiến độ giao hàng và không tính được giá thành sản xuất theo thời gian thực.

- Đồng bộ đơn hàng từ kinh doanh thẳng xuống kế hoạch vật tư và sản xuất.
- Kiểm soát tồn kho nguyên vật liệu tối thiểu, hạn chế đứt gãy chuỗi cung ứng.
- Theo dõi dòng tiền, công nợ và biên lợi nhuận theo từng đơn hàng.

## Lộ trình triển khai ERP ít rủi ro cho doanh nghiệp SME

1. Chuẩn hóa quy trình cốt lõi và làm sạch dữ liệu danh mục sản phẩm, định mức BOM.
2. Triển khai trước các phân hệ ưu tiên như Kho – Mua hàng – Bán hàng trong 4–6 tuần.
3. Mở rộng kết nối kế toán quản trị, báo cáo điều hành và đào tạo người dùng cuối cùng **DXTechs**.

Q: Doanh nghiệp quy mô vừa có nhất thiết phải làm toàn bộ hệ thống ERP một lần không?
A: Không. Doanh nghiệp nên triển khai theo từng giai đoạn từ bài toán cấp bách nhất như kho vận và đơn hàng để đội ngũ làm quen nhanh và kiểm soát tốt ngân sách.

Q: Hệ thống ERP có kết nối được với phần mềm điều hành xưởng MES không?
A: Có. Khi thiết kế kiến trúc mở tại DXTechs, ERP sẽ đồng bộ lệnh sản xuất xuống MES và nhận lại sản lượng, tỷ lệ lỗi theo thời gian thực.

[CTA: Tư vấn triển khai hệ thống ERP](/giai-phap/tu-van-trien-khai/he-thong-erp)
===
title: Hệ thống MES là gì? Cách kiểm soát tiến độ và chất lượng tại xưởng sản xuất
slug: he-thong-mes-quan-ly-san-xuat-thoi-gian-thuc
label: GIẢI PHÁP
keyword: hệ thống MES
excerpt: Hệ thống MES giúp nhà máy giám sát lệnh sản xuất, năng suất máy móc OEE và truy xuất nguồn gốc lỗi sản phẩm theo thời gian thực tại xưởng.
seoTitle: Hệ thống MES là gì? Giải pháp điều hành sản xuất | DXTechs
seoDescription: Khám phá hệ thống MES điều hành xưởng sản xuất: theo dõi tiến độ từng công đoạn, kiểm soát chất lượng QC và đo hiệu suất thiết bị OEE tức thì.
keyPoints: Theo dõi tiến độ từng lệnh sản xuất tại chuyền theo thời gian thực | Truy xuất nguồn gốc lô hàng và nguyên nhân lỗi QC | Đo lường hiệu suất thiết bị OEE giảm thời gian dừng máy | Kết nối trực tiếp với hệ thống ERP và MRP
---
[!TIP] Hệ thống MES (Manufacturing Execution System) là lớp phần mềm cầu nối giữa hệ thống quản trị ERP và dây chuyền máy móc, giúp ban điều hành nắm bắt chính xác điều gì đang diễn ra tại xưởng từng phút.

## Tại sao doanh nghiệp có ERP vẫn cần hệ thống MES?

ERP mạnh về kế hoạch tổng thể và tài chính, nhưng thường thiếu dữ liệu chi tiết theo từng công đoạn sản xuất, ca làm việc và trạng thái vận hành của máy móc tại phân xưởng.

- Cập nhật sản lượng hoàn thành, phế phẩm và nguyên nhân dừng máy theo ca.
- Quản lý kiểm tra chất lượng đầu vào, trên chuyền (IPQC) và thành phẩm.
- Số hóa phiếu công đoạn thay thế ghi chép giấy tại xưởng.

## Quy trình triển khai MES từng bước hiệu quả

1. Khảo sát luồng công đoạn, điểm ghi nhận dữ liệu và thiết bị tại phân xưởng.
2. Triển khai thí điểm trên một dây chuyền trọng điểm để đo độ ổn định và thói quen thao tác công nhân.
3. Kết nối tự động với ERP/MRP để đồng bộ lệnh sản xuất và tồn kho thành phẩm.

Q: Hệ thống MES có yêu cầu toàn bộ máy móc phải đời mới kết nối IoT không?
A: Không bắt buộc. Nhà máy có thể bắt đầu bằng máy tính bảng/màn hình cảm ứng tại trạm công đoạn, sau đó tích hợp dần cảm biến IoT hoặc PLC cho các máy chủ lực.

Q: Triển khai MES mang lại lợi ích rõ nhất sau bao lâu?
A: Thông thường sau 4–8 tuần vận hành ổn định, nhà máy giảm đáng kể thời gian tổng hợp báo cáo ca và phát hiện sớm công đoạn gây thắt cổ chai.

[CTA: Khám phá giải pháp Hệ thống MES](/giai-phap/tu-van-trien-khai/he-thong-mes)
===
title: Ứng dụng AI tự động hóa chăm sóc khách hàng Fanpage tăng tỷ lệ chốt đơn
slug: ung-dung-ai-tu-dong-hoa-cham-soc-khach-hang-fanpage
label: XU HƯỚNG
keyword: AI tự động hóa Fanpage
excerpt: Cách doanh nghiệp dùng AI trả lời tin nhắn, bình luận Fanpage 24/7 đúng ngữ cảnh sản phẩm, phân loại khách hàng tiềm năng và đồng bộ về CRM.
seoTitle: Ứng dụng AI tự động hóa chăm sóc khách hàng Fanpage | DXTechs
seoDescription: Hướng dẫn triển khai AI tự động hóa Fanpage bán hàng 24/7: hiểu ngữ cảnh câu hỏi, gợi ý sản phẩm chính xác và chuyển thông tin về đội ngũ chốt đơn.
keyPoints: Phản hồi bình luận và tin nhắn khách hàng dưới 5 giây 24/7 | Hiểu đúng thông số sản phẩm, bảng giá và chính sách từ tài liệu nội bộ | Tự động gắn nhãn nhu cầu và chuyển nhân viên khi khách cần báo giá riêng | Giảm 80% thời gian trực page lặp đi lặp lại
---
[!TIP] AI tự động hóa Fanpage thế hệ mới sử dụng mô hình ngôn ngữ kết hợp tri thức sản phẩm nội bộ để tư vấn tự nhiên như nhân viên thực thụ, giữ chân khách hàng ngay cả ngoài giờ hành chính.

## AI tự động hóa Fanpage khác gì chatbot kịch bản cũ?

Chatbot từ khóa cũ thường trả lời cứng nhắc khi khách hàng hỏi sai cú pháp. Ngược lại, trợ lý AI có khả năng hiểu ý định thật, đọc bảng giá và gợi ý đúng gói dịch vụ phù hợp.

- Tự động ẩn bình luận chứa số điện thoại để bảo vệ dữ liệu khách hàng.
- Tóm tắt nhu cầu khách hàng và đẩy thông báo về nhân sự phụ trách khi cần tư vấn sâu.
- Hoạt động xuyên suốt ngày đêm, lễ Tết mà không bỏ lỡ khách hỏi muộn.

## Lưu ý để triển khai AI cho Fanpage an toàn và hiệu quả

1. Chuẩn hóa bộ câu hỏi thường gặp, bảng giá và quy tắc tư vấn làm dữ liệu gốc cho AI.
2. Thiết lập ranh giới rõ ràng những tình huống AI phải chuyển cho nhân viên thật tiếp nhận.
3. Theo dõi hội thoại tuần đầu để tinh chỉnh giọng văn đúng phong cách thương hiệu.

Q: AI trả lời khách hàng có bị sai lệch giá hoặc cam kết quá mức không?
A: Không nếu được cấu hình theo tri thức kiểm soát chặt: AI chỉ trả lời dựa trên tài liệu đã duyệt và tự động chuyển người thật với các yêu cầu ngoài phạm vi.

Q: Doanh nghiệp nhỏ có thể dùng gói dịch vụ AI cho Fanpage như thế nào?
A: DXTechs cung cấp các gói AI cơ bản cho Fanpage triển khai nhanh với chi phí linh hoạt theo tháng, hỗ trợ kết nối và đào tạo sử dụng trọn gói.

[CTA: Xem gói dịch vụ AI cho Fanpage](/giai-phap/dao-tao/ai-co-ban)`

function parseMarkdownBodyToBlocks(body: string): ContentBlock[] {
  const lines = body.replace(/\r\n?/g, '\n').split('\n')
  const quickLines: string[] = []
  const extras = new Map<string, EditBlock>()
  let idx = 0

  const addOpaque = (block: EditBlock) => {
    extras.set(block.id, block)
    quickLines.push(`[[khối ${block.id}: auto-${++idx}]]`)
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim()

    // [!TIP] ... or [!NOTE] ... or [!WARNING] ...
    const tipMatch = /^\[!(TIP|NOTE|INFO|WARNING|WARN)\]\s*(.+)$/i.exec(line)
    if (tipMatch) {
      const b = emptyBlock('callout')
      b.tone = /WARN/i.test(tipMatch[1]!) ? 'warn' : 'info'
      b.text = tipMatch[2]!.trim()
      addOpaque(b)
      continue
    }

    // Q: ... paired with A: ... on next line(s)
    const qMatch = /^(?:Q|Hỏi):\s*(.+)$/i.exec(line)
    if (qMatch) {
      let answer = ''
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1]!.trim()
        const aMatch = /^(?:A|Đáp|Trả lời):\s*(.+)$/i.exec(nextLine)
        if (aMatch) {
          answer = aMatch[1]!.trim()
          i++
        }
      }
      if (answer) {
        const b = emptyBlock('faq')
        b.question = qMatch[1]!.trim()
        b.text = answer
        addOpaque(b)
        continue
      }
    }

    // [CTA: label](/href)
    const ctaMatch = /^\[CTA:\s*([^\]]+)\]\(([^)]+)\)$/i.exec(line)
    if (ctaMatch) {
      const b = emptyBlock('cta')
      b.label = ctaMatch[1]!.trim()
      b.href = ctaMatch[2]!.trim()
      addOpaque(b)
      continue
    }

    quickLines.push(lines[i]!)
  }

  const editBlocks = quickTextToBlocks(quickLines.join('\n'), extras)
  return toContentBlocks(editBlocks)
}

function parseSingleMarkdownArticle(chunk: string, index: number): ParsedBatchArticle | null {
  const trimmed = chunk.trim()
  if (!trimmed) return null

  const dividerMatch = /^---\s*$/m.exec(trimmed)
  let metaRaw = ''
  let bodyRaw = trimmed
  if (dividerMatch && dividerMatch.index > 0) {
    metaRaw = trimmed.slice(0, dividerMatch.index).trim()
    bodyRaw = trimmed.slice(dividerMatch.index + dividerMatch[0].length).trim()
  }

  const meta: Record<string, string> = {}
  for (const line of metaRaw.split('\n')) {
    const m = /^([a-zA-Z]+)\s*:\s*(.+)$/.exec(line.trim())
    if (m) meta[m[1]!.toLowerCase()] = m[2]!.trim()
  }

  // Nếu thiếu header metadata, thử lấy dòng # đầu tiên làm title
  if (!meta.title) {
    const h1 = /^#\s+(.+)$/m.exec(bodyRaw)
    if (h1) {
      meta.title = h1[1]!.trim()
      bodyRaw = bodyRaw.replace(h1[0], '').trim()
    }
  }

  const title = (meta.title || `Bài viết SEO AI #${index + 1}`).slice(0, 200)
  const slug = suggestSlug(meta.slug || title) || `bai-viet-seo-ai-${Date.now()}-${index + 1}`
  const label = (meta.label || 'TIN TỨC').slice(0, 40)
  const keyword = meta.keyword || ''
  const keyPoints = (meta.keyPoints || meta.keypoints || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10)
  const blocks = parseMarkdownBodyToBlocks(bodyRaw)
  const firstParagraph = blocks.find((b): b is Extract<ContentBlock, { type: 'paragraph' }> => b.type === 'paragraph')
  const excerpt = (meta.excerpt || (firstParagraph ? spansText(firstParagraph.spans) : '')).slice(0, 500) || null
  const seoTitle = (meta.seoTitle || meta.seotitle || title).slice(0, 70) || null
  const seoDescription = (meta.seoDescription || meta.seodescription || excerpt || '').slice(0, 160) || null

  const input: PostInput = {
    title,
    excerpt,
    label,
    blocks,
    keyPoints,
    topicId: null,
    parentId: null,
    coverMediaId: null,
    coverImageAlt: null,
    seoTitle,
    seoDescription,
    sortOrder: 0,
    isFeatured: false,
  }

  const report = analyzeSeoAi({
    title,
    slug,
    excerpt: excerpt || '',
    seoTitle,
    seoDescription,
    keyPoints,
    blocks,
    keyword,
  })

  const warnings: string[] = []
  if (!meta.title) warnings.push('Không thấy dòng title:, tự lấy từ nội dung.')
  if (!blocks.length) warnings.push('Chưa nhận diện được khối nội dung nào.')

  return {
    id: `batch-${index}-${slug}`,
    slug,
    input,
    keyword,
    report,
    warnings,
  }
}

export function parseBatchArticles(rawText: string): ParsedBatchArticle[] {
  const trimmed = rawText.trim()
  if (!trimmed) return []

  // Thử parse JSON nếu bắt đầu bằng [ hoặc {
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed)
      const list = Array.isArray(parsed) ? parsed : [parsed]
      return list
        .map((item, i) => {
          if (!item || typeof item !== 'object') return null
          const obj = item as Record<string, unknown>
          const title = String(obj.title || `Bài viết #${i + 1}`).trim().slice(0, 200)
          const slug = suggestSlug(String(obj.slug || title)) || `bai-viet-${Date.now()}-${i + 1}`
          const label = obj.label ? String(obj.label).trim().slice(0, 40) : 'TIN TỨC'
          const keyword = obj.keyword ? String(obj.keyword).trim() : ''
          const keyPoints = Array.isArray(obj.keyPoints)
            ? obj.keyPoints.map((x) => String(x).trim()).filter(Boolean).slice(0, 10)
            : []
          const blocks = Array.isArray(obj.blocks)
            ? (obj.blocks as ContentBlock[])
            : typeof obj.body === 'string'
              ? parseMarkdownBodyToBlocks(obj.body)
              : []
          const excerpt = obj.excerpt ? String(obj.excerpt).trim().slice(0, 500) : null
          const seoTitle = obj.seoTitle ? String(obj.seoTitle).trim().slice(0, 70) : title.slice(0, 70)
          const seoDescription = obj.seoDescription
            ? String(obj.seoDescription).trim().slice(0, 160)
            : excerpt?.slice(0, 160) || null

          const input: PostInput = {
            title,
            excerpt,
            label,
            blocks,
            keyPoints,
            topicId: null,
            parentId: null,
            coverMediaId: null,
            coverImageAlt: null,
            seoTitle,
            seoDescription,
            sortOrder: 0,
            isFeatured: Boolean(obj.isFeatured),
          }

          return {
            id: `json-${i}-${slug}`,
            slug,
            input,
            keyword,
            report: analyzeSeoAi({
              title,
              slug,
              excerpt: excerpt || '',
              seoTitle,
              seoDescription,
              keyPoints,
              blocks,
              keyword,
            }),
            warnings: blocks.length ? [] : ['Chưa có blocks hoặc body Markdown.'],
          }
        })
        .filter((x): x is ParsedBatchArticle => x !== null)
    } catch {
      // fallback to Markdown batch parser if invalid JSON
    }
  }

  return trimmed
    .split(/^===\s*$/m)
    .map((chunk, i) => parseSingleMarkdownArticle(chunk, i))
    .filter((x): x is ParsedBatchArticle => x !== null)
}
