<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useContentStore } from '../stores/content'

// CT-C1: tin tức đọc từ API qua store (dữ liệu tĩnh hiển thị ngay, thay khi API trả về; API lỗi thì giữ dữ liệu tĩnh).
const content = useContentStore()
const articles = computed(() => content.news)
onMounted(() => void content.loadNews())

const searchQuery = ref('')
const selectedCategory = ref('all')

const categories = computed(() => {
  const labels = Array.from(new Set(articles.value.map((a) => a.label)))
  return ['all', ...labels]
})

const categoryLabels: Record<string, string> = {
  all: 'Tất cả',
  'XU HƯỚNG': 'Xu hướng',
  'HƯỚNG DẪN': 'Hướng dẫn',
  'BẢO MẬT': 'Bảo mật',
  'GIẢI PHÁP': 'Giải pháp',
  'CÔNG NGHỆ': 'Công nghệ',
  'MẸO HAY': 'Mẹo hay',
}

const filteredArticles = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return articles.value.filter((article) => {
    const matchCategory = selectedCategory.value === 'all' || article.label === selectedCategory.value
    const matchQuery = !q
      || article.title.toLowerCase().includes(q)
      || article.excerpt.toLowerCase().includes(q)
      || article.label.toLowerCase().includes(q)
    return matchCategory && matchQuery
  })
})

const leadArticle = computed(() => filteredArticles.value[0] || null)
const gridArticles = computed(() => filteredArticles.value.slice(1))

function resetFilters() {
  searchQuery.value = ''
  selectedCategory.value = 'all'
}
</script>

<template>
  <div class="news-editorial-feed">
    <!-- Filter & Search Bar -->
    <div class="news-toolbar">
      <div class="news-search-box">
        <svg class="news-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Tìm kiếm tin tức, xu hướng, hướng dẫn..."
          aria-label="Tìm kiếm bài viết tin tức và xu hướng"
        />
        <button v-if="searchQuery" type="button" class="news-search-clear" aria-label="Xóa tìm kiếm" @click="searchQuery = ''">×</button>
      </div>

      <div class="news-filter-pills" role="tablist" aria-label="Lọc theo chủ đề">
        <button
          v-for="cat in categories"
          :key="cat"
          type="button"
          role="tab"
          :aria-selected="selectedCategory === cat"
          class="news-filter-pill"
          :class="{ active: selectedCategory === cat }"
          @click="selectedCategory = cat"
        >
          {{ categoryLabels[cat] || cat }}
        </button>
      </div>
    </div>

    <template v-if="filteredArticles.length">
      <!-- Featured Lead Article -->
      <RouterLink v-if="leadArticle" class="news-lead-card" :to="`/tin-tuc/${leadArticle.slug}`">
        <div class="news-lead-media">
          <img :src="leadArticle.imageUrl" :alt="leadArticle.imageAlt" loading="eager" />
          <span class="news-lead-tag">{{ leadArticle.label }}</span>
        </div>

        <div class="news-lead-body">
          <div class="news-meta-line">
            <span>{{ leadArticle.date }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ leadArticle.readTime }}</span>
          </div>

          <h2 class="news-lead-title">{{ leadArticle.title }}</h2>
          <p class="news-lead-excerpt">{{ leadArticle.excerpt }}</p>

          <ul v-if="leadArticle.keyPoints?.length" class="news-lead-points">
            <li v-for="point in leadArticle.keyPoints" :key="point">{{ point }}</li>
          </ul>

          <span class="news-read-cta">
            Đọc bài viết chi tiết <span aria-hidden="true">→</span>
          </span>
        </div>
      </RouterLink>

      <!-- Editorial Article Grid -->
      <div v-if="gridArticles.length" class="news-editorial-grid">
        <RouterLink
          v-for="article in gridArticles"
          :key="article.slug"
          class="news-card-modern"
          :to="`/tin-tuc/${article.slug}`"
        >
          <div class="news-card-thumb">
            <img :src="article.imageUrl" :alt="article.imageAlt" loading="lazy" />
          </div>

          <div class="news-card-content">
            <div class="news-card-meta">
              <span class="news-card-badge">{{ article.label }}</span>
              <span class="news-card-date">{{ article.date }} · {{ article.readTime }}</span>
            </div>

            <h3 class="news-card-title">{{ article.title }}</h3>
            <p class="news-card-excerpt">{{ article.excerpt }}</p>

            <span class="news-card-footer">
              Đọc tiếp <span aria-hidden="true">↗</span>
            </span>
          </div>
        </RouterLink>
      </div>
    </template>

    <!-- Empty State -->
    <div v-else class="news-empty-box">
      <h3>Không tìm thấy bài viết phù hợp</h3>
      <p>Hãy thử từ khóa khác hoặc đặt lại bộ lọc chủ đề để xem toàn bộ tin tức &amp; xu hướng.</p>
      <button type="button" class="news-reset-btn" @click="resetFilters">Xem tất cả bài viết</button>
    </div>
  </div>
</template>

<style scoped>
.news-editorial-feed {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.news-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.news-search-box {
  position: relative;
  flex: 1 1 280px;
  max-width: 380px;
  display: flex;
  align-items: center;
}

.news-search-icon {
  position: absolute;
  left: 14px;
  color: #64748b;
  pointer-events: none;
}

.news-search-box input {
  width: 100%;
  height: 42px;
  padding: 0 36px 0 40px;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  background: #ffffff;
  color: #0f224a;
  font-family: var(--font-body, 'Inter', sans-serif);
  font-size: 13.5px;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.news-search-box input:focus {
  border-color: #0066cc;
  box-shadow: 0 0 0 3px rgba(0, 102, 204, 0.12);
}

.news-search-clear {
  position: absolute;
  right: 10px;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 50%;
  background: #f1f5f9;
  color: #475569;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.news-filter-pills {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px;
  background: #fafafa;
  border: 1px solid #eaeaea;
  border-radius: 999px;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}

.news-filter-pills::-webkit-scrollbar {
  display: none;
}

.news-filter-pill {
  padding: 7px 16px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #666666;
  font-family: var(--font-body, 'Inter', sans-serif);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.15s ease, background 0.15s ease;
}

.news-filter-pill:hover {
  color: #000000;
}

.news-filter-pill.active {
  background: #000000;
  color: #ffffff;
  font-weight: 600;
}

/* Featured Lead Story */
.news-lead-card {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 28px;
  padding: 18px;
  border: 1px solid #e5e7eb;
  border-radius: 20px;
  background: #ffffff;
  text-decoration: none;
  color: inherit;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

.news-lead-card:hover {
  transform: translateY(-2px);
  border-color: rgba(0, 102, 204, 0.28);
  box-shadow: 0 18px 40px -16px rgba(15, 34, 74, 0.14);
}

.news-lead-media {
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  aspect-ratio: 16 / 10;
  background: #f1f5f9;
}

.news-lead-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.45s ease;
}

.news-lead-card:hover .news-lead-media img {
  transform: scale(1.03);
}

.news-lead-tag {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 5px 12px;
  border-radius: 999px;
  background: #0066cc;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 4px 12px rgba(0, 102, 204, 0.3);
}

.news-lead-body {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 6px 8px 6px 0;
}

.news-meta-line {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: #64748b;
  margin-bottom: 10px;
}

.news-lead-title {
  margin: 0 0 12px;
  font-family: var(--font-heading, 'Be Vietnam Pro', sans-serif);
  font-size: clamp(22px, 2.3vw, 28px);
  font-weight: 700;
  line-height: 1.28;
  letter-spacing: -0.02em;
  color: #0f224a;
  text-wrap: balance;
}

.news-lead-excerpt {
  margin: 0 0 16px;
  color: #475569;
  font-size: 14.5px;
  line-height: 1.65;
}

.news-lead-points {
  margin: 0 0 20px;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.news-lead-points li {
  position: relative;
  padding-left: 18px;
  font-size: 13px;
  color: #334155;
  font-weight: 500;
}

.news-lead-points li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 7px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #0066cc;
}

.news-read-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  color: #0066cc;
}

/* Grid Articles */
.news-editorial-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.news-card-modern {
  display: flex;
  flex-direction: column;
  border: 1px solid #e5e7eb;
  border-radius: 16px;
  background: #ffffff;
  overflow: hidden;
  text-decoration: none;
  color: inherit;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.news-card-modern:hover {
  transform: translateY(-3px);
  border-color: rgba(0, 102, 204, 0.28);
  box-shadow: 0 14px 30px -14px rgba(15, 34, 74, 0.14);
}

.news-card-thumb {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #f1f5f9;
}

.news-card-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.4s ease;
}

.news-card-modern:hover .news-card-thumb img {
  transform: scale(1.04);
}

.news-card-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 16px 18px 18px;
}

.news-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.news-card-badge {
  padding: 3px 9px;
  border-radius: 999px;
  background: #eff6ff;
  color: #0066cc;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.news-card-date {
  font-size: 12px;
  color: #64748b;
  font-weight: 500;
}

.news-card-title {
  margin: 0 0 8px;
  font-family: var(--font-heading, 'Be Vietnam Pro', sans-serif);
  font-size: 16.5px;
  font-weight: 700;
  line-height: 1.38;
  color: #0f224a;
  text-wrap: balance;
}

.news-card-excerpt {
  margin: 0 0 16px;
  font-size: 13.5px;
  line-height: 1.58;
  color: #64748b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.news-card-footer {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
  color: #0066cc;
}

/* Empty State */
.news-empty-box {
  padding: 48px 24px;
  text-align: center;
  border: 1px dashed #cbd5e1;
  border-radius: 16px;
  background: #f8fafc;
}

.news-empty-box h3 {
  margin: 0 0 6px;
  font-size: 18px;
  color: #0f224a;
}

.news-empty-box p {
  margin: 0 0 18px;
  font-size: 14px;
  color: #64748b;
}

.news-reset-btn {
  height: 40px;
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  background: #0066cc;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 4px 14px rgba(0, 102, 204, 0.3);
}

@media (max-width: 960px) {
  .news-lead-card {
    grid-template-columns: 1fr;
    gap: 18px;
  }

  .news-lead-body {
    padding: 0 4px 4px;
  }

  .news-editorial-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .news-editorial-grid {
    grid-template-columns: 1fr;
  }
}
</style>
