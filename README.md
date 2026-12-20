# DXTechs Web Client

Ứng dụng web chính thức của **DXTechs** — nền tảng cung cấp phần mềm bản quyền, tư vấn triển khai giải pháp doanh nghiệp (ERP, MES, MRP, Cloud, AI), đào tạo AI, hệ thống CMS quản trị nội dung chuẩn SEO-AI và bảng điều khiển quản trị bán hàng. Xây dựng bằng **Vue 3** (`<script setup>`), **TypeScript 6**, **Vite 8**, **Vue Router 5** và **Pinia 4**, kết nối trực tiếp với backend ASP.NET Core 8 (`DxTech_server`).

## 1. Chạy dự án ở máy phát triển

```sh
npm install
npm run dev
```

Kiểm tra kiểu TypeScript (`vue-tsc -b`) và đóng gói production:

```sh
npm run build
npm run preview
```

Chạy đồng bộ cùng backend local (`DxTech_server`):

```sh
# Terminal 1 — trong repo server/
docker compose up -d postgres
dotnet run --project server/server.csproj --launch-profile http

# Terminal 2 — trong repo DXTechs/
npm run dev
curl http://localhost:5173/api/health      # -> Healthy (qua Vite proxy)
```

## 2. Kết nối API & Cơ chế xác thực

| Môi trường | `VITE_API_BASE_URL` | Luồng kết nối tới ASP.NET Core |
|---|---|---|
| `npm run dev` / `npm run preview` | `/api` (`.env`) | Vite proxy chuyển tiếp tới `API_PROXY_TARGET` trong `.env.development` (mặc định `http://localhost:5043`) — cùng origin |
| Production (`npm run build`) | `https://api.dxtechs.com/api` (`.env.production`) | Web tại `https://dxtechs.com` gọi sang subdomain API — bật CORS allowlist kèm `credentials: 'include'` |

- **Một cổng gọi API duy nhất (`src/api/client.ts`):** Tự động gắn Bearer access token từ bộ nhớ, chuẩn hóa lỗi RFC 7807 `ProblemDetails` thành `ApiError` (kèm `code` và `retryAfterSeconds`), tự gọi `/api/auth/refresh` qua cookie `HttpOnly` khi token hết hạn (`401`) và hỗ trợ đọc luồng SSE (`apiStream`).
- **Chiến lược dữ liệu nội dung (`src/stores/content.ts`):** Hiển thị tức thời bằng dữ liệu tĩnh dự phòng (`src/data/*`) rồi đồng bộ dữ liệu đã xuất bản từ `/api/content/*` — không bị màn hình trắng và giữ an toàn bởi rào chắn CI B32.
- **Tự phục hồi sau deploy (`src/router/index.ts`):** Mọi trang (trừ trang chủ) đều tách chunk lazy-load; khi release mới thay thế chunk cũ trên VPS, router tự động reload đúng URL hiện hành một lần duy nhất.

## 3. Cấu trúc thư mục chính

```text
DXTechs/
├── public/
│   ├── llms.txt                  # Bản đồ ngữ cảnh doanh nghiệp cho công cụ tìm kiếm AI (GEO/AEO)
│   ├── robots.txt                # Quy tắc thu thập dữ liệu & đường dẫn sitemap.xml
│   ├── images/                   # Tài nguyên ảnh tĩnh giao diện
│   └── products/                 # Minh họa SVG dự phòng theo danh mục sản phẩm
├── src/
│   ├── api/                      # Client HTTP/SSE & kiểu DTO: auth, catalog, orders, content, contentAdmin, admin, assistant
│   ├── admin/                    # Bảng điều khiển thương mại (/admin, role admin): tổng quan, đơn hàng, sản phẩm/giá, kho key, đối soát SePay, khách hàng, audit, xuất CSV/XLSX
│   ├── content-admin/            # Hệ thống CMS nội bộ (/quan-tri-noi-dung, role editor|admin):
│   │   ├── PostEditor.vue        #   Soạn/xem trước chia đôi, lưu nháp cục bộ, hẹn giờ đăng, ETag/If-Match chống ghi đè, lịch sử 50 phiên bản, lịch khóa học
│   │   ├── BlockEditor.vue       #   Soạn theo 8 loại khối JSON trắng hoặc chế độ "Viết nhanh" (không HTML, chống XSS từ gốc)
│   │   ├── BulkPublishDrawer.vue #   Nhập & xuất bản/hẹn giờ hàng loạt kèm chấm điểm SEO-AI (seoAi.ts)
│   │   ├── TopicsPanel.vue       #   Quản trị cây chủ đề phân cấp & TopicDrawer.vue
│   │   ├── MediaLibrary.vue      #   Tải ảnh kéo-thả (server kiểm magic bytes, xóa EXIF/GPS, khử trùng SHA-256)
│   │   └── LeadsPanel.vue        #   Hàng chờ xử lý đăng ký tư vấn & khóa học (tuân thủ NĐ 13/2023)
│   ├── components/
│   │   ├── ContentBlocks.vue     #   Bộ dựng khối nội dung công khai & ContentSpans.vue (không dùng v-html)
│   │   ├── assistant/            #   AssistantWidget.vue — khung chat AI streaming SSE, thẻ giá thật từ DB, nút chuyển nhân viên
│   │   ├── auth/                 #   LoginForm.vue, RegisterForm.vue
│   │   └── ...                   #   Header, Footer, ProductCard, CartDrawer, NewsEditorialFeed, cảnh 3D (TresJS/Three.js)
│   ├── composables/
│   │   └── useSeoHead.ts         #   Cập nhật động meta tags, canonical, OpenGraph và JSON-LD (Organization, TechArticle, FAQPage, BreadcrumbList)
│   ├── data/                     #   Dữ liệu dự phòng (fallback) khi chưa kết nối API
│   ├── layouts/MainLayout.vue    #   Khung trang công khai + nhúng AssistantWidget
│   ├── router/index.ts           #   Định tuyến, phân quyền giao diện (requiresAuth/requiresContent/requiresAdmin) & SEO meta
│   ├── stores/                   #   Pinia stores: auth.ts, shop.ts, orders.ts, content.ts
│   ├── views/                    #   Các màn hình trang chủ, giải pháp, phần mềm, chi tiết sản phẩm, giỏ hàng, thanh toán VietQR, đơn hàng, tin tức, tài nguyên, liên hệ, admin, CMS
│   └── style.css                 #   Hệ thống Design Tokens & CSS responsive
└── .github/workflows/ci-cd.yml   #   Kiểm tra rào chắn API B32, vue-tsc + vite build và phát hành atomic symlink lên VPS
```

## 4. Phân hệ chức năng chính

1. **Cửa hàng phần mềm & Thanh toán VietQR:** Duyệt/tìm kiếm sản phẩm không dấu, báo giá giỏ hàng từ server (`POST /api/cart/quote`), đặt đơn idempotent nhận mã chuyển khoản VietQR, tự động nhận license key (được giải mã riêng cho chủ đơn) khi SePay đối soát thành công.
2. **Giải pháp, Đào tạo & Nội dung SEO-AI:** Hệ thống URL 3 cấp `/giai-phap/:nhom/:trang/:hang-muc`, trang tin tức `/tin-tuc/:slug`, lịch khai giảng khóa học, form đăng ký tư vấn chống bot, sinh động JSON-LD (`TechArticle`, `FAQPage`) và `llms.txt`.
3. **CMS Quản trị nội dung (`/quan-tri-noi-dung`):** Dành cho `editor` và `admin` — soạn thảo theo khối hoặc viết nhanh, chấm điểm chuẩn SEO-AI thời gian thực, xuất bản hàng loạt, quản lý cây chủ đề, thư viện ảnh sạch EXIF và xử lý leads. Hướng dẫn chi tiết cho biên tập viên xem tại `../docs/content-admin-guide.md`.
4. **Quản trị bán hàng (`/admin`):** Dành riêng cho `admin` — biểu đồ doanh thu, xử lý đơn hàng, CRUD sản phẩm/gói bán, nhập kho license key, xử lý khoản thanh toán lệch, khóa/mở tài khoản, tra cứu nhật ký `Audit` và xuất báo cáo CSV/XLSX.
5. **Trợ lý AI (`AssistantWidget`):** Tự động bật theo cấu hình `GET /api/assistant/status`, nhận luồng trả lời SSE thời gian thực, hiển thị thẻ sản phẩm giá gốc từ DB, đánh giá 👍/👎 và chuyển ngữ cảnh sang form liên hệ tư vấn (`handoff`).
