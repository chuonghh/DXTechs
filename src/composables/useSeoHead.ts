import type { ContentBlock } from '../api'
import { spansText } from '../api'

export interface SeoHeadInput {
  title: string
  description: string
  path?: string
  image?: string | null
  type?: 'website' | 'article'
  keywords?: string[]
  publishedAt?: string
  updatedAt?: string
  noindex?: boolean
  schemas?: Record<string, unknown>[]
}

const SITE_NAME = 'DXTechs'
const SITE_ORIGIN = 'https://dxtechs.com'
const DEFAULT_IMAGE = `${SITE_ORIGIN}/dxtechs-logo.png`
const DEFAULT_DESCRIPTION =
  'DXTechs cung cấp giải pháp phần mềm may đo, tư vấn triển khai ERP, MES, MRP, tự động hóa AI, hạ tầng Cloud và kiến thức công nghệ cho doanh nghiệp.'

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v))
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

function setJsonLdSchemas(schemas: Record<string, unknown>[]) {
  document.head.querySelectorAll('script[data-dx-seo="1"]').forEach((el) => el.remove())
  for (const schema of schemas) {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-dx-seo', '1')
    script.textContent = JSON.stringify(schema)
    document.head.appendChild(script)
  }
}

export function buildBaseOrganizationSchema(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_ORIGIN,
    logo: DEFAULT_IMAGE,
    email: 'info@dxtech.com',
    telephone: '+84971798186',
  }
}

export function buildArticleSchemas(options: {
  title: string
  description: string
  url: string
  image: string
  label?: string
  keyPoints?: string[]
  publishedAt?: string
  updatedAt?: string
  blocks?: ContentBlock[]
}): Record<string, unknown>[] {
  const schemas: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: options.title,
      description: options.description,
      image: [options.image],
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': options.url,
      },
      author: {
        '@type': 'Organization',
        name: SITE_NAME,
        url: SITE_ORIGIN,
      },
      publisher: {
        '@type': 'Organization',
        name: SITE_NAME,
        logo: {
          '@type': 'ImageObject',
          url: DEFAULT_IMAGE,
        },
      },
      ...(options.label ? { articleSection: options.label } : {}),
      ...(options.keyPoints?.length ? { keywords: options.keyPoints.join(', ') } : {}),
      ...(options.publishedAt ? { datePublished: options.publishedAt } : {}),
      ...(options.updatedAt ? { dateModified: options.updatedAt } : {}),
      inLanguage: 'vi-VN',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Tin Tức', item: `${SITE_ORIGIN}/tin-tuc` },
        { '@type': 'ListItem', position: 3, name: options.title, item: options.url },
      ],
    },
  ]

  const faqBlocks = (options.blocks ?? []).filter((b): b is Extract<ContentBlock, { type: 'faq' }> => b.type === 'faq')
  if (faqBlocks.length) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqBlocks
        .map((faq) => ({
          '@type': 'Question',
          name: faq.question.trim(),
          acceptedAnswer: {
            '@type': 'Answer',
            text: spansText(faq.answer).trim(),
          },
        }))
        .filter((item) => item.name && item.acceptedAnswer.text),
    })
  }

  return schemas
}

export function applySeoHead(input: SeoHeadInput) {
  if (typeof document === 'undefined') return
  const cleanPath = input.path ? (input.path.startsWith('/') ? input.path : `/${input.path}`) : window.location.pathname
  const fullUrl = `${SITE_ORIGIN}${cleanPath}`
  const title = input.title.includes(SITE_NAME) ? input.title : `${input.title} | ${SITE_NAME}`
  const description = input.description.trim() || DEFAULT_DESCRIPTION
  const image = input.image?.startsWith('http')
    ? input.image
    : input.image
      ? `${SITE_ORIGIN}${input.image.startsWith('/') ? '' : '/'}${input.image}`
      : DEFAULT_IMAGE

  document.title = title
  upsertCanonical(fullUrl)
  upsertMeta('meta[name="description"]', { name: 'description' }, description)
  upsertMeta(
    'meta[name="robots"]',
    { name: 'robots' },
    input.noindex
      ? 'noindex, nofollow'
      : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
  )
  if (input.keywords?.length) {
    upsertMeta('meta[name="keywords"]', { name: 'keywords' }, input.keywords.join(', '))
  }

  upsertMeta('meta[property="og:type"]', { property: 'og:type' }, input.type ?? 'website')
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name' }, SITE_NAME)
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale' }, 'vi_VN')
  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title)
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description)
  upsertMeta('meta[property="og:url"]', { property: 'og:url' }, fullUrl)
  upsertMeta('meta[property="og:image"]', { property: 'og:image' }, image)

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card' }, 'summary_large_image')
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title)
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description)
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, image)

  if (input.publishedAt) {
    upsertMeta('meta[property="article:published_time"]', { property: 'article:published_time' }, input.publishedAt)
  }
  if (input.updatedAt) {
    upsertMeta('meta[property="article:modified_time"]', { property: 'article:modified_time' }, input.updatedAt)
  }

  setJsonLdSchemas(input.schemas?.length ? input.schemas : [buildBaseOrganizationSchema()])
}
