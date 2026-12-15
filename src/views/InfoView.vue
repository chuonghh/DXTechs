<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageIntro from '../components/PageIntro.vue'
import NewsEditorialFeed from '../components/NewsEditorialFeed.vue'
import LucianNotFoundTypo from '../components/LucianNotFoundTypo.vue'
import ContentBlocks from '../components/ContentBlocks.vue'
import CategoryCarousel, { type CategoryCarouselItem } from '../components/CategoryCarousel.vue'
import { articles, type KnowledgeArticle } from '../data/articles.ts'
import { categories } from '../data/products.ts'
import { useContentStore, type ArticleView } from '../stores/content'
import { useShopStore } from '../stores/shop'
import { applySeoHead, buildArticleSchemas } from '../composables/useSeoHead'

const infoCategoryCarouselItems = computed<CategoryCarouselItem[]>(() => {
  const images: Record<string, string> = {
    software: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
    cloud: 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=800&q=80',
    domain: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80',
    ssl: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=800&q=80',
    storage: '/images/tech/cloud-datacenter.webp',
    backup: 'https://images.unsplash.com/photo-1581291518857-4e27b48ff24e?auto=format&fit=crop&w=800&q=80',
  }
  return categories.map((cat) => ({
    id: cat.id,
    title: cat.name,
    eyebrow: 'DỊCH VỤ SỐ',
    description: cat.description,
    image: images[cat.id] || 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
    to: { name: 'services', query: { category: cat.id } },
    ctaText: 'Khám phá ngay',
  }))
})

const route = useRoute()
const router = useRouter()
const page = computed(() => String(route.name || 'not-found'))
const content = useContentStore()
const shop = useShopStore()

const newsletterEmail = ref('')
const newsletterSubscribed = ref(false)

const articleSlug = computed(() => (page.value === 'news' ? String(route.params.slug || '') : ''))
const staticArticle = computed(() => articles.find((article) => article.slug === articleSlug.value))
const apiArticleView = ref<ArticleView | null>(null)
const articleLoading = ref(false)
let articleAbort: AbortController | null = null

async function fetchArticle(slug: string) {
  articleAbort?.abort()
  apiArticleView.value = null
  if (!slug) {
    articleLoading.value = false
    return
  }
  articleAbort = new AbortController()
  articleLoading.value = !staticArticle.value
  try {
    const loaded = await content.loadArticle(slug, articleAbort.signal)
    if (articleSlug.value === slug) {
      apiArticleView.value = loaded
      // Slug cũ: API đã chuyển hướng 301 sang bài hiện tại ⇒ đổi URL trên thanh địa chỉ cho khớp (không thêm lịch sử).
      if (loaded && loaded.article.slug !== slug) {
        void router.replace(`/tin-tuc/${loaded.article.slug}`)
      }
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      apiArticleView.value = null
    }
  } finally {
    if (articleSlug.value === slug) articleLoading.value = false
  }
}

watch(articleSlug, (slug) => {
  newsletterSubscribed.value = false
  void fetchArticle(slug)
}, { immediate: true })

watch(page, (name) => {
  if (name === 'news') void content.loadNews()
}, { immediate: true })

const selectedArticle = computed<KnowledgeArticle | undefined>(() => {
  if (!articleSlug.value) return undefined
  return apiArticleView.value?.article || staticArticle.value
})

const articleBlocks = computed(() => apiArticleView.value?.blocks || [])
const articleMedia = computed(() => apiArticleView.value?.media || {})

watch(
  [page, selectedArticle, apiArticleView, articleBlocks],
  () => {
    if (page.value === 'news' && selectedArticle.value) {
      const art = selectedArticle.value
      const seoTitle = apiArticleView.value?.seoTitle?.trim() || art.title
      const seoDesc = apiArticleView.value?.seoDescription?.trim() || art.excerpt
      const url = `https://dxtechs.com/tin-tuc/${art.slug}`
      applySeoHead({
        title: seoTitle,
        description: seoDesc,
        path: `/tin-tuc/${art.slug}`,
        type: 'article',
        image: art.imageUrl,
        keywords: [art.label, ...(art.keyPoints ?? [])].filter(Boolean),
        publishedAt: apiArticleView.value?.publishedAt,
        updatedAt: apiArticleView.value?.updatedAt,
        schemas: buildArticleSchemas({
          title: art.title,
          description: seoDesc,
          url,
          image: art.imageUrl || 'https://dxtechs.com/dxtechs-logo.png',
          label: art.label,
          keyPoints: art.keyPoints,
          publishedAt: apiArticleView.value?.publishedAt,
          updatedAt: apiArticleView.value?.updatedAt,
          blocks: articleBlocks.value,
        }),
      })
    } else if (page.value === 'news') {
      applySeoHead({
        title: 'Tin tức công nghệ & Kiến thức số',
        description: 'Cập nhật xu hướng chuyển đổi số, ERP, MES, bảo mật hạ tầng và kinh nghiệm triển khai phần mềm doanh nghiệp từ DXTechs.',
        path: '/tin-tuc',
      })
    } else if (page.value === 'projects') {
      applySeoHead({
        title: 'Dự án tiêu biểu & Năng lực triển khai',
        description: 'Khám phá các dự án chuyển đổi số, ERP, hạ tầng Cloud và cổng thông tin doanh nghiệp do DXTechs thực hiện.',
        path: '/du-an',
      })
    } else if (page.value === 'policies') {
      applySeoHead({
        title: 'Chính sách bản quyền & Bảo hành',
        description: 'Quy trình cấp phép minh bạch, chính sách bảo hành và xuất hóa đơn GTGT tại DXTechs.',
        path: '/chinh-sach',
      })
    }
  },
  { immediate: true },
)

const relatedArticles = computed(() => {
  const current = selectedArticle.value
  const pool = (content.news.length ? content.news : articles).filter((item) => item.slug !== current?.slug)
  if (!current) return pool.slice(0, 4)
  const sameTopic = pool.filter((item) => item.label === current.label)
  const others = pool.filter((item) => item.label !== current.label)
  return [...sameTopic, ...others].slice(0, 4)
})

function submitNewsletter() {
  const email = newsletterEmail.value.trim()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    shop.notify('Vui lòng nhập địa chỉ email hợp lệ để đăng ký bản tin.')
    return
  }
  newsletterSubscribed.value = true
  newsletterEmail.value = ''
  shop.notify('Đã đăng ký nhận bản tin DXTechs thành công!')
}

const activePolicyTab = ref('purchase')
const selectedProjectCategory = ref('all')

const aboutSlides = [
  {
    eyebrow: 'CÔNG NGHỆ CHO HÀNH TRÌNH SỐ',
    title: 'Giải pháp phù hợp, bắt đầu từ sự thấu hiểu.',
    description: 'DXTechs đồng hành cùng cá nhân và doanh nghiệp trong từng bước tiếp cận công nghệ số hiện đại.',
    image: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1600&q=85',
    alt: 'Không gian làm việc hiện đại với ánh sáng tự nhiên',
  },
  {
    eyebrow: 'SỨ MỆNH · ĐỒNG HÀNH',
    title: 'Đưa công nghệ bản quyền đến gần hơn với mọi người.',
    description: 'Chọn đúng công cụ, cấp phép tức thì và luôn có đội ngũ kỹ thuật đồng hành hỗ trợ 24/7.',
    image: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1600&q=85',
    alt: 'Nhóm đồng nghiệp cùng trao đổi và làm việc',
  },
  {
    eyebrow: 'TẦM NHÌN · ĐỔI MỚI',
    title: 'Cùng xây dựng hệ sinh thái số bền vững.',
    description: 'Một nền tảng phần mềm và dịch vụ điện toán đám mây linh hoạt giúp doanh nghiệp tự tin bứt phá.',
    image: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1600&q=85',
    alt: 'Hình ảnh địa cầu và các kết nối công nghệ',
  },
]
const activeAboutSlide = ref(0)
let aboutSlideshowTimer: ReturnType<typeof setInterval> | undefined

function showAboutSlide(index: number) {
  activeAboutSlide.value = (index + aboutSlides.length) % aboutSlides.length
}

function startAboutSlideshow() {
  stopAboutSlideshow()
  aboutSlideshowTimer = setInterval(() => showAboutSlide(activeAboutSlide.value + 1), 6000)
}

function stopAboutSlideshow() {
  if (!aboutSlideshowTimer) return
  clearInterval(aboutSlideshowTimer)
  aboutSlideshowTimer = undefined
}

onMounted(() => {
  startAboutSlideshow()
})
onUnmounted(() => {
  stopAboutSlideshow()
  articleAbort?.abort()
})

const infoPages: Record<string, { eyebrow: string; title: string; description: string }> = {
  about: {
    eyebrow: 'VỀ DXTECHS',
    title: 'Nền tảng công nghệ cho hành trình số',
    description: 'Tìm hiểu về sứ mệnh, tầm nhìn, đội ngũ lãnh đạo và giá trị cốt lõi đưa DXTechs trở thành đối tác số tin cậy.',
  },
  projects: {
    eyebrow: 'NĂNG LỰC TRIỂN KHAI',
    title: 'Dự án tiêu biểu & Khách hàng thành công',
    description: 'Khám phá các mô hình dự án thực tế về chuyển đổi số, hạ tầng điện toán đám mây và cổng thông tin doanh nghiệp.',
  },
  policies: {
    eyebrow: 'MUA HÀNG AN TÂM',
    title: 'Chính sách bản quyền & Bảo hành',
    description: 'Quy trình cấp phép minh bạch, cam kết bảo hành trọn đời theo gói, hỗ trợ đổi trả và xuất hóa đơn điện tử VAT.',
  },
  news: {
    eyebrow: selectedArticle.value ? 'TIN TỨC & KIẾN THỨC' : 'TIN TỨC & XU HƯỚNG',
    title: selectedArticle.value?.title || 'Tin tức công nghệ & Kiến thức số',
    description: selectedArticle.value?.excerpt || 'Cập nhật xu hướng chuyển đổi số, bảo mật hạ tầng, phần mềm doanh nghiệp và kinh nghiệm triển khai từ DXTechs.',
  },
  'not-found': {
    eyebrow: 'KHÔNG TÌM THẤY TRANG',
    title: '404 — Trang không tồn tại',
    description: 'Đường dẫn bạn yêu cầu không tồn tại hoặc đã được chuyển sang địa chỉ mới.',
  },
}

// Phần đầu trang tin tức tính lại theo bài đang xem (bài tải bất đồng bộ từ API; chuyển bài trong cùng trang cũng cập nhật).
const currentPage = computed(() => {
  if (page.value === 'news' && selectedArticle.value) {
    return {
      eyebrow: 'GÓC KIẾN THỨC · HƯỚNG DẪN',
      title: selectedArticle.value.title,
      description: selectedArticle.value.excerpt || infoPages.news.description,
    }
  }
  return infoPages[page.value] || infoPages['not-found']
})

const projectShowcases = [
  {
    name: 'Cổng thông tin & Hệ thống số Doanh nghiệp',
    category: 'web',
    categoryLabel: 'WEBSITE · UX/UI',
    description: 'Thiết kế trải nghiệm đa thiết bị, kiến trúc micro-frontend, cấu trúc dữ liệu chuẩn SEO và nền tảng quản trị headless CMS.',
    image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1000&q=85',
    alt: 'Giao diện phân tích và cổng thông tin trên màn hình',
    techs: ['Vue 3', 'TypeScript', 'Tailwind', 'Cloudflare CDN', 'Headless CMS'],
    stats: 'Tăng 250% lưu lượng truy cập',
  },
  {
    name: 'Hệ thống Quản trị Vận hành & Phân tích Dữ liệu (ERP)',
    category: 'erp',
    categoryLabel: 'ERP · TỰ ĐỘNG HÓA',
    description: 'Tự động hóa luồng bán hàng, kho vận, tài chính và phân tích doanh thu thời gian thực trên nền tảng đám mây.',
    image: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1000&q=85',
    alt: 'Bảng điều khiển dữ liệu vận hành doanh nghiệp',
    techs: ['PostgreSQL', 'Docker', 'FastAPI', 'Redis', 'PowerBI'],
    stats: 'Tiết kiệm 40% chi phí vận hành',
  },
  {
    name: 'Hạ tầng Điện toán Đám mây & Bảo mật Doanh nghiệp',
    category: 'cloud',
    categoryLabel: 'CLOUD & SECURITY',
    description: 'Triển khai cụm Kubernetes phân tán đa vùng, tích hợp tường lửa WAF, bảo mật Zero-Trust và sao lưu tự động hàng ngày.',
    image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1000&q=85',
    alt: 'Hệ thống máy chủ đám mây',
    techs: ['Kubernetes', 'Terraform', 'AWS / Azure', 'WAF Cloudflare', 'Vault'],
    stats: 'Đạt chuẩn SLA Uptime 99.99%',
  },
  {
    name: 'Tối ưu Hiện diện số & Trải nghiệm Tìm kiếm (SEO)',
    category: 'web',
    categoryLabel: 'SEO · PERFORMANCE',
    description: 'Tối ưu Core Web Vitals đạt điểm xanh 95+, cấu trúc dữ liệu Schema và tối ưu trải nghiệm người dùng theo mục tiêu chuyển đổi.',
    image: 'https://images.unsplash.com/photo-1553877522-43269d4ea984?auto=format&fit=crop&w=1000&q=85',
    alt: 'Nhóm làm việc cùng phân tích hiệu quả website',
    techs: ['Google Analytics 4', 'Search Console', 'Schema.org', 'Lighthouse 100'],
    stats: 'Top 3 ngành hàng trong 4 tháng',
  },
]

const filteredProjects = computed(() => {
  if (selectedProjectCategory.value === 'all') return projectShowcases
  return projectShowcases.filter((p) => p.category === selectedProjectCategory.value)
})
</script>

<template>
  <div class="content-wrap info-view" :class="{ 'info-view-article-reader': page === 'news' && !!articleSlug }">
    <PageIntro
      v-if="!(page === 'news' && articleSlug)"
      :eyebrow="currentPage.eyebrow"
      :title="currentPage.title"
      :description="currentPage.description"
    />

    <!-- PAGE: ABOUT -->
    <template v-if="page === 'about'">
      <section
        class="about-slideshow"
        aria-label="DXTechs: công ty, sứ mệnh và tầm nhìn"
        @mouseenter="stopAboutSlideshow"
        @mouseleave="startAboutSlideshow"
      >
        <div :key="activeAboutSlide" class="about-slide">
          <img :src="aboutSlides[activeAboutSlide].image" :alt="aboutSlides[activeAboutSlide].alt" />
          <div class="about-slide-shade"></div>
          <div class="about-slide-content">
            <span class="about-slide-eyebrow">{{ aboutSlides[activeAboutSlide].eyebrow }}</span>
            <h2>{{ aboutSlides[activeAboutSlide].title }}</h2>
            <p>{{ aboutSlides[activeAboutSlide].description }}</p>
            <RouterLink class="about-slide-link" to="/dich-vu">Khám phá dịch vụ số <span aria-hidden="true">→</span></RouterLink>
          </div>
        </div>
        <div class="about-slide-controls">
          <button type="button" aria-label="Ảnh trước" @click="showAboutSlide(activeAboutSlide - 1)">‹</button>
          <div class="about-slide-dots">
            <button
              v-for="(slide, index) in aboutSlides"
              :key="slide.eyebrow"
              type="button"
              :class="{ active: activeAboutSlide === index }"
              @click="showAboutSlide(index)"
            ></button>
          </div>
          <button type="button" aria-label="Ảnh tiếp theo" @click="showAboutSlide(activeAboutSlide + 1)">›</button>
        </div>
      </section>

      <!-- Metrics Counter Grid -->
      <div class="company-metrics-grid">
        <div class="metric-card">
          <strong>5.000+</strong>
          <span>Khách hàng tin tưởng</span>
          <small>Cá nhân &amp; Doanh nghiệp toàn quốc</small>
        </div>
        <div class="metric-card">
          <strong>99.9%</strong>
          <span>Cam kết Uptime SLA</span>
          <small>Hạ tầng Cloud &amp; Hosting vận hành liên tục</small>
        </div>
        <div class="metric-card">
          <strong>150+</strong>
          <span>Đối tác công nghệ</span>
          <small>Microsoft, Adobe, JetBrains, Autodesk...</small>
        </div>
        <div class="metric-card">
          <strong>&lt; 15 Phút</strong>
          <span>Tốc độ hỗ trợ kỹ thuật</span>
          <small>Phản hồi và cài đặt từ xa 24/7</small>
        </div>
      </div>

      <section class="about-story">
        <div class="about-number">01<span> / VỀ CHÚNG TÔI</span></div>
        <div>
          <span class="eyebrow">GIỚI THIỆU DOANH NGHIỆP</span>
          <h2>DXTechs — Nền tảng số khởi đầu cho mọi bước tiến công nghệ.</h2>
          <p>Được thành lập với mục tiêu đơn giản hóa việc tiếp cận phần mềm bản quyền và hạ tầng số, DXTechs cung cấp hệ sinh thái toàn diện bao gồm: Bản quyền phần mềm văn phòng, đồ họa, bảo mật, dịch vụ Cloud VPS, máy chủ, tên miền và giải pháp chuyển đổi số cho doanh nghiệp. Chúng tôi cam kết 100% tính minh bạch, hỗ trợ tận tâm và đồng hành dài hạn.</p>
        </div>
      </section>

      <div class="values-grid">
        <article>
          <span>02 / SỨ MỆNH</span>
          <h3>Đưa công nghệ đến gần hơn</h3>
          <p>Giúp mọi người dùng cá nhân và doanh nghiệp Việt Nam tiếp cận phần mềm bản quyền chính hãng với chi phí hợp lý nhất, quy trình kích hoạt tự động và hỗ trợ kỹ thuật tận tình.</p>
        </article>
        <article>
          <span>03 / TẦM NHÌN</span>
          <h3>Trở thành đối tác số hàng đầu</h3>
          <p>Xây dựng hệ sinh thái công nghệ linh hoạt và đáng tin cậy, nơi doanh nghiệp có thể tìm thấy mọi công cụ số cần thiết để phát triển bền vững trong kỷ nguyên số.</p>
        </article>
        <article>
          <span>04 / GIÁ TRỊ</span>
          <h3>Minh bạch · Tốc độ · Đổi mới</h3>
          <p>Lấy sự hài lòng của khách hàng làm thước đo cao nhất. Cam kết bảo hành trọn đời, thông tin rõ ràng và liên tục cập nhật các giải pháp công nghệ tiên tiến nhất.</p>
        </article>
      </div>

      <!-- Purchase Process -->
      <section class="process-section">
        <span class="eyebrow">QUY TRÌNH MUA HÀNG ĐƠN GIẢN</span>
        <h2>Ba bước sở hữu bản quyền số</h2>
        <div class="process-steps">
          <div>
            <b>01</b>
            <h3>Chọn giải pháp &amp; Gói</h3>
            <p>So sánh tính năng, thời hạn, số lượng thiết bị và mức giá minh bạch.</p>
          </div>
          <div>
            <b>02</b>
            <h3>Thanh toán an toàn</h3>
            <p>Quét mã VietQR hoặc thanh toán trực tuyến bảo mật, nhận thông tin tức thì.</p>
          </div>
          <div>
            <b>03</b>
            <h3>Nhận key &amp; Kích hoạt</h3>
            <p>Key bản quyền được gửi về email ngay lập tức kèm hướng dẫn kích hoạt chi tiết.</p>
          </div>
        </div>
      </section>
    </template>

    <!-- PAGE: PROJECTS (VERCEL TECH SHOWCASE) -->
    <template v-else-if="page === 'projects'">
      <!-- Vercel-Style Segmented Filter Bar -->
      <div class="vercel-filter-bar" role="tablist" aria-label="Lọc danh mục dự án">
        <button type="button" class="vercel-tab" :class="{ active: selectedProjectCategory === 'all' }" @click="selectedProjectCategory = 'all'">Tất cả dự án</button>
        <button type="button" class="vercel-tab" :class="{ active: selectedProjectCategory === 'web' }" @click="selectedProjectCategory = 'web'">Cổng thông tin &amp; Website</button>
        <button type="button" class="vercel-tab" :class="{ active: selectedProjectCategory === 'erp' }" @click="selectedProjectCategory = 'erp'">Quản trị ERP &amp; Dữ liệu</button>
        <button type="button" class="vercel-tab" :class="{ active: selectedProjectCategory === 'cloud' }" @click="selectedProjectCategory = 'cloud'">Hạ tầng Cloud &amp; Bảo mật</button>
      </div>

      <!-- Vercel Architectural Grid -->
      <div class="vercel-projects-grid">
        <article
          v-for="project in filteredProjects"
          :key="project.name"
          class="vercel-project-card"
        >
          <div class="vercel-card-media">
            <img :src="project.image" :alt="project.alt" loading="lazy" />
          </div>

          <div class="vercel-card-body">
            <div class="vercel-card-meta">
              <span class="vercel-category-label">{{ project.categoryLabel }}</span>
              <span class="vercel-metric-pill">
                <span class="vercel-metric-dot" aria-hidden="true"></span>
                <span>{{ project.stats }}</span>
              </span>
            </div>

            <h2 class="vercel-card-title">{{ project.name }}</h2>
            <p class="vercel-card-desc">{{ project.description }}</p>

            <div class="vercel-tech-stack">
              <span v-for="tech in project.techs" :key="tech" class="vercel-tech-chip">{{ tech }}</span>
            </div>

            <div class="vercel-card-footer">
              <RouterLink class="vercel-card-cta" :to="{ name: 'contact', query: { service: project.name } }">
                <span>Tư vấn dự án tương tự</span>
                <span class="vercel-cta-arrow" aria-hidden="true">→</span>
              </RouterLink>
            </div>
          </div>
        </article>
      </div>

      <section class="vercel-cta-banner">
        <div class="vercel-cta-copy">
          <span class="vercel-cta-eyebrow">KIẾN TRÚC MAY ĐO CHO DOANH NGHIỆP</span>
          <h2>Cùng DXTechs kiến tạo giải pháp tối ưu</h2>
          <p>Chia sẻ mục tiêu chuyển đổi số và hiện trạng của bạn. Đội ngũ kỹ sư sẽ khảo sát và đề xuất lộ trình triển khai chi tiết.</p>
        </div>
        <RouterLink class="vercel-cta-btn" to="/lien-he">
          <span>Đăng ký tư vấn giải pháp</span>
          <span aria-hidden="true">→</span>
        </RouterLink>
      </section>
    </template>

    <!-- PAGE: POLICIES -->
    <template v-else-if="page === 'policies'">
      <div class="policy-layout">
        <aside class="policy-index">
          <button type="button" :class="{ active: activePolicyTab === 'purchase' }" @click="activePolicyTab = 'purchase'">
            01 · Quy trình mua hàng &amp; Cấp phép
          </button>
          <button type="button" :class="{ active: activePolicyTab === 'renewal' }" @click="activePolicyTab = 'renewal'">
            02 · Chính sách gia hạn dịch vụ
          </button>
          <button type="button" :class="{ active: activePolicyTab === 'returns' }" @click="activePolicyTab = 'returns'">
            03 · Đổi trả &amp; Hoàn tiền 100%
          </button>
          <button type="button" :class="{ active: activePolicyTab === 'vat' }" @click="activePolicyTab = 'vat'">
            04 · Xuất hóa đơn GTGT &amp; Bảo mật
          </button>
        </aside>

        <div class="policy-content">
          <section v-if="activePolicyTab === 'purchase'" class="policy-card-panel">
            <span class="policy-number">01 / QUY TRÌNH MUA HÀNG</span>
            <h2>Quy trình mua hàng &amp; Bàn giao bản quyền</h2>
            <p>Khách hàng lựa chọn sản phẩm phần mềm hoặc gói dịch vụ phù hợp, kiểm tra kỹ các thông số: Số lượng thiết bị kích hoạt, thời hạn sử dụng và hệ điều hành tương thích (Windows, macOS, Linux).</p>
            <div class="policy-bullets">
              <div>✓ <b>Kích hoạt tự động:</b> Toàn bộ mã bản quyền được sinh tự động và gửi qua email khách hàng trong vòng 60 giây sau khi xác nhận thanh toán.</div>
              <div>✓ <b>Hỗ trợ cài đặt:</b> Kỹ thuật viên sẵn sàng kết nối từ xa qua UltraViewer hoặc AnyDesk để cài đặt và kích hoạt miễn phí.</div>
              <div>✓ <b>Lưu trữ vĩnh viễn:</b> Lịch sử đơn hàng và key bản quyền được lưu an toàn tại trang Quản lý tài khoản.</div>
            </div>
          </section>

          <section v-else-if="activePolicyTab === 'renewal'" class="policy-card-panel">
            <span class="policy-number">02 / CHÍNH SÁCH GIA HẠN</span>
            <h2>Gia hạn dịch vụ &amp; Bản quyền định kỳ</h2>
            <p>Đối với các gói dịch vụ có thời hạn (1 năm, 2 năm hoặc thuê bao Cloud), hệ thống sẽ gửi thông báo nhắc gia hạn trước 15 ngày qua email và tin nhắn SMS để đảm bảo công việc không bị gián đoạn.</p>
            <div class="policy-bullets">
              <div>✓ <b>Ưu đãi khách hàng cũ:</b> Giảm ngay 10% – 15% khi gia hạn các gói phần mềm bản quyền hoặc dịch vụ VPS.</div>
              <div>✓ <b>Không gián đoạn:</b> Thời hạn mới sẽ được cộng dồn nối tiếp vào ngày hết hạn cũ của bạn.</div>
              <div>✓ <b>Hỗ trợ nâng cấp:</b> Dễ dàng chuyển đổi từ gói cá nhân lên gói doanh nghiệp không mất phí chênh lệch.</div>
            </div>
          </section>

          <section v-else-if="activePolicyTab === 'returns'" class="policy-card-panel">
            <span class="policy-number">03 / ĐỔI TRẢ &amp; HOÀN TIỀN</span>
            <h2>Cam kết đổi trả và hoàn tiền 100%</h2>
            <p>DXTechs cam kết cung cấp 100% bản quyền phần mềm chính hãng từ các nhà phát triển toàn cầu. Quyền lợi của khách hàng được bảo vệ bằng chính sách cam kết chất lượng:</p>
            <div class="policy-bullets">
              <div>✓ <b>Đổi mã mới ngay lập tức:</b> Nếu mã bản quyền gặp sự cố kích hoạt từ máy chủ hãng, kỹ thuật viên sẽ cấp mã mới trong vòng 15 phút.</div>
              <div>✓ <b>Hoàn tiền 100%:</b> Trường hợp lỗi kỹ thuật không thể khắc phục trên thiết bị của khách hàng, DXTechs hoàn lại 100% số tiền trong 24 giờ.</div>
              <div>✓ <b>Bảo hành trọn đời gói:</b> Bất kỳ sự cố nào xảy ra trong suốt thời hạn bản quyền đều được hỗ trợ kiểm tra và xử lý triệt để.</div>
            </div>
          </section>

          <section v-else-if="activePolicyTab === 'vat'" class="policy-card-panel">
            <span class="policy-number">04 / HÓA ĐƠN &amp; BẢO MẬT</span>
            <h2>Xuất hóa đơn GTGT &amp; Bảo mật thông tin</h2>
            <p>Mọi giao dịch phần mềm và giải pháp tại DXTechs đều tuân thủ đầy đủ quy định pháp luật về thương mại điện tử và thuế tại Việt Nam.</p>
            <div class="policy-bullets">
              <div>✓ <b>Hóa đơn điện tử hợp lệ:</b> Hóa đơn VAT (XML + PDF) được gửi về email kế toán của quý doanh nghiệp trong 24 giờ làm việc.</div>
              <div>✓ <b>Bảo mật SSL 256-bit:</b> Thông tin cá nhân và dữ liệu thanh toán được mã hóa an toàn tuyệt đối.</div>
              <div>✓ <b>Cam kết không chia sẻ:</b> DXTechs không bao giờ cung cấp dữ liệu khách hàng cho bất kỳ bên thứ ba nào.</div>
            </div>
          </section>
        </div>
      </div>
    </template>

    <!-- PAGE: NEWS & ARTICLES -->
    <template v-else-if="page === 'news'">
      <template v-if="articleSlug && selectedArticle">
        <div class="article-reader-page">
          <nav class="article-breadcrumb" aria-label="Đường dẫn bài viết">
            <RouterLink to="/" class="article-breadcrumb-home" aria-label="Trang chủ">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
                <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              </svg>
            </RouterLink>
            <span class="article-breadcrumb-sep" aria-hidden="true">›</span>
            <RouterLink to="/tin-tuc">Tin Tức</RouterLink>
            <span class="article-breadcrumb-sep" aria-hidden="true">›</span>
            <span class="article-breadcrumb-current">{{ selectedArticle.title }}</span>
          </nav>

          <div class="article-reader-layout">
            <article class="article-reader-card">
              <div class="article-reader-meta">
                <span v-if="selectedArticle.label" class="article-reader-badge">{{ selectedArticle.label }}</span>
                <span class="article-reader-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                    <line x1="16" x2="16" y1="2" y2="6" />
                    <line x1="8" x2="8" y1="2" y2="6" />
                    <line x1="3" x2="21" y1="10" y2="10" />
                  </svg>
                  <span>{{ selectedArticle.date }}</span>
                </span>
                <span v-if="selectedArticle.readTime" class="article-reader-meta-divider" aria-hidden="true">|</span>
                <span v-if="selectedArticle.readTime" class="article-reader-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>{{ selectedArticle.readTime }}</span>
                </span>
              </div>

              <h1 class="article-reader-title">{{ selectedArticle.title }}</h1>
              <p v-if="selectedArticle.excerpt" class="article-reader-lead">{{ selectedArticle.excerpt }}</p>

              <div v-if="selectedArticle.imageUrl" class="article-reader-media">
                <img :src="selectedArticle.imageUrl" :alt="selectedArticle.imageAlt" />
              </div>

              <div class="article-reader-body">
                <aside v-if="selectedArticle.keyPoints?.length" class="article-keypoints-box" aria-label="Tóm tắt điểm cốt lõi">
                  <strong class="article-keypoints-title">Tóm tắt nhanh (Điểm cốt lõi)</strong>
                  <ul>
                    <li v-for="point in selectedArticle.keyPoints" :key="point">{{ point }}</li>
                  </ul>
                </aside>
                <template v-if="selectedArticle.sections?.length">
                  <section v-for="sec in selectedArticle.sections" :key="sec.heading" class="article-reader-section">
                    <h2>{{ sec.heading }}</h2>
                    <p v-for="paragraph in sec.paragraphs" :key="paragraph">{{ paragraph }}</p>
                    <ul v-if="sec.bullets?.length">
                      <li v-for="bullet in sec.bullets" :key="bullet">{{ bullet }}</li>
                    </ul>
                  </section>
                </template>
                <ContentBlocks v-else-if="articleBlocks.length" :blocks="articleBlocks" :media="articleMedia" />
              </div>

              <div class="article-reader-footer">
                <div class="article-reader-cta">
                  <div>
                    <h3>Cần hỗ trợ hoặc tư vấn về chủ đề này?</h3>
                    <p>Đội ngũ kỹ sư DXTechs sẵn sàng giải đáp thắc mắc và đồng hành triển khai cùng doanh nghiệp của bạn.</p>
                  </div>
                  <RouterLink class="button button-primary" to="/lien-he">Liên hệ hỗ trợ <span aria-hidden="true">→</span></RouterLink>
                </div>
                <RouterLink class="article-reader-back" to="/tin-tuc">← Quay lại Tin Tức</RouterLink>
              </div>
            </article>

            <aside class="article-reader-sidebar" aria-label="Nội dung liên quan và đăng ký bản tin">
              <div class="article-sidebar-card">
                <div class="article-sidebar-head">
                  <span class="article-sidebar-icon" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
                      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
                      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
                    </svg>
                  </span>
                  <h2>Bài viết liên quan</h2>
                </div>

                <div class="article-related-list">
                  <RouterLink
                    v-for="rel in relatedArticles"
                    :key="rel.slug"
                    class="article-related-item"
                    :to="`/tin-tuc/${rel.slug}`"
                  >
                    <div class="article-related-thumb">
                      <img :src="rel.imageUrl" :alt="rel.imageAlt" loading="lazy" />
                    </div>
                    <div class="article-related-copy">
                      <span v-if="rel.label" class="article-related-tag">{{ rel.label }}</span>
                      <h3>{{ rel.title }}</h3>
                      <div class="article-related-meta">
                        <span class="article-related-meta-cell">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                            <line x1="16" x2="16" y1="2" y2="6" />
                            <line x1="8" x2="8" y1="2" y2="6" />
                            <line x1="3" x2="21" y1="10" y2="10" />
                          </svg>
                          <span>{{ rel.date }}</span>
                        </span>
                        <span v-if="rel.readTime" class="article-related-meta-sep" aria-hidden="true">|</span>
                        <span v-if="rel.readTime" class="article-related-meta-cell">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          <span>{{ rel.readTime }}</span>
                        </span>
                      </div>
                    </div>
                  </RouterLink>
                </div>
              </div>

              <div class="article-sidebar-card article-newsletter-card">
                <div class="article-newsletter-head">
                  <span class="article-newsletter-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <rect width="20" height="16" x="2" y="4" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </span>
                  <div>
                    <h2>Nhận bản tin DXTechs</h2>
                    <p>Cập nhật các bài viết chuyên sâu về bảo mật, sao lưu, cloud và hạ tầng doanh nghiệp.</p>
                  </div>
                </div>

                <form class="article-newsletter-form" @submit.prevent="submitNewsletter">
                  <div class="article-newsletter-input-wrap">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect width="20" height="16" x="2" y="4" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                    <input
                      v-model="newsletterEmail"
                      type="email"
                      placeholder="Nhập email của bạn"
                      aria-label="Nhập email của bạn"
                    />
                  </div>
                  <button type="submit" class="button button-primary article-newsletter-btn">Đăng ký</button>
                </form>
                <p v-if="newsletterSubscribed" class="article-newsletter-status" role="status">
                  Cảm ơn bạn đã đăng ký nhận bản tin từ DXTechs.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </template>

      <template v-else-if="articleSlug && articleLoading">
        <div class="empty-state" role="status">
          <p>Đang tải bài viết...</p>
        </div>
      </template>

      <template v-else-if="articleSlug">
        <div class="empty-state">
          <div class="empty-icon">⌕</div>
          <h2>Không tìm thấy bài viết</h2>
          <p>Bài viết có thể đã được gỡ hoặc đường dẫn đã thay đổi.</p>
          <RouterLink class="button button-primary" to="/tin-tuc">Xem tất cả tin tức</RouterLink>
        </div>
      </template>

      <template v-else>
        <NewsEditorialFeed />
      </template>
    </template>

    <!-- PAGE: 404 NOT FOUND (Lucian UX/UI Prompt #089 404 typo compass) -->
    <template v-else>
      <LucianNotFoundTypo />
      <div class="info-disclaimer">
        <b>Danh mục dịch vụ chính của DXTechs</b>
        <CategoryCarousel :items="infoCategoryCarouselItems" default-eyebrow="DỊCH VỤ SỐ" />
      </div>
    </template>
  </div>
</template>
