import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '../layouts/MainLayout.vue'
import HomeView from '../views/HomeView.vue'
import { useAuthStore } from '../stores/auth'
import { applySeoHead } from '../composables/useSeoHead'
import { CONSOLE_BASE_PATH, SHOW_CUSTOMER_AUTH_UI } from '../config/features'

// Trang chủ tải ngay; các trang còn lại tách thành chunk riêng và chỉ tải khi người dùng mở,
// để lần tải đầu không phải kéo toàn bộ ứng dụng (Admin, Checkout, Account... rất lớn).
const CatalogView = () => import('../views/CatalogView.vue')
const ProductView = () => import('../views/ProductView.vue')
const CartView = () => import('../views/CartView.vue')
const CheckoutView = () => import('../views/CheckoutView.vue')
const AuthView = () => import('../views/AuthView.vue')
const AccountView = () => import('../views/AccountView.vue')
const AdminView = () => import('../views/AdminView.vue')
const ContentAdminView = () => import('../views/ContentAdminView.vue')
const DxConsoleLoginView = () => import('../views/DxConsoleLoginView.vue')
const DxConsoleLayout = () => import('../layouts/DxConsoleLayout.vue')
const OrderView = () => import('../views/OrderView.vue')
const AboutView = () => import('../views/AboutView.vue')
const InfoView = () => import('../views/InfoView.vue')
const ContactView = () => import('../views/ContactView.vue')
const SolutionView = () => import('../views/SolutionView.vue')
const ResourceView = () => import('../views/ResourceView.vue')
const SearchView = () => import('../views/SearchView.vue')

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, from, savedPosition) => {
    if (savedPosition) return savedPosition
    if (to.path === from.path) return false
    if ((to.name === 'login' || to.name === 'register') && (from.name === 'login' || from.name === 'register')) {
      return false
    }
    return { top: 0, behavior: 'smooth' }
  },
  routes: [
    {
      path: `${CONSOLE_BASE_PATH}/login`,
      name: 'console-login',
      component: DxConsoleLoginView,
      meta: { consoleLogin: true },
    },
    {
      path: CONSOLE_BASE_PATH,
      component: DxConsoleLayout,
      children: [
        { path: '', redirect: `${CONSOLE_BASE_PATH}/content` },
        {
          path: 'content',
          name: 'content-admin',
          component: ContentAdminView,
          meta: { requiresContent: true },
        },
        {
          path: 'system',
          name: 'admin',
          component: AdminView,
          meta: { requiresAdmin: true },
        },
      ],
    },
    {
      path: '/admin',
      redirect: (to) => ({ path: `${CONSOLE_BASE_PATH}/system`, query: to.query }),
    },
    {
      path: '/quan-tri-noi-dung',
      redirect: (to) => ({ path: `${CONSOLE_BASE_PATH}/content`, query: to.query }),
    },
    {
      path: '/',
      component: MainLayout,
      children: [
        { path: '', name: 'home', component: HomeView },
        { path: 'store', redirect: '/' },
        { path: 'giai-phap/:categorySlug/:subcategorySlug?/:itemSlug?', name: 'solution', component: SolutionView },
        { path: 'dich-vu', name: 'services', component: CatalogView },
        { path: 'phan-mem', name: 'software', component: CatalogView },
        { path: 'tim-kiem', name: 'search', component: SearchView },
        { path: 'san-pham/:slug', name: 'product', component: ProductView },
        { path: 'du-an', name: 'projects', component: InfoView },
        { path: 'bang-gia', redirect: '/du-an' },
        { path: 'gio-hang', name: 'cart', component: CartView },
        { path: 'thanh-toan', name: 'checkout', component: CheckoutView, meta: { requiresAuth: true } },
        { path: 'dang-nhap', name: 'login', component: AuthView, meta: { guestOnly: true } },
        { path: 'dang-ky', name: 'register', component: AuthView, meta: { guestOnly: true } },
        { path: 'tai-khoan', name: 'account', component: AccountView, meta: { requiresAuth: true } },
        { path: 'don-hang', name: 'orders', component: AccountView, meta: { requiresAuth: true } },
        { path: 'don-hang/:code', name: 'order', component: OrderView, meta: { requiresAuth: true } },
        { path: 'gioi-thieu', name: 'about', component: AboutView },
        { path: 'chinh-sach', name: 'policies', component: InfoView },
        { path: 'tin-tuc/:slug?', name: 'news', component: InfoView },
        { path: 'tai-nguyen', redirect: '/tin-tuc' },
        { path: 'tai-nguyen/goc-nhin/tin-tuc', redirect: '/tin-tuc' },
        { path: 'tai-nguyen/:section/:topic?', name: 'resources', component: ResourceView },
        { path: 'lien-he', name: 'contact', component: ContactView },
        { path: ':pathMatch(.*)*', name: 'not-found', component: InfoView },
      ],
    },
  ],
})

// Route guard (ADR-012 §5): chỉ để giao diện đúng — quyền thật do server kiểm tra (API admin trả 403 với customer).
// Chờ khôi phục phiên từ cookie (lần đầu mở trang) rồi mới quyết định, tránh đá người đã đăng nhập về trang login.
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()

  // Cổng quản trị riêng /dx-console: chỉ dành cho admin & editor.
  if (to.meta.consoleLogin) {
    if (auth.canManageContent) return { path: `${CONSOLE_BASE_PATH}/content` }
    return true
  }
  if (to.path.startsWith(CONSOLE_BASE_PATH)) {
    if (!auth.isAuthenticated || !auth.canManageContent) {
      return { name: 'console-login', query: { redirect: to.fullPath } }
    }
    if (to.meta.requiresAdmin && !auth.isAdmin) {
      return { path: `${CONSOLE_BASE_PATH}/content` }
    }
    return true
  }

  // Khi ẩn đăng nhập khách trên giao diện công khai: chặn mở trực tiếp /dang-nhap, /dang-ky, /tai-khoan, /don-hang.
  if (!SHOW_CUSTOMER_AUTH_UI && (to.meta.guestOnly || to.meta.requiresAuth)) {
    return { path: '/' }
  }

  if ((to.meta.requiresAuth || to.meta.requiresAdmin || to.meta.requiresContent) && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return { name: 'account', query: { denied: 'admin' } }
  }
  if (to.meta.requiresContent && !auth.canManageContent) {
    return { name: 'account', query: { denied: 'content' } }
  }
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: 'account' }
  }
  return true
})

// Sau mỗi lần deploy, release cũ trên VPS bị thay bằng release mới nên các chunk cũ không còn.
// Tab đang mở từ trước sẽ lỗi khi mở một trang chưa từng tải → tải lại đúng trang đó để nhận
// bản mới. Chỉ thử một lần (đánh dấu trong sessionStorage) để không lặp vô hạn nếu server lỗi thật.
const CHUNK_RELOAD_KEY = 'dxtechs:chunk-reload'
const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

router.onError((error, to) => {
  const message = error instanceof Error ? error.message : String(error)
  if (!CHUNK_ERROR_PATTERN.test(message)) return
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY)) return
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
  } catch {
    // sessionStorage bị chặn: vẫn tải lại một lần
  }
  window.location.assign(to.fullPath)
})

router.afterEach((to) => {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // bỏ qua
  }
  const routeMetaMap: Record<string, { title: string; description: string; noindex?: boolean }> = {
    home: {
      title: 'DXTechs — Giải Pháp Số, ERP, MES & AI Doanh Nghiệp',
      description: 'DXTechs tư vấn triển khai ERP, MES, MRP, phát triển phần mềm may đo, tự động hóa AI và hạ tầng Cloud cho doanh nghiệp Việt Nam.',
    },
    contact: {
      title: 'Liên hệ tư vấn giải pháp & Báo giá',
      description: 'Kết nối với chuyên gia DXTechs để được tư vấn lộ trình chuyển đổi số, phần mềm quản trị ERP/MES và ứng dụng AI.',
    },
    services: {
      title: 'Dịch vụ công nghệ & Hạ tầng số',
      description: 'Danh mục dịch vụ số, điện toán đám mây, bảo mật và phát triển ứng dụng doanh nghiệp.',
    },
    software: {
      title: 'Phần mềm bản quyền chính hãng',
      description: 'Giải pháp phần mềm bản quyền đầy đủ hóa đơn VAT và hỗ trợ triển khai tại DXTechs.',
    },
    admin: { title: 'DX-Console — Quản trị hệ thống', description: 'Bảng điều khiển quản trị DXTechs.', noindex: true },
    'content-admin': { title: 'DX-Console — Quản trị nội dung & AI', description: 'Trình biên tập, kiểm duyệt AI và xuất bản nội dung DXTechs.', noindex: true },
    'console-login': { title: 'Đăng nhập DX-Console', description: 'Cổng đăng nhập quản trị nội bộ DXTechs.', noindex: true },
    account: { title: 'Tài khoản khách hàng', description: 'Quản lý tài khoản và đơn hàng DXTechs.', noindex: true },
    orders: { title: 'Đơn hàng', description: 'Lịch sử đơn hàng DXTechs.', noindex: true },
    cart: { title: 'Giỏ hàng', description: 'Giỏ hàng DXTechs.', noindex: true },
    checkout: { title: 'Thanh toán', description: 'Thanh toán đơn hàng DXTechs.', noindex: true },
  }
  const name = String(to.name || '')
  if (name === 'news' || name === 'projects' || name === 'policies') return
  const meta = routeMetaMap[name]
  if (meta) {
    applySeoHead({ title: meta.title, description: meta.description, path: to.path, noindex: meta.noindex })
  } else {
    applySeoHead({
      title: 'DXTechs — Giải Pháp Số & Công Nghệ Toàn Diện',
      description: 'DXTechs đồng hành cùng doanh nghiệp triển khai phần mềm may đo, ERP, MES, MRP, tự động hóa AI và hạ tầng số.',
      path: to.path,
    })
  }
})

export default router
