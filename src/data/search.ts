import { articles } from './articles'
import { SHOW_CUSTOMER_AUTH_UI } from '../config/features'
import { categories, products } from './products'
import {
  staticSolutionCategories as solutionCategories,
  solutionCategoryPath,
  solutionItemPath,
  solutionSubcategoryPath,
} from './solutions'

export interface SearchResult {
  id: string
  title: string
  description: string
  category: string
  path: string
  imageUrl?: string
  price?: number
  badge?: string
  kind: 'product' | 'page' | 'solution' | 'resource' | 'article'
}

const pageEntries: SearchResult[] = [
  { id: 'page-home', title: 'Trang chủ DXtechs', description: 'Nền tảng dịch vụ số minh bạch, phần mềm bản quyền và giải pháp công nghệ.', category: 'Trang', path: '/', kind: 'page' },
  // Tạm ẩn trang Giới thiệu khỏi kết quả tìm kiếm
  // { id: 'page-about', title: 'Giới thiệu DXtechs', description: 'Công ty, sứ mệnh, tầm nhìn và hành trình chuyển đổi số.', category: 'Trang', path: '/gioi-thieu', kind: 'page' },
  { id: 'page-services', title: 'Dịch vụ số', description: 'Danh mục phần mềm, cloud, hosting, tên miền, SSL, lưu trữ và sao lưu.', category: 'Danh mục', path: '/dich-vu', kind: 'page' },
  { id: 'page-software', title: 'Phần mềm bản quyền', description: 'Phần mềm văn phòng, thiết kế, bảo mật và lập trình.', category: 'Danh mục', path: '/phan-mem', kind: 'page' },
  { id: 'page-projects', title: 'Dự án tiêu biểu', description: 'Website, hệ thống quản trị vận hành, SEO và phân tích.', category: 'Trang', path: '/du-an', kind: 'page' },
  { id: 'page-news', title: 'Tin Tức', description: 'Tin tức công nghệ, xu hướng chuyển đổi số, bảo mật và kinh nghiệm triển khai.', category: 'Danh mục', path: '/tin-tuc', kind: 'page' },
  { id: 'page-contact', title: 'Liên hệ DXtechs', description: 'Tư vấn giải pháp, dịch vụ, hỗ trợ kỹ thuật và yêu cầu liên hệ.', category: 'Trang', path: '/lien-he', kind: 'page' },
  { id: 'page-policies', title: 'Chính sách & hỗ trợ', description: 'Mua hàng, gia hạn, đổi trả và hoàn tiền.', category: 'Trang', path: '/chinh-sach', kind: 'page' },
  { id: 'page-cart', title: 'Giỏ hàng', description: 'Xem, cập nhật hoặc xóa sản phẩm trong giỏ hàng.', category: 'Mua hàng', path: '/gio-hang', kind: 'page' },
  { id: 'page-checkout', title: 'Thanh toán mô phỏng', description: 'Xem lại đơn hàng và hoàn tất thanh toán demo.', category: 'Mua hàng', path: '/thanh-toan', kind: 'page' },
  { id: 'page-account', title: 'Tài khoản khách hàng', description: 'Thông tin tài khoản, giấy phép đã mua và hướng dẫn gia hạn.', category: 'Tài khoản', path: '/tai-khoan', kind: 'page' },
  { id: 'page-orders', title: 'Đơn hàng', description: 'Lịch sử đơn hàng và trạng thái cấp phép.', category: 'Tài khoản', path: '/don-hang', kind: 'page' },
  { id: 'page-login', title: 'Đăng nhập', description: 'Đăng nhập mô phỏng để xem tài khoản và đơn hàng.', category: 'Tài khoản', path: '/dang-nhap', kind: 'page' },
  { id: 'page-register', title: 'Đăng ký tài khoản', description: 'Tạo tài khoản khách hàng mô phỏng.', category: 'Tài khoản', path: '/dang-ky', kind: 'page' },
  { id: 'home-slide-1', title: 'Công nghệ tốt. Khởi đầu an tâm.', description: 'Phần mềm bản quyền và dịch vụ số thiết yếu, nguồn gốc rõ ràng, hỗ trợ tận tình.', category: 'Trang chủ', path: '/', kind: 'page' },
  { id: 'home-slide-2', title: 'Vận hành đồng bộ. Tăng trưởng vững vàng.', description: 'Hệ thống ERP, MES, MRP cho doanh nghiệp; phân tích quy trình, tích hợp theo nhu cầu và đồng hành triển khai.', category: 'Trang chủ · ERP · MES · MRP', path: '/giai-phap/tu-van-trien-khai', kind: 'solution' },
  { id: 'home-slide-3', title: 'AI đồng hành. Tự động hóa quy trình.', description: 'Ứng dụng AI thông minh cho doanh nghiệp, tự động hóa tương tác và nâng cao năng suất.', category: 'Trang chủ · AI', path: '/giai-phap/dao-tao/ai-co-ban', kind: 'solution' },
]

const categoryEntries: SearchResult[] = categories.map((category) => ({
  id: `category-${category.id}`,
  title: category.name,
  description: `${category.description} ${category.subcategories.join(' ')}`,
  category: 'Danh mục dịch vụ số',
  path: `/dich-vu?category=${category.id}`,
  kind: 'page',
}))

const productEntries: SearchResult[] = products.map((product) => ({
  id: `product-${product.id}`,
  title: product.name,
  description: `${product.description} ${product.categoryLabel} ${product.need} ${product.license} ${product.term} ${product.features.join(' ')}`,
  category: product.categoryLabel,
  path: `/san-pham/${product.slug}`,
  imageUrl: product.imageUrl,
  price: product.price,
  badge: product.badge,
  kind: 'product',
}))

const solutionEntries: SearchResult[] = solutionCategories.flatMap((category) => [
  {
    id: `solution-category-${category.name}`,
    title: category.name,
    description: `${category.description} ${category.subcategories.map((subcategory) => subcategory.name).join(' ')}`,
    category: 'Giải pháp',
    path: solutionCategoryPath(category),
    imageUrl: category.image,
    kind: 'solution' as const,
  },
  ...category.subcategories.flatMap((subcategory) => [
    {
      id: `solution-subcategory-${category.name}-${subcategory.name}`,
      title: subcategory.name,
      description: `${subcategory.description || ''} ${subcategory.highlights?.join(' ') || ''} ${subcategory.items.join(' ')}`,
      category: category.name,
      path: solutionSubcategoryPath(category, subcategory),
      imageUrl: category.image,
      kind: 'solution' as const,
    },
    ...subcategory.items.map((item) => ({
      id: `solution-item-${category.name}-${item}`,
      title: item.replace(/[.。]+$/, ''),
      description: `${subcategory.name} ${subcategory.description || ''} ${item}`,
      category: subcategory.name,
      path: solutionItemPath(category, subcategory, item),
      imageUrl: category.image,
      kind: 'solution' as const,
    })),
  ]),
])

const articleEntries: SearchResult[] = articles.map((article) => ({
  id: `article-${article.slug}`,
  title: article.title,
  description: `${article.excerpt} ${article.keyPoints.join(' ')} ${article.sections.map((section) => `${section.heading} ${section.paragraphs.join(' ')} ${section.bullets?.join(' ') || ''}`).join(' ')}`,
  category: 'Tin Tức',
  path: `/tin-tuc/${article.slug}`,
  imageUrl: article.imageUrl,
  kind: 'article',
}))

const additionalResources: SearchResult[] = [
  { id: 'project-portal', title: 'Cổng thông tin doanh nghiệp', description: 'Dự án website, UX/UI, thiết kế đa thiết bị và quản trị nội dung.', category: 'Dự án', path: '/du-an', kind: 'page' },
  { id: 'project-operations', title: 'Hệ thống quản trị vận hành', description: 'Dự án ERP, tự động hóa, mô hình hóa quy trình và kết nối dữ liệu.', category: 'Dự án', path: '/du-an', kind: 'page' },
  { id: 'project-digital', title: 'Tối ưu hiện diện số', description: 'Dự án SEO, phân tích, trải nghiệm website và đo lường hiệu quả.', category: 'Dự án', path: '/du-an', kind: 'page' },
]

const HIDDEN_CUSTOMER_AUTH_IDS = new Set(['page-account', 'page-orders', 'page-login', 'page-register'])

export const searchEntries: SearchResult[] = [
  ...pageEntries.filter((entry) => SHOW_CUSTOMER_AUTH_UI || !HIDDEN_CUSTOMER_AUTH_IDS.has(entry.id)),
  ...categoryEntries,
  ...solutionEntries,
  ...additionalResources,
  ...articleEntries,
  ...productEntries,
]

export function normalizeSearch(value: string) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').trim()
}

export function findSearchResults(query: string, limit = Number.POSITIVE_INFINITY) {
  const normalizedQuery = normalizeSearch(query)
  if (!normalizedQuery) return []

  const terms = normalizedQuery.split(/\s+/).filter(Boolean)

  return searchEntries
    .map((entry, index) => {
      const title = normalizeSearch(entry.title)
      const searchableText = normalizeSearch(`${entry.title} ${entry.description} ${entry.category}`)
      const matches = terms.every((term) => searchableText.includes(term))
      const score = title === normalizedQuery ? 4 : title.startsWith(normalizedQuery) ? 3 : title.includes(normalizedQuery) ? 2 : 1
      return { entry, index, matches, score }
    })
    .filter((result) => result.matches)
    .sort((first, second) => second.score - first.score || first.index - second.index)
    .slice(0, limit)
    .map(({ entry }) => entry)
}
