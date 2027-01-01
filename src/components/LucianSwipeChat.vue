<script setup lang="ts">
interface Props {
  botName?: string
  botSubtitle?: string
}

withDefaults(defineProps<Props>(), {
  botName: 'Hỗ trợ DXTechs',
  botSubtitle: 'Liên hệ trực tiếp qua Zalo & Facebook',
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'action', action: { label?: string; copy?: string; to?: string }): void
}>()

const ZALO_PHONE = '0971 798 186'
const ZALO_URL = 'https://zalo.me/0971798186'
const FACEBOOK_URL = 'https://facebook.com'

function copyZaloPhone() {
  emit('action', { label: 'Sao chép số Zalo', copy: '0971798186' })
}
</script>

<template>
  <div class="dx-chat-card" role="dialog" aria-label="Hỗ trợ trực tuyến DXTechs">
    <!-- Header -->
    <div class="dx-chat-head">
      <div class="dx-chat-avatar" aria-hidden="true">
        <!-- Phosphor Light style AI Chat Icon -->
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/>
          <path d="M12 7.8l.95 2.25 2.25.95-2.25.95L12 14.2l-.95-2.25L8.8 11l2.25-.95L12 7.8Z"/>
        </svg>
        <span class="dx-chat-online" aria-hidden="true"></span>
      </div>
      <div class="dx-chat-meta">
        <strong>{{ botName }}</strong>
        <small>{{ botSubtitle }}</small>
      </div>
      <button class="dx-chat-close" type="button" aria-label="Đóng hộp thoại" @click="$emit('close')">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 6 6 18"/>
          <path d="m6 6 12 12"/>
        </svg>
      </button>
    </div>

    <!-- Body -->
    <div class="dx-chat-body">
      <div class="dx-chat-welcome">
        <p>
          Xin chào! Để được tư vấn giải pháp, báo giá và hỗ trợ kỹ thuật nhanh nhất, vui lòng nhắn tin trực tiếp qua
          <strong>Zalo ({{ ZALO_PHONE }})</strong> hoặc <strong>Facebook</strong> của DXTechs.
        </p>
      </div>

      <div class="dx-chat-channels">
        <!-- Zalo Direct -->
        <a :href="ZALO_URL" target="_blank" rel="noopener" class="dx-channel-card dx-channel-zalo">
          <span class="dx-channel-icon dx-icon-zalo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <rect width="24" height="24" rx="7" fill="#0068FF"/>
              <text x="12" y="15.5" text-anchor="middle" font-family="'Inter', sans-serif" font-size="7.5" font-weight="800" fill="#FFFFFF">Zalo</text>
            </svg>
          </span>
          <span class="dx-channel-copy">
            <b>Nhắn tin qua Zalo</b>
            <small>{{ ZALO_PHONE }} · Phản hồi nhanh</small>
          </span>
          <span class="dx-channel-arrow" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M7 17 17 7"/>
              <path d="M7 7h10v10"/>
            </svg>
          </span>
        </a>

        <!-- Facebook Direct -->
        <a :href="FACEBOOK_URL" target="_blank" rel="noopener" class="dx-channel-card dx-channel-fb">
          <span class="dx-channel-icon dx-icon-fb" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <rect width="24" height="24" rx="7" fill="#1877F2"/>
              <path d="M15.2 12.8h-2.1v6.2h-2.6v-6.2H9.2v-2.2h1.3V9.3c0-1.6.9-2.8 2.9-2.8h2v2.2h-1.3c-.7 0-1 .4-1 1v.9h2.3l-.2 2.2Z" fill="#FFFFFF"/>
            </svg>
          </span>
          <span class="dx-channel-copy">
            <b>Nhắn tin qua Facebook</b>
            <small>Fanpage DXTechs · Inbox trực tiếp</small>
          </span>
          <span class="dx-channel-arrow" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M7 17 17 7"/>
              <path d="M7 7h10v10"/>
            </svg>
          </span>
        </a>
      </div>

      <!-- Quick utility bar -->
      <div class="dx-chat-foot">
        <a href="tel:0971798186" class="dx-foot-link">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92Z"/>
          </svg>
          <span>Gọi {{ ZALO_PHONE }}</span>
        </a>
        <button type="button" class="dx-foot-copy" @click="copyZaloPhone">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect width="14" height="14" x="8" y="8" rx="2"/>
            <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
          </svg>
          <span>Sao chép SĐT Zalo</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dx-chat-card {
  width: min(340px, calc(100vw - 24px));
  background: #ffffff;
  border: 1px solid rgba(7, 14, 36, 0.1);
  border-radius: 20px;
  box-shadow: 0 20px 48px -12px rgba(7, 14, 36, 0.18), 0 4px 14px rgba(0, 98, 255, 0.08);
  overflow: hidden;
  font-family: var(--font-body, 'Inter', -apple-system, sans-serif);
  color: #070e24;
}

.dx-chat-head {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 16px;
  background: #070e24;
  color: #ffffff;
}

.dx-chat-avatar {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: rgba(0, 98, 255, 0.24);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dx-chat-online {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #22c55e;
  border: 2px solid #070e24;
}

.dx-chat-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.dx-chat-meta strong {
  font-family: var(--font-heading, 'Be Vietnam Pro', sans-serif);
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
}

.dx-chat-meta small {
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.72);
}

.dx-chat-close {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.18s ease;
}

.dx-chat-close:hover {
  background: rgba(255, 255, 255, 0.2);
}

.dx-chat-body {
  padding: 14px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #f8fafc;
}

.dx-chat-welcome {
  background: #ffffff;
  border: 1px solid rgba(7, 14, 36, 0.07);
  border-radius: 14px;
  padding: 12px 13px;
}

.dx-chat-welcome p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: #334155;
}

.dx-chat-welcome strong {
  color: #070e24;
  font-weight: 700;
}

.dx-chat-channels {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dx-channel-card {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 12px;
  background: #ffffff;
  border: 1px solid rgba(7, 14, 36, 0.08);
  border-radius: 14px;
  text-decoration: none;
  color: #070e24;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease, box-shadow 0.2s ease;
}

.dx-channel-card:hover {
  transform: translateY(-1px);
  border-color: rgba(0, 98, 255, 0.35);
  box-shadow: 0 8px 20px rgba(0, 98, 255, 0.08);
}

.dx-channel-card:active {
  transform: scale(0.985);
}

.dx-channel-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #f1f5f9;
  flex-shrink: 0;
}

.dx-channel-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.dx-channel-copy b {
  font-family: var(--font-heading, 'Be Vietnam Pro', sans-serif);
  font-size: 13.5px;
  font-weight: 700;
  color: #070e24;
}

.dx-channel-copy small {
  font-size: 11.5px;
  color: #64748b;
}

.dx-channel-arrow {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #f1f5f9;
  color: #0f224a;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.dx-channel-card:hover .dx-channel-arrow {
  background: #0062ff;
  color: #ffffff;
  transform: translate(1px, -1px);
}

.dx-chat-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(7, 14, 36, 0.07);
}

.dx-foot-link,
.dx-foot-copy {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: #475569;
  text-decoration: none;
  background: transparent;
  border: 0;
  padding: 4px 6px;
  border-radius: 8px;
  cursor: pointer;
  font-family: inherit;
  transition: color 0.16s ease, background 0.16s ease;
}

.dx-foot-link:hover,
.dx-foot-copy:hover {
  color: #0062ff;
  background: rgba(0, 98, 255, 0.06);
}
</style>
