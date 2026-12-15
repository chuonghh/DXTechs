<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import LucianButton from '../components/LucianButton.vue'
import LucianSwitch from '../components/LucianSwitch.vue'
import LucianFaqAccordion from '../components/LucianFaqAccordion.vue'
import Contact3DScene from '../components/Contact3DScene.vue'
import PageIntro from '../components/PageIntro.vue'
import { useShopStore } from '../stores/shop.ts'

const shop = useShopStore()
const route = useRoute()
const sent = ref(false)
const isSubmitting = ref(false)

const requestedService = typeof route.query.service === 'string' ? route.query.service : ''
const requestedPackage = typeof route.query.package === 'string' ? route.query.package : ''
const requestedNote = typeof route.query.note === 'string' ? route.query.note : ''

// Time slot segmentation
const preferredTime = ref('morning')
const preferredTimeOptions = [
  { value: 'morning', label: 'Sáng (08:30 – 11:30)' },
  { value: 'afternoon', label: 'Chiều (14:00 – 17:30)' },
  { value: 'evening', label: 'Tối (19:30 – 21:00)' },
  { value: 'urgent', label: 'Khẩn cấp (Trong 15p)' },
]

// Remote support toggle
const needRemoteSupport = ref(false)
const ultraviewerId = ref('')

// Main headquarters (Đồng Nai)
const currentCampus = {
  name: 'Trụ sở chính DXTechs',
  building: 'Văn phòng DXTechs',
  address: '26, Hẻm 12, Tổ 35, KP 4B, P Trảng Dài, 76000',
  hotline: '0971 798 186',
  hours: 'Thứ Hai – Thứ Bảy: 08:00 – 21:00',
  facilities: 'Trung tâm Demo giải pháp đám mây, Phòng hội thảo 80 chỗ, Bãi đỗ xe ô tô miễn phí',
  mapUrl: 'https://maps.google.com/maps?q=Ph%C6%B0%E1%BB%9Dng%20Tr%E1%BA%A3ng%20D%C3%A0i,%20Bi%C3%AAn%20H%C3%B2a,%20%C4%90%E1%BB%93ng%20Nai&t=&z=15&ie=UTF8&iwloc=B&output=embed',
}

const form = reactive({
  name: '',
  email: '',
  phone: '',
  service: requestedService,
  message: requestedNote
    ? requestedNote
    : requestedService
      ? `Tôi quan tâm đến ${requestedService}${requestedPackage ? `, gói ${requestedPackage}` : ''}. Vui lòng tư vấn thêm.`
      : '',
})

const contactCards = [
  {
    role: 'TƯ VẤN DOANH NGHIỆP',
    name: 'Phòng Giải Pháp & Cấp Phép Doanh Nghiệp',
    description: 'Báo giá bản quyền số lượng lớn (Volume Licensing), chiết khấu B2B, tối ưu hạ tầng Cloud và tích hợp hệ thống.',
    contact: '0971 798 186',
    email: 'info@dxtech.com',
    iconType: 'building',
    tag: 'Báo giá nhanh 30p',
  },
  {
    role: 'HỖ TRỢ KỸ THUẬT',
    name: 'Trung Tâm Kỹ Thuật & Cấp Phép 24/7',
    description: 'Cài đặt và kích hoạt từ xa qua UltraViewer / AnyDesk, xử lý lỗi bản quyền, cam kết SLA phản hồi dưới 15 phút.',
    contact: '0971 798 186',
    email: 'info@dxtech.com',
    iconType: 'ai-tech',
    tag: 'Trực chiến 24/7',
  },
  {
    role: 'HẠ TẦNG CLOUD & BẢO MẬT',
    name: 'Đội Ngũ DevOps & An Toàn Thông Tin',
    description: 'Khởi tạo Cloud VPS NVMe, cấu hình chứng chỉ SSL doanh nghiệp, triển khai sao lưu thảm họa và phòng vệ DDoS.',
    contact: '0971 798 186',
    email: 'info@dxtech.com',
    iconType: 'shield',
    tag: 'Uptime 99.98%',
  },
]

const faqs = ref([
  {
    q: 'Thời gian cấp mã bản quyền phần mềm mất bao lâu?',
    a: 'Tại DXTechs, toàn bộ mã giấy phép phần mềm (Office, Windows, JetBrains, Antivirus...) được hệ thống tự động kích hoạt và gửi qua email cũng như lưu trong mục Tài khoản trong vòng 30 - 60 giây sau khi xác nhận thanh toán thành công.',
    open: true,
  },
  {
    q: 'DXTechs có xuất hóa đơn điện tử GTGT (VAT) không?',
    a: 'Có. 100% đơn hàng phần mềm và giải pháp số tại DXTechs đều được hỗ trợ xuất hóa đơn điện tử VAT hợp pháp theo quy định của Tổng cục Thuế. Bạn chỉ cần tích chọn "Yêu cầu hóa đơn VAT" khi thanh toán hoặc cung cấp mã số thuế cho chuyên viên hỗ trợ.',
    open: false,
  },
  {
    q: 'Tôi có được nhân viên hỗ trợ cài đặt từ xa qua UltraViewer không?',
    a: 'Chắc chắn. Đội ngũ kỹ sư DXTechs luôn sẵn sàng hỗ trợ cài đặt, cấu hình và kích hoạt bản quyền qua UltraViewer hoặc AnyDesk hoàn toàn miễn phí, đảm bảo phần mềm hoạt động ổn định trên thiết bị của bạn.',
    open: false,
  },
  {
    q: 'Chính sách bảo hành và đổi trả bản quyền thế nào?',
    a: 'Chúng tôi cam kết bảo hành trọn đời theo thời hạn của gói sản phẩm. Nếu key bản quyền gặp bất kỳ sự cố kỹ thuật nào từ hệ thống máy chủ kích hoạt, bạn sẽ được đổi mã mới hoặc hoàn tiền 100% trong vòng 24 giờ làm việc.',
    open: false,
  },
  {
    q: 'Doanh nghiệp có nhu cầu mua số lượng lớn hoặc hợp đồng riêng được chiết khấu ra sao?',
    a: 'Đối với khách hàng doanh nghiệp, trường học và đại lý, DXTechs áp dụng chính sách chiết khấu khối lượng linh hoạt từ 10% đến 35%, đồng thời hỗ trợ hợp đồng mua sắm trọn gói, thanh toán công nợ 30 ngày và xuất hóa đơn theo kỳ kế toán.',
    open: false,
  },
])

function submitRequest() {
  isSubmitting.value = true
  setTimeout(() => {
    isSubmitting.value = false
    sent.value = true
    shop.notify(`Cảm ơn ${form.name}, yêu cầu tư vấn đã được tiếp nhận thành công!`)
  }, 400)
}

function resetForm() {
  sent.value = false
  form.name = ''
  form.email = ''
  form.phone = ''
  form.service = ''
  form.message = ''
  ultraviewerId.value = ''
  needRemoteSupport.value = false
}
</script>

<template>
  <div class="content-wrap contact-view">
    <PageIntro
      eyebrow="ĐỒNG HÀNH 24/7 CHUYÊN NGHIỆP"
      title="Kết nối cùng chuyên gia DXTechs"
      description="Chúng tôi luôn sẵn sàng lắng nghe bài toán công nghệ của bạn. Chọn hình thức liên hệ, đặt lịch tư vấn hoặc nhận hỗ trợ kỹ thuật UltraViewer tức thì."
    />

    <!-- 2. Main Contact Hero Split Layout (Matches Reference Mockup) -->
    <section class="contact-hero-split" aria-label="Kết nối với DXTechs">
      <div class="contact-layout">
        <!-- Left: Visual Showcase + 3-Column Contact Mini Bento -->
        <aside class="contact-visual-showcase">
          <div class="contact-showcase-top">
            <h2 class="contact-showcase-title">
              Trao đổi bài toán <span class="contact-title-accent">phần mềm và hạ tầng doanh nghiệp</span>
            </h2>

            <p class="contact-showcase-desc">
              Đội ngũ DXTechs luôn sẵn sàng lắng nghe, tư vấn và đồng hành cùng bạn trong hành trình chuyển đổi số.
            </p>
          </div>

          <!-- Center Interactive 3D Animated Model -->
          <div class="contact-illustration-wrap">
            <Contact3DScene />
          </div>

          <!-- Bottom 3-Column Compact Contact Card -->
          <div class="contact-mini-bento">
            <a href="tel:0971798186" class="mini-bento-item">
              <span class="mini-bento-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
              </span>
              <span class="mini-bento-label">Hotline 24/7</span>
              <strong class="mini-bento-value">0971 798 186</strong>
            </a>

            <a href="mailto:info@dxtech.com" class="mini-bento-item">
              <span class="mini-bento-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect width="20" height="16" x="2" y="4" rx="2"/>
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                </svg>
              </span>
              <span class="mini-bento-label">Email hỗ trợ</span>
              <strong class="mini-bento-value">info@dxtech.com</strong>
            </a>

            <div class="mini-bento-item">
              <span class="mini-bento-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
              </span>
              <span class="mini-bento-label">Địa chỉ</span>
              <strong class="mini-bento-value is-addr">26, Hẻm 12, Tổ 35, KP 4B, P Trảng Dài, Đồng Nai, 76000</strong>
            </div>
          </div>
        </aside>

        <!-- Right: Elevated Form Panel -->
        <section class="contact-form-panel">
          <div v-if="sent" class="form-success-card" role="status">
            <div class="success-ring-icon" aria-hidden="true">✓</div>
            <span class="eyebrow">YÊU CẦU ĐÃ ĐƯỢC TIẾP NHẬN</span>
            <h2>Cảm ơn bạn đã liên hệ DXTechs!</h2>
            <p>
              Chuyên viên giải pháp đã nhận thông tin từ <strong>{{ form.name }}</strong>. Chúng tôi sẽ chủ động liên hệ qua số điện thoại <strong>{{ form.phone }}</strong> hoặc email <strong>{{ form.email }}</strong> theo đúng khung giờ bạn đã chọn.
            </p>

            <div class="success-detail-box">
              <div><span>Dịch vụ quan tâm:</span> <strong>{{ form.service || 'Tư vấn tổng thể' }}</strong></div>
              <div><span>Khung giờ ưu tiên:</span> <strong>{{ preferredTimeOptions.find(o => o.value === preferredTime)?.label }}</strong></div>
              <div v-if="needRemoteSupport && ultraviewerId"><span>ID UltraViewer:</span> <code>{{ ultraviewerId }}</code></div>
            </div>

            <div class="success-actions">
              <LucianButton variant="primary" @click="resetForm">
                Gửi thêm yêu cầu khác
              </LucianButton>
              <RouterLink to="/" class="button button-outline">
                Về trang chủ
              </RouterLink>
            </div>
          </div>

          <form v-else class="stacked-form contact-form-3d" @submit.prevent="submitRequest">
            <div class="form-header-with-icon">
              <span class="form-header-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                  <line x1="8" y1="9" x2="16" y2="9"/>
                  <line x1="8" y1="13" x2="13" y2="13"/>
                </svg>
              </span>
              <div>
                <h2>Gửi yêu cầu giải pháp &amp; Báo giá</h2>
                <p>Điền thông tin bên dưới để chuyên viên tư vấn giải pháp phù hợp và báo giá chi tiết nhất.</p>
              </div>
            </div>

            <!-- Service Input -->
            <label class="form-field">
              <span class="field-label">Dịch vụ hoặc giải pháp bạn quan tâm <span class="required-star">*</span></span>
              <div class="input-icon-wrap">
                <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
                <input
                  v-model.trim="form.service"
                  type="text"
                  class="form-input-enhanced has-icon"
                  required
                  minlength="2"
                  placeholder="Ví dụ: Hệ thống ERP, Cloud VPS, Microsoft 365..."
                />
              </div>
            </label>

            <!-- Name & Email Grid -->
            <div class="form-grid-two">
              <label class="form-field">
                <span class="field-label">Họ và tên người đại diện <span class="required-star">*</span></span>
                <div class="input-icon-wrap">
                  <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="8" r="4"/>
                    <path d="M5 20a7 7 0 0 1 14 0"/>
                  </svg>
                  <input
                    v-model="form.name"
                    class="form-input-enhanced has-icon"
                    required
                    minlength="2"
                    placeholder="Ví dụ: Nguyễn Văn An"
                  />
                </div>
              </label>
              <label class="form-field">
                <span class="field-label">Địa chỉ email nhận báo giá <span class="required-star">*</span></span>
                <div class="input-icon-wrap">
                  <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect width="20" height="16" x="2" y="4" rx="2"/>
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                  </svg>
                  <input
                    v-model="form.email"
                    class="form-input-enhanced has-icon"
                    required
                    type="email"
                    placeholder="an.nguyen@congty.com"
                  />
                </div>
              </label>
            </div>

            <!-- Phone & Time Slot -->
            <div class="form-grid-two">
              <label class="form-field">
                <span class="field-label">Số điện thoại liên hệ <span class="required-star">*</span></span>
                <div class="input-icon-wrap">
                  <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                  </svg>
                  <input
                    v-model="form.phone"
                    class="form-input-enhanced has-icon"
                    required
                    type="tel"
                    autocomplete="tel"
                    inputmode="tel"
                    pattern="[0-9+\s-]{9,16}"
                    placeholder="Ví dụ: 0971 798 186"
                  />
                </div>
              </label>
              <div class="form-field">
                <span class="field-label">Khung giờ tiếp nhận cuộc gọi thuận tiện</span>
                <div class="input-icon-wrap">
                  <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect width="18" height="18" x="3" y="4" rx="2" ry="2"/>
                    <line x1="16" y1="2" x2="16" y2="6"/>
                    <line x1="8" y1="2" x2="8" y2="6"/>
                    <line x1="3" y1="10" x2="21" y2="10"/>
                  </svg>
                  <select v-model="preferredTime" class="form-select-enhanced has-icon">
                    <option v-for="opt in preferredTimeOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Remote Support Option -->
            <div class="form-remote-box">
              <div class="remote-toggle-row">
                <LucianSwitch
                  v-model="needRemoteSupport"
                  label="Cần kỹ sư UltraViewer hỗ trợ kích hoạt trực tiếp"
                  subtext-on="Đang bật — Kỹ sư sẵn sàng kết nối hỗ trợ từ xa"
                  subtext-off="Tắt — Bạn chỉ cần nhận mã bản quyền và tài liệu hướng dẫn"
                />
              </div>
              <div v-if="needRemoteSupport" class="remote-id-field">
                <label class="form-field">
                  <span class="field-label">ID UltraViewer hoặc AnyDesk (Tùy chọn)</span>
                  <input
                    v-model="ultraviewerId"
                    class="form-input-enhanced"
                    placeholder="Ví dụ: 45 123 789 (Mật khẩu cung cấp trực tiếp qua điện thoại)"
                  />
                </label>
                <small class="remote-security-note">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -1px; margin-right: 4px;">
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                  DXTechs không bao giờ yêu cầu mật khẩu UltraViewer qua biểu mẫu web để bảo đảm an toàn dữ liệu của bạn.
                </small>
              </div>
            </div>

            <!-- Message -->
            <label class="form-field">
              <span class="field-label">Mô tả chi tiết mục tiêu / Số lượng bản quyền / Vấn đề cần xử lý <span class="required-star">*</span></span>
              <div class="input-icon-wrap is-textarea">
                <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 20h9"/>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                </svg>
                <textarea
                  v-model="form.message"
                  class="form-textarea-enhanced has-icon"
                  required
                  minlength="10"
                  rows="3"
                  placeholder="Chia sẻ rõ bài toán của bạn để chuyên viên chuẩn bị giải pháp và báo giá cụ thể..."
                ></textarea>
              </div>
            </label>

            <!-- Submit Button -->
            <div class="form-submit-row">
              <button
                type="submit"
                :disabled="isSubmitting"
                class="contact-pill-submit-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="22" y1="2" x2="11" y2="13"/>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
                <span>{{ isSubmitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu tư vấn miễn phí' }}</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            <div class="form-guarantee-note">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                <path d="m9 12 2 2 4-4"/>
              </svg>
              <span>Cam kết bảo mật: Thông tin của bạn được mã hóa và bảo mật theo tiêu chuẩn ISO/IEC 27001, không chia sẻ với bên thứ ba.</span>
            </div>
          </form>
        </section>
      </div>
    </section>

    <!-- 3. Specialized Departments Section -->
    <section class="contact-team-section" aria-labelledby="team-heading">
      <div class="section-heading">
        <div>
          <span class="eyebrow">ĐỘI NGŨ CHUYÊN GIA TRỰC TIẾP</span>
          <h2 id="team-heading">Kết nối đúng bộ phận phụ trách</h2>
          <p>Mỗi bộ phận tại DXTechs chuyên trách một mảng nghiệp vụ chuyên sâu nhằm đem lại giải pháp chuẩn xác và tiết kiệm nhất cho bạn.</p>
        </div>
      </div>
      <div class="contact-team-grid">
        <article v-for="(card, index) in contactCards" :key="card.role" class="contact-team-card-3d">
          <div class="team-card-top">
            <span class="team-icon-avatar" aria-hidden="true">
              <svg v-if="card.iconType === 'ai-tech'" class="text-cyan-400 animate-pulse icon-ai-glow" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
              </svg>
              <svg v-else-if="card.iconType === 'shield'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                <path d="m9 12 2 2 4-4"/>
              </svg>
              <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/>
                <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/>
                <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>
                <path d="M10 6h4"/>
                <path d="M10 10h4"/>
                <path d="M10 14h4"/>
                <path d="M10 18h4"/>
              </svg>
            </span>
            <span class="team-tag" :class="{ 'ai-badge text-cyan-400': card.iconType === 'ai-tech' }">{{ card.tag }}</span>
          </div>
          <span class="contact-team-index">0{{ index + 1 }}</span>
          <span class="team-role-label">{{ card.role }}</span>
          <h3>{{ card.name }}</h3>
          <p>{{ card.description }}</p>
          <div class="team-contact-actions">
            <div class="team-contact-badge">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: inline-block; vertical-align: -1px; margin-right: 4px;">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
              </svg>
              <strong>{{ card.contact }}</strong>
            </div>
            <a :href="`mailto:${card.email}`" class="team-email-link">
              {{ card.email }} <span>↗</span>
            </a>
          </div>
        </article>
      </div>
    </section>

    <!-- 4. Headquarters & Map Section -->
    <section class="contact-map-section" aria-labelledby="map-heading">
      <div class="section-heading">
        <div>
          <span class="eyebrow">VĂN PHÒNG &amp; TRUNG TÂM KỸ THUẬT</span>
          <h2 id="map-heading">Trụ sở chính DXTechs</h2>
          <p class="contact-map-caption">Tọa lạc tại khu vực Phường Trảng Dài, Đồng Nai.</p>
        </div>
      </div>

      <!-- Campus Details Card + Interactive Map -->
      <div class="campus-showcase-grid">
        <div class="campus-info-card">
          <span class="campus-kicker">VĂN PHÒNG ĐƯỢC CHỌN</span>
          <h3>{{ currentCampus.name }}</h3>
          <p class="campus-bldg"><strong>{{ currentCampus.building }}</strong></p>
          <p class="campus-address">{{ currentCampus.address }}</p>

          <div class="campus-features-list">
            <div class="campus-feature-item">
              <span class="feature-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                </svg>
              </span>
              <div>
                <strong>Thời gian làm việc:</strong>
                <p>{{ currentCampus.hours }}</p>
              </div>
            </div>
            <div class="campus-feature-item">
              <span class="feature-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
              </span>
              <div>
                <strong>Đường dây nóng:</strong>
                <p>{{ currentCampus.hotline }}</p>
              </div>
            </div>
            <div class="campus-feature-item">
              <span class="feature-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/>
                  <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/>
                  <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>
                  <path d="M10 6h4"/>
                  <path d="M10 10h4"/>
                  <path d="M10 14h4"/>
                  <path d="M10 18h4"/>
                </svg>
              </span>
              <div>
                <strong>Tiện ích tiếp đón:</strong>
                <p>{{ currentCampus.facilities }}</p>
              </div>
            </div>
          </div>

          <div class="campus-directions-action">
            <a
              class="button button-outline button-wide"
              :href="`https://maps.google.com/?q=${encodeURIComponent('26, Hẻm 12, Tổ 35, KP 4B, Phường Trảng Dài, Biên Hòa, Đồng Nai 76000')}`"
              target="_blank"
              rel="noopener noreferrer"
            >
              Chỉ đường qua Google Maps <span>↗</span>
            </a>
          </div>
        </div>

        <div class="campus-map-wrapper">
          <div class="map-pin-badge">
            <span class="map-pin-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
            </span>
            <div class="map-pin-copy">
              <strong>{{ currentCampus.name }}</strong>
              <span>{{ currentCampus.address }}</span>
            </div>
          </div>
          <iframe
            class="contact-map-iframe"
            :title="`Bản đồ ${currentCampus.name}`"
            :src="currentCampus.mapUrl"
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            allowfullscreen
          ></iframe>
        </div>
      </div>
    </section>

    <!-- 5. FAQ Accordion Section -->
    <section class="contact-faq-section" aria-labelledby="faq-heading">
      <div class="section-heading">
        <div>
          <span class="eyebrow">HỎI ĐÁP &amp; CHÍNH SÁCH</span>
          <h2 id="faq-heading">Giải đáp nhanh các thắc mắc phổ biến</h2>
          <p>Mọi thông tin bạn cần về bản quyền chính hãng, hóa đơn GTGT và chính sách hỗ trợ kỹ thuật.</p>
        </div>
      </div>

      <!-- Lucian UX/UI Prompt #044: FAQ accordion with plus-to-minus physics & smooth grid unfolding -->
      <LucianFaqAccordion :items="faqs" :default-open-index="0" />
    </section>
  </div>
</template>
