# Product — DXTechs Platform

<!-- impeccable:product-schema 2 -->

## Platform

Web SPA (`https://dxtechs.com`) + Modular Monolith API (`https://api.dxtechs.com`)

## Users

1. **Khách hàng doanh nghiệp & cá nhân:** Tìm kiếm, mua phần mềm bản quyền nhận key tự động; tìm hiểu dịch vụ tư vấn triển khai (ERP, MES, MRP, Cloud, AI), xem lịch khai giảng khóa đào tạo AI, hỏi Trợ lý AI và gửi đăng ký tư vấn.
2. **Biên tập viên (`editor`):** Quản lý toàn bộ bài viết (6 loại nội dung), xuất bản chuẩn SEO-AI đơn lẻ hoặc hàng loạt, quản lý cây chủ đề, thư viện ảnh, lịch khai giảng và xử lý yêu cầu tư vấn tại `/quan-tri-noi-dung` (không truy cập được dữ liệu đơn hàng/thanh toán/kho key).
3. **Quản trị viên (`admin`):** Toàn quyền quản trị thương mại tại `/admin` (doanh thu, đơn hàng, CRUD sản phẩm & giá, nhập kho license key mã hóa, đối soát thanh toán SePay, khóa tài khoản, xem nhật ký Audit, theo dõi chi phí AI) và toàn quyền CMS tại `/quan-tri-noi-dung`.

## Product Purpose

DXTechs là nền tảng thương mại phần mềm bản quyền kết hợp cổng giải pháp chuyển đổi số, đào tạo AI doanh nghiệp và trợ lý tư vấn AI thời gian thực.

## Capabilities and Constraints

- **Frontend:** Vue 3 (`<script setup>`), TypeScript 6, Vite 8, Vue Router 5, Pinia 4; hỗ trợ hiển thị tức thời bằng dữ liệu dự phòng kết hợp đồng bộ API, sinh động JSON-LD (`Organization`, `TechArticle`, `FAQPage`) và `public/llms.txt`.
- **Backend:** ASP.NET Core 8, EF Core 8, PostgreSQL 15 với 8 module nghiệp vụ tách theo schema (`identity`, `catalog`, `inventory`, `sales`, `payments`, `content`, `assistant`, `audit`) và phân tách quyền DB (`dxtechs_owner` / `dxtechs_app`).
- **Xác thực & Phân quyền:** Access JWT ngắn hạn giữ trong bộ nhớ + Refresh token xoay vòng trong cookie `HttpOnly`; kiểm tra trạng thái active/role/security stamp trực tiếp từ DB cho các thao tác quản trị.
- **Thương mại & Kho key:** Giá luôn do server tính (`POST /api/cart/quote` và tạo đơn idempotent); hướng dẫn chuyển khoản VietQR; tự động đối soát qua webhook SePay và giao license key mã hóa AES-256-GCM cho chủ đơn.
- **CMS Nội dung (`Content`):** Lưu trữ dạng mảng khối JSON theo danh sách trắng (không lưu HTML tự do, chống XSS từ gốc); làm sạch metadata/EXIF ảnh bằng magic bytes; chống ghi đè bằng `ETag`/`If-Match` (`xmin`); hẹn giờ đăng không cần cron; lưu vết đồng ý dữ liệu cá nhân theo NĐ 13/2023 cho form Lead.
- **Trợ lý AI (`Assistant`):** Kết nối Messages API qua SSE streaming, giữ nguyên khối `thinking` (Preserved Thinking), gọi 6 read-only tools qua `Contracts/`, thẻ giá luôn dựng từ DB, có trần ngân sách USD theo ngày và bộ chấm tự động `EvalGrader`. Các tích hợp nhạy cảm (AI, Lead, Đặt hàng, Webhook) đều đóng an toàn mặc định cho tới khi cấu hình đầy đủ trên môi trường vận hành.
