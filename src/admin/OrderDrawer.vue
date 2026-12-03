<script setup lang="ts">
// Chi tiết đơn cho admin — ngăn trượt bên phải. Key chỉ hiện 4 ký tự cuối (server không trả key rõ cho admin).
// Thao tác chỉ bật khi server báo được phép (actions); server vẫn kiểm tra lại, 409 ⇒ tải lại đơn.
import { computed, onMounted, ref } from 'vue'
import { adminApi, ApiError, MATCH_STATUS_LABELS, type AdminOrderDetail } from '../api'
import StatusPill from './StatusPill.vue'
import { ACTOR_LABELS, KEY_STATUS_LABELS, REASON_LABELS, STATUS_META, dateTime, vnd } from './format'
import { useModal } from './useModal'

const props = defineProps<{ code: string }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'changed'): void }>()

const order = ref<AdminOrderDetail | null>(null)
const error = ref('')
const busy = ref(false)
const mode = ref<'none' | 'cancel' | 'refund' | 'fulfill'>('none')
const reason = ref('')
const revokeKeys = ref(true)
const notice = ref('')
const panel = ref<HTMLElement | null>(null)

async function load() {
  error.value = ''
  try {
    order.value = await adminApi.order(props.code)
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không tải được đơn.'
  }
}

// Bẫy focus + Esc/nền/✕ đi chung một cửa: đang lưu thì không đóng, đang gõ lý do dở thì hỏi lại (review C2, C3).
const { requestClose } = useModal(panel, {
  close: () => emit('close'),
  busy: () => busy.value,
  dirty: () => mode.value !== 'none' && reason.value.trim().length > 0,
  discardMessage: 'Bỏ lý do / ghi chú đang nhập và đóng chi tiết đơn?',
  onBlocked: () => (notice.value = 'Đang lưu thao tác, vui lòng đợi xong rồi đóng.'),
})
onMounted(load)

function start(m: typeof mode.value) {
  mode.value = m
  reason.value = ''
  revokeKeys.value = true
  error.value = ''
  notice.value = ''
}

const reasonOk = computed(() => {
  const len = reason.value.trim().length
  if (mode.value === 'refund') return len >= 3 && len <= 200
  return len === 0 || (len >= 3 && len <= 200)
})

async function submit() {
  if (!order.value || !reasonOk.value) return
  busy.value = true
  error.value = ''
  try {
    const code = order.value.code
    const r = reason.value.trim()
    if (mode.value === 'cancel') order.value = await adminApi.cancelOrder(code, r)
    else if (mode.value === 'refund') order.value = await adminApi.refundOrder(code, r, revokeKeys.value)
    else if (mode.value === 'fulfill') order.value = await adminApi.fulfillOrder(code, r)
    notice.value =
      mode.value === 'cancel' ? 'Đã huỷ đơn, key đã về kho.' : mode.value === 'refund' ? 'Đã ghi nhận hoàn tiền. Nhớ chuyển trả tiền cho khách ở ngân hàng.' : 'Đã xác nhận giao xong.'
    mode.value = 'none'
    emit('changed')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Thao tác không thành công.'
    if (e instanceof ApiError && e.status === 409) await load()
  } finally {
    busy.value = false
  }
}

const vat = computed(() => order.value?.vatInfo ?? null)
</script>

<template>
  <div class="drawer-backdrop" @click.self="requestClose">
    <aside ref="panel" class="drawer" role="dialog" aria-modal="true" :aria-label="`Chi tiết đơn ${code}`" tabindex="-1">
      <header class="drawer-head">
        <div>
          <span class="eyebrow-pill">Đơn hàng</span>
          <h2 class="mono">{{ code }}</h2>
        </div>
        <button type="button" class="icon-btn" aria-label="Đóng" @click="requestClose">✕</button>
      </header>

      <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
      <p v-if="notice" class="adm-ok" role="status">{{ notice }}</p>

      <div v-if="!order && !error" class="drawer-loading">Đang tải…</div>

      <template v-if="order">
        <section class="d-summary">
          <StatusPill :status="order.status" />
          <strong class="d-total">{{ vnd(order.totalVnd) }}</strong>
          <dl class="d-meta">
            <div><dt>Khách</dt><dd>{{ order.customerName }}<br /><span class="muted">{{ order.customerEmail }}</span></dd></div>
            <div><dt>Tạo lúc</dt><dd>{{ dateTime(order.createdAt) }}</dd></div>
            <div v-if="order.paidAt"><dt>Trả tiền</dt><dd>{{ dateTime(order.paidAt) }}</dd></div>
            <div v-if="order.fulfilledAt"><dt>Giao xong</dt><dd>{{ dateTime(order.fulfilledAt) }}</dd></div>
            <div v-if="order.cancelledAt"><dt>Huỷ</dt><dd>{{ dateTime(order.cancelledAt) }} · {{ order.cancelReason === 'expired' ? 'hết hạn' : order.cancelReason === 'customer' ? 'khách huỷ' : 'admin huỷ' }}</dd></div>
            <div v-if="order.refundedAt"><dt>Hoàn tiền</dt><dd>{{ dateTime(order.refundedAt) }}</dd></div>
            <div v-if="order.status === 'pending_payment'"><dt>Hết hạn</dt><dd>{{ dateTime(order.expiresAt) }}</dd></div>
          </dl>
          <p v-if="order.note" class="d-note"><strong>Ghi chú của khách:</strong> {{ order.note }}</p>
          <div v-if="vat" class="d-vat">
            <strong>Xuất hoá đơn VAT</strong>
            <span>{{ vat.companyName }} · MST {{ vat.taxCode }}</span>
            <span class="muted">{{ vat.address }}<template v-if="vat.email"> · {{ vat.email }}</template></span>
          </div>
        </section>

        <section class="d-actions" aria-label="Thao tác">
          <button v-if="order.actions.canFulfill" type="button" class="btn-primary" @click="start('fulfill')">Xác nhận đã giao</button>
          <button v-if="order.actions.canRefund" type="button" class="btn-outline danger" @click="start('refund')">Ghi nhận hoàn tiền</button>
          <button v-if="order.actions.canCancel" type="button" class="btn-outline" @click="start('cancel')">Huỷ đơn</button>
          <span v-if="!order.actions.canFulfill && !order.actions.canRefund && !order.actions.canCancel" class="muted small">Đơn ở trạng thái cuối, không còn thao tác.</span>
        </section>

        <form v-if="mode !== 'none'" class="d-form" @submit.prevent="submit">
          <label :for="`reason-${code}`">
            {{ mode === 'refund' ? 'Lý do hoàn tiền (bắt buộc, ghi vào lịch sử đơn)' : mode === 'cancel' ? 'Lý do huỷ (không bắt buộc)' : 'Ghi chú giao hàng (không bắt buộc)' }}
          </label>
          <textarea :id="`reason-${code}`" v-model="reason" rows="2" maxlength="200" :placeholder="mode === 'refund' ? 'VD: Key lỗi kích hoạt, đã hoàn qua VCB ngày …' : ''"></textarea>
          <label v-if="mode === 'refund'" class="check">
            <input v-model="revokeKeys" type="checkbox" />
            Thu hồi key đã giao (khách không còn thấy key, key không bán lại được)
          </label>
          <p v-if="mode === 'refund'" class="muted small">Hệ thống chỉ ghi nhận. Việc chuyển trả tiền làm ở ngân hàng.</p>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :class="{ danger: mode === 'refund' }" :disabled="busy || !reasonOk">
              {{ busy ? 'Đang lưu…' : mode === 'refund' ? 'Xác nhận hoàn tiền' : mode === 'cancel' ? 'Xác nhận huỷ' : 'Xác nhận đã giao' }}
            </button>
            <button type="button" class="btn-ghost" @click="mode = 'none'">Thôi</button>
          </div>
        </form>

        <section>
          <h3 class="d-h">Sản phẩm</h3>
          <ul class="d-lines">
            <li v-for="l in order.lines" :key="l.id">
              <div class="line-head">
                <span><strong>{{ l.productName }}</strong><br /><span class="muted small">{{ l.variantName }} · <span class="mono">{{ l.sku }}</span></span></span>
                <span class="num">{{ l.quantity }} × {{ vnd(l.unitPriceVnd) }}<br /><strong>{{ vnd(l.lineTotalVnd) }}</strong></span>
              </div>
              <div v-if="l.keys.length" class="keys">
                <span v-for="(k, i) in l.keys" :key="i" class="key-chip" :class="`k-${k.status}`" :title="KEY_STATUS_LABELS[k.status]">
                  <span class="mono">•••• {{ k.hint }}</span> {{ KEY_STATUS_LABELS[k.status] }}
                </span>
              </div>
              <p v-else-if="l.deliveryType !== 'license_key'" class="muted small">Giao tay ({{ l.deliveryType === 'account' ? 'tài khoản' : 'thủ công' }}){{ l.fulfilledAt ? ` · đã giao ${dateTime(l.fulfilledAt)}` : ' · chưa giao' }}</p>
            </li>
          </ul>
        </section>

        <section v-if="order.payments.length">
          <h3 class="d-h">Tiền vào</h3>
          <ul class="d-pay">
            <li v-for="p in order.payments" :key="p.id">
              <strong>{{ vnd(p.amountVnd) }}</strong>
              <span :class="p.matchStatus === 'matched' ? 'ok' : 'warn'">{{ MATCH_STATUS_LABELS[p.matchStatus] ?? p.matchStatus }}</span>
              <span class="muted small">{{ dateTime(p.paidAt) }}<template v-if="p.bankReference"> · {{ p.bankReference }}</template></span>
              <span v-if="p.resolutionNote" class="muted small">Đã xử lý: {{ p.resolutionNote }}</span>
            </li>
          </ul>
        </section>

        <section>
          <h3 class="d-h">Lịch sử</h3>
          <ol class="timeline">
            <li v-for="(t, i) in order.timeline" :key="i" :style="{ '--c': STATUS_META[t.toStatus].color }">
              <span class="t-dot" aria-hidden="true"></span>
              <div>
                <strong>{{ STATUS_META[t.toStatus].label }}</strong>
                <span class="muted small"> · {{ ACTOR_LABELS[t.actorType] ?? t.actorType }} · {{ dateTime(t.at) }}</span>
                <p v-if="t.reason" class="small">{{ REASON_LABELS[t.reason] ?? t.reason }}</p>
              </div>
            </li>
          </ol>
        </section>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.drawer-backdrop { position: fixed; inset: 0; z-index: 1200; background: rgba(11, 26, 56, .38); display: flex; justify-content: flex-end; animation: fade .2s ease both; }
.drawer { width: min(560px, 100%); height: 100%; overflow-y: auto; background: var(--adm-canvas); padding: 24px; display: grid; gap: 20px; align-content: start; box-shadow: -20px 0 50px rgba(11, 26, 56, .2); animation: slide .28s cubic-bezier(.2,.8,.2,1) both; outline: none; }
.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; }
.drawer-head h2 { margin: 8px 0 0; font: 800 26px var(--font-heading); color: var(--adm-ink); letter-spacing: .02em; }
.icon-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--adm-line); background: #fff; cursor: pointer; }
.drawer-loading { color: var(--adm-ink-3); }
.d-summary { background: #fff; border: 1px solid var(--adm-line); border-radius: 20px; padding: 18px; display: grid; gap: 12px; }
.d-summary > .status-pill { justify-self: start; }
.d-total { font: 800 30px var(--font-heading); color: var(--adm-ink); }
.d-meta { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; }
.d-meta dt { font-size: 12px; color: var(--adm-ink-3); }
.d-meta dd { margin: 2px 0 0; font-size: 14px; color: var(--adm-ink); }
.d-note, .d-vat { margin: 0; font-size: 13px; background: var(--adm-canvas); border-radius: 12px; padding: 10px 12px; display: grid; gap: 2px; }
.d-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.d-form { background: #fff; border: 1px solid var(--adm-line); border-radius: 16px; padding: 16px; display: grid; gap: 10px; animation: fade .2s both; }
.d-form label { font-size: 13px; font-weight: 600; color: var(--adm-ink-2); }
.d-form textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--adm-line); border-radius: 12px; padding: 10px; font: 14px var(--font-body); resize: vertical; }
.d-form .check { display: flex; gap: 8px; align-items: flex-start; font-weight: 400; }
.form-actions { display: flex; gap: 8px; }
.d-h { margin: 0 0 10px; font: 700 15px var(--font-heading); color: var(--adm-ink); }
.d-lines, .d-pay { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.d-lines li, .d-pay li { background: #fff; border: 1px solid var(--adm-line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 8px; }
.d-pay li { grid-template-columns: auto auto 1fr; align-items: center; gap: 4px 12px; }
.line-head { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--adm-ink); }
.line-head .num { text-align: right; white-space: nowrap; }
.keys { display: flex; flex-wrap: wrap; gap: 6px; }
.key-chip { font-size: 12px; padding: 3px 8px; border-radius: 8px; background: var(--adm-canvas); color: var(--adm-ink-2); border: 1px solid var(--adm-line); }
.k-delivered { border-color: color-mix(in srgb, var(--adm-good) 40%, #fff); }
.k-revoked { border-color: color-mix(in srgb, var(--adm-critical) 40%, #fff); text-decoration: line-through; }
.ok { color: var(--adm-good); font-size: 13px; font-weight: 600; }
.warn { color: var(--adm-critical); font-size: 13px; font-weight: 600; }
.timeline { list-style: none; margin: 0; padding: 0 0 0 4px; display: grid; gap: 14px; }
.timeline li { display: grid; grid-template-columns: 14px 1fr; gap: 10px; position: relative; font-size: 14px; color: var(--adm-ink); }
.timeline li:not(:last-child)::before { content: ''; position: absolute; left: 6px; top: 16px; bottom: -14px; width: 2px; background: var(--adm-line); }
.t-dot { width: 14px; height: 14px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 2px var(--adm-canvas); margin-top: 3px; }
.timeline p { margin: 2px 0 0; color: var(--adm-ink-2); }
.muted { color: var(--adm-ink-3); }
.small { font-size: 12px; }
@keyframes slide { from { transform: translateX(40px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .drawer, .drawer-backdrop, .d-form { animation: none; } }
</style>
