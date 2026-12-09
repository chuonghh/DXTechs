<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import NewsEditorialFeed from '../components/NewsEditorialFeed.vue'
import PageIntro from '../components/PageIntro.vue'
import { resourceSections } from '../data/resources.ts'
import { useContentStore } from '../stores/content'

const route = useRoute()

const section = computed(() => String(route.params.section || ''))
const topic = computed(() => String(route.params.topic || ''))

const searchQuery = ref('')
const selectedGlossaryCategory = ref('all')

// CT-C1: sách, tài liệu, thuật ngữ, tin tức đọc từ API nội dung (dữ liệu cũ hiển thị ngay, thay khi API trả về).
const content = useContentStore()
void content.loadResources()
const books = computed(() => content.books)
const downloads = computed(() => content.downloads)
const glossary = computed(() => content.glossary)

// Bộ lọc lĩnh vực sinh từ dữ liệu (biên tập viên thêm lĩnh vực mới không cần sửa code).
const glossaryCategories = computed(() => ['all', ...new Set(glossary.value.map((item) => item.category).filter(Boolean))])

const selectedSection = computed(() => resourceSections.find((item) => item.slug === section.value))
const selectedTopic = computed(() => selectedSection.value?.topics.find((item) => item.slug === topic.value))
const title = computed(() => selectedTopic.value?.name || selectedSection.value?.name || 'Tin tức & Xu hướng Công nghệ')
const intro = computed(() => selectedTopic.value?.description || selectedSection.value?.description || 'Cập nhật xu hướng chuyển đổi số, AI doanh nghiệp, hạ tầng Cloud và cẩm nang triển khai thực tiễn từ DXTechs.')
const isNewsPage = computed(() => section.value === 'goc-nhin' && topic.value === 'tin-tuc')
const showNewsMain = computed(() => !section.value || isNewsPage.value)

const filteredGlossary = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return glossary.value.filter((item) => {
    const matchesCategory = selectedGlossaryCategory.value === 'all' || item.category === selectedGlossaryCategory.value
    const matchesQuery = !query
      || item.term.toLowerCase().includes(query)
      || item.fullName.toLowerCase().includes(query)
      || item.description.toLowerCase().includes(query)
      || item.category.toLowerCase().includes(query)
    return matchesCategory && matchesQuery
  })
})
</script>

<template>
  <div class="content-wrap resource-view">
    <PageIntro eyebrow="DXTECHS · KHO TRI THỨC SỐ" :title="title" :description="intro" />

    <!-- Subcategory Tabs Navigation (Focused on News & Trends) -->
    <div class="resource-nav-bar">
      <RouterLink to="/tai-nguyen" class="resource-tab" :class="{ active: showNewsMain }">
        <svg class="tab-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -2px; margin-right: 5px;"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/></svg>
        <span>Tin tức &amp; Xu hướng</span>
      </RouterLink>
      <RouterLink to="/tai-nguyen/goc-nhin/thuat-ngu-cntt" class="resource-tab" :class="{ active: section === 'goc-nhin' && topic === 'thuat-ngu-cntt' }">
        <svg class="tab-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -2px; margin-right: 5px;"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h10"/></svg>
        <span>Thuật ngữ CNTT</span>
      </RouterLink>
      <RouterLink to="/tai-nguyen/tai-lieu/download" class="resource-tab" :class="{ active: section === 'tai-lieu' && topic === 'download' }">
        <svg class="tab-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -2px; margin-right: 5px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
        <span>File Tải Về</span>
      </RouterLink>
      <RouterLink to="/tai-nguyen/tai-lieu/sach" class="resource-tab" :class="{ active: section === 'tai-lieu' && topic === 'sach' }">
        <svg class="tab-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -2px; margin-right: 5px;"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
        <span>Sách chuyên khảo</span>
      </RouterLink>
    </div>

    <!-- Kiểm tra giấy phép: chỉ dẫn tới kho key thật và cách kiểm tra chính thức của nhà phát hành (CT-3e). -->
    <section class="license-help-widget" aria-labelledby="license-help-title">
      <span class="eyebrow">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
        TIỆN ÍCH CHO KHÁCH HÀNG
      </span>
      <h2 id="license-help-title">Kiểm tra giấy phép của bạn</h2>
      <p>Xem lại key đã mua tại DXTechs, hoặc tự kiểm tra trạng thái kích hoạt ngay trên máy theo cách chính thức của nhà phát hành.</p>
      <ul class="license-help-steps">
        <li><strong>Windows 11</strong><span>Cài đặt › Hệ thống › Kích hoạt</span></li>
        <li><strong>Office</strong><span>Word › Tệp › Tài khoản › Thông tin sản phẩm</span></li>
        <li><strong>Microsoft 365</strong><span>Tài khoản Microsoft › Dịch vụ &amp; gói đăng ký</span></li>
      </ul>
      <div class="license-help-actions">
        <RouterLink class="button button-primary" to="/don-hang">Xem key đã mua tại DXTechs <span aria-hidden="true">→</span></RouterLink>
        <RouterLink class="button button-outline" to="/tin-tuc/cach-kiem-tra-windows-office-da-kich-hoat">Hướng dẫn kiểm tra kích hoạt</RouterLink>
      </div>
      <p class="license-help-note">DXTechs không thể xác minh key mua ở nơi khác — chỉ nhà phát hành xác nhận được giấy phép khi kích hoạt. Đừng dán key vào các trang "kiểm tra key" không rõ nguồn gốc.</p>
    </section>

    <!-- MAIN NEWS & TRENDS FEED (Default /tai-nguyen and /tai-nguyen/goc-nhin/tin-tuc) -->
    <template v-if="showNewsMain">
      <NewsEditorialFeed />

      <div v-if="!section" class="resource-secondary-strip">
        <div class="resource-secondary-head">
          <h3>Tài nguyên kỹ thuật bổ trợ</h3>
          <span>Tra cứu nhanh dành cho đội ngũ vận hành và kỹ sư</span>
        </div>
        <div class="resource-secondary-grid">
          <RouterLink class="resource-mini-link" to="/tai-nguyen/goc-nhin/thuat-ngu-cntt">
            <div>
              <strong>Thuật ngữ CNTT</strong>
              <span>12 khái niệm nền tảng về Cloud, ERP, DevOps</span>
            </div>
            <span aria-hidden="true">↗</span>
          </RouterLink>
          <RouterLink class="resource-mini-link" to="/tai-nguyen/tai-lieu/download">
            <div>
              <strong>File Tải Về &amp; Checklist</strong>
              <span>Tài liệu SEO, OWASP Top 10 &amp; Kiến trúc Cloud</span>
            </div>
            <span aria-hidden="true">↗</span>
          </RouterLink>
          <RouterLink class="resource-mini-link" to="/tai-nguyen/tai-lieu/sach">
            <div>
              <strong>Sách chuyên khảo 3D</strong>
              <span>Tủ sách kỹ thuật &amp; quản trị sản phẩm chọn lọc</span>
            </div>
            <span aria-hidden="true">↗</span>
          </RouterLink>
        </div>
      </div>
    </template>

    <!-- SECTION BUT NO TOPIC -->
    <template v-else-if="selectedSection && !topic">
      <div class="resource-topic-grid">
        <RouterLink v-for="item in selectedSection.topics" :key="item.slug" class="resource-topic-card-modern" :to="`/tai-nguyen/${selectedSection.slug}/${item.slug}`">
          <span class="resource-topic-icon" aria-hidden="true">
            <svg v-if="selectedSection.slug === 'tai-lieu'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>
            </svg>
            <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
            </svg>
          </span>
          <span class="eyebrow">{{ selectedSection.name }}</span>
          <h2>{{ item.name }}</h2>
          <p>{{ item.description }}</p>
          <span class="resource-card-link">Mở nội dung chi tiết <b aria-hidden="true">↗</b></span>
        </RouterLink>
      </div>
    </template>

    <!-- 3D BOOKS WITH DEPTH & REALISTIC SPINE -->
    <template v-else-if="section === 'tai-lieu' && topic === 'sach'">
      <div class="resource-item-grid books-grid-3d">
        <article v-for="(book, index) in books" :key="book.title" class="book-card-3d">
          <div class="book-cover-stage">
            <div class="book-3d-model" :style="{ borderColor: book.color }">
              <span class="book-spine" :style="{ background: book.color }"></span>
              <div class="book-front-face" :style="{ background: `linear-gradient(145deg, #0b1e42, ${book.color}44)` }">
                <span class="book-spine-brand">DXTECHS LIBRARY</span>
                <h4 class="book-face-title">{{ book.title }}</h4>
                <small class="book-face-author">{{ book.author }}</small>
              </div>
            </div>
          </div>
          <div class="book-details">
            <div class="book-card-header">
              <span class="book-index">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="book-tag-pill">{{ book.tag }}</span>
            </div>
            <span class="eyebrow">{{ book.label }} · {{ book.pages }}</span>
            <h2>{{ book.title }}</h2>
            <span class="book-author">Tác giả: <strong>{{ book.author }}</strong></span>
            <p>{{ book.detail }}</p>
            <div class="book-actions">
              <a class="button button-outline" :href="book.link" target="_blank" rel="noopener noreferrer">
                Tra cứu Google Books <span>↗</span>
              </a>
            </div>
          </div>
        </article>
      </div>
      <p class="resource-note">Tài liệu và tác phẩm thuộc bản quyền của tác giả và nhà xuất bản. DXTechs giới thiệu nhằm mục đích chia sẻ tri thức công nghệ.</p>
    </template>

    <!-- DOWNLOADS -->
    <template v-else-if="section === 'tai-lieu' && topic === 'download'">
      <div class="resource-item-grid downloads-grid">
        <article v-for="resource in downloads" :key="resource.title" class="download-card-modern">
          <div class="download-card-header">
            <span class="download-file-type">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -2px; margin-right: 4px;">
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
                <polyline points="14 2 14 8 20 8"/>
              </svg>
              {{ resource.format || 'Tài liệu' }}
            </span>
            <span v-if="resource.downloads" class="download-count">{{ resource.downloads }}</span>
          </div>
          <span class="eyebrow">{{ resource.label }}</span>
          <h2>{{ resource.title }}</h2>
          <p>{{ resource.detail }}</p>
          <div class="download-actions-row">
            <a v-if="resource.link" class="button button-primary" :href="resource.link" target="_blank" rel="noopener noreferrer">
              Mở tài liệu từ nguồn chính thức <span>↗</span>
            </a>
          </div>
        </article>
      </div>
      <p class="resource-note">Tài liệu được chọn lọc từ nguồn phát hành chính thức và mở trực tiếp tại trang của đơn vị phát hành; DXTechs không lưu lại bản sao. Bản quyền thuộc đơn vị xuất bản tương ứng.</p>
    </template>

    <!-- GLOSSARY WITH CATEGORY FILTER -->
    <template v-else-if="section === 'goc-nhin' && topic === 'thuat-ngu-cntt'">
      <div class="glossary-search-filter">
        <div class="glossary-search-box">
          <span class="search-icon-inside" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
          </span>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Tra cứu thuật ngữ (Ví dụ: API, Cloud, Docker, SSL, ERP, CI/CD...)"
            aria-label="Tìm kiếm thuật ngữ CNTT"
          />
          <button v-if="searchQuery" type="button" class="clear-btn" @click="searchQuery = ''">×</button>
        </div>

        <div class="glossary-category-chips" role="group" aria-label="Lọc theo lĩnh vực">
          <button
            v-for="cat in glossaryCategories"
            :key="cat"
            type="button"
            class="filter-chip"
            :class="{ active: selectedGlossaryCategory === cat }"
            @click="selectedGlossaryCategory = cat"
          >
            {{ cat === 'all' ? 'Tất cả' : cat }}
          </button>
        </div>

        <span class="glossary-results-stat">Tìm thấy <strong>{{ filteredGlossary.length }}</strong> thuật ngữ chuyên ngành</span>
      </div>

      <div class="resource-glossary-grid">
        <article v-for="item in filteredGlossary" :key="item.term" class="glossary-card-modern">
          <div class="glossary-card-top">
            <span class="glossary-term-badge">{{ item.term }}</span>
            <span class="glossary-category-pill">{{ item.category }}</span>
          </div>
          <h2>{{ item.fullName }}</h2>
          <p>{{ item.description }}</p>
        </article>
      </div>
    </template>

    <!-- 404 STATE -->
    <div v-else class="not-found-state">
      <div class="empty-icon">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color: #0062ff;">
          <circle cx="11" cy="11" r="8"/>
          <path d="m21 21-4.3-4.3"/>
        </svg>
      </div>
      <h2>Không tìm thấy tài nguyên</h2>
      <p>Mục tài nguyên này không tồn tại hoặc đã được cập nhật đường dẫn mới.</p>
      <RouterLink class="button button-primary" to="/tai-nguyen">Về trang chủ Tài Nguyên</RouterLink>
    </div>

    <!-- Breadcrumb -->
    <nav class="resource-breadcrumb" aria-label="Điều hướng tài nguyên">
      <RouterLink to="/tai-nguyen">Tài Nguyên</RouterLink>
      <template v-if="selectedSection">
        <span aria-hidden="true">/</span>
        <RouterLink :to="`/tai-nguyen/${selectedSection.slug}`">{{ selectedSection.name }}</RouterLink>
      </template>
      <template v-if="selectedTopic">
        <span aria-hidden="true">/</span>
        <span>{{ selectedTopic.name }}</span>
      </template>
    </nav>
  </div>
</template>

<style scoped>
.resource-tab.active {
  background: #0066cc;
  border-color: #0066cc;
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 4px 14px rgba(0, 102, 204, 0.3);
}

.resource-secondary-strip {
  margin-top: 36px;
  padding-top: 28px;
  border-top: 1px solid rgba(15, 34, 74, 0.08);
}

.resource-secondary-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 16px;
}

.resource-secondary-head h3 {
  margin: 0;
  font-family: var(--font-heading, 'Be Vietnam Pro', sans-serif);
  font-size: 18px;
  font-weight: 700;
  color: #0f224a;
}

.resource-secondary-head span {
  font-size: 13px;
  color: #64748b;
}

.resource-secondary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.resource-mini-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #ffffff;
  text-decoration: none;
  color: inherit;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.resource-mini-link:hover {
  transform: translateY(-2px);
  border-color: rgba(0, 102, 204, 0.3);
  box-shadow: 0 10px 24px -12px rgba(15, 34, 74, 0.12);
}

.resource-mini-link strong {
  display: block;
  font-size: 14.5px;
  font-weight: 700;
  color: #0f224a;
  margin-bottom: 3px;
}

.resource-mini-link span {
  font-size: 12.5px;
  color: #64748b;
}

.resource-mini-link > span:last-child {
  font-size: 16px;
  font-weight: 700;
  color: #0066cc;
  flex-shrink: 0;
}

@media (max-width: 900px) {
  .resource-secondary-grid {
    grid-template-columns: 1fr;
  }
}
</style>
