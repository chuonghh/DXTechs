/**
 * Cấu hình bật/tắt lối vào đăng nhập & tài khoản khách hàng trên giao diện công khai.
 * - Mặc định `false`: ẩn toàn bộ nút Đăng nhập / Đăng ký / Tài khoản trên Header, Mobile Menu, Footer và Ô tìm kiếm,
 *   nhưng giữ nguyên 100% module Identity, Sales, Orders cùng các View/Store trong mã nguồn.
 * - Quản trị viên (`admin`) và Biên tập viên (`editor`) đăng nhập và làm việc qua cổng riêng `/dx-console`.
 */
export const SHOW_CUSTOMER_AUTH_UI = import.meta.env.VITE_CUSTOMER_AUTH_UI === 'true'

export const CONSOLE_BASE_PATH = '/dx-console'
