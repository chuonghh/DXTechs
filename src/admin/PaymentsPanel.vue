<script setup lang="ts">
// Đối soát: khoản tiền vào không khớp đơn (thiếu/thừa tiền, không mã đơn, mã lạ…). Admin xử lý ngoài hệ thống
// (gọi khách, hoàn tiền ở ngân hàng) rồi ghi chú tại đây — server chỉ cho ghi resolved_*, không sửa số tiền.
import { onMounted, ref } from 'vue'
import { adminApi, ApiError, MATCH_STATUS_LABELS, type UnresolvedPayment } from '../api'
import { dateTime, vnd } from './format'

const emit = defineEmits<{ (e: 'changed'): void; (e: 'open-order', code: string): void }>()
const items = ref<UnresolvedPayment[] | null>(null)
/** Tổng số khoản lệch thật (X-Total-Count); danh sách chỉ chứa tối đa N khoản cũ nhất. */
const total = ref(0)
const error = ref('')
const editing = ref<string | null>(null)
const note = ref('')
const busy = ref(false)
const done = ref<string[]>([])

const HINTS: Record<string, string> = {
  underpaid: 'Khách chuyển thiếu: đơn vẫn chờ. Liên hệ khách chuyển nốt hoặc hoàn lại khoản đã nhận.',
  overpaid: 'Đơn đã giao; hoàn lại phần thừa cho khách.',
  no_order_code: 'Không có mã đơn trong nội dung: tra theo số tiền/thời gian, liên hệ khách.',
  unknown_order: 'Mã đơn không tồn tại: có thể khách gõ sai mã.',
  order_not_payable: 'Đơn đã trả hoặc đã huỷ: thường là chuyển hai lần, hoàn lại cho khách.',
  late_no_stock: 'Tiền đến sau khi đơn hết hạn và đã hết key: hoàn tiền hoặc nhập thêm key rồi tạo đơn mới cho khách.',
}

async function load() {
  error.value = ''
  try {
    const res = await adminApi.unresolvedPaymentsWithTotal()
    items.value = res.items
    total.value = res.total
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không tải được hàng chờ đối soát.'
  }
}
onMounted(load)

function codeIn(content: string) {
  return content.toUpperCase().match(/DX[0-9A-Z]{8}/)?.[0] ?? null
}

async function resolve(p: UnresolvedPayment) {
  busy.value = true
  error.value = ''
  try {
    await adminApi.resolvePayment(p.id, note.value.trim())
    done.value.push(p.id)
    editing.value = null
    note.value = ''
    setTimeout(() => {
      items.value = (items.value ?? []).filter((x) => x.id !== p.id)
      total.value = Math.max(0, total.value - 1)
      done.value = done.value.filter((x) => x !== p.id)
    }, 600)
    emit('changed')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không lưu được.'
    if (e instanceof ApiError && e.status === 409) await load()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section aria-labelledby="pay-title">
    <div class="panel-intro">
      <h2 id="pay-title">Khoản tiền cần đối soát</h2>
      <p>Tiền đã vào tài khoản nhưng không tự khớp được với đơn. Xử lý xong thì ghi chú để lưu vết (ai, khi nào, làm gì).</p>
    </div>
    <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
    <p v-if="items && total > items.length" class="adm-note" role="status">
      Đang hiện {{ items.length }} khoản cũ nhất trên tổng {{ total }} khoản chưa xử lý. Xử lý xong các khoản này rồi tải lại để xem tiếp.
      <button type="button" class="chip-btn" @click="load">Tải lại</button>
    </p>

    <div v-if="items && items.length === 0" class="adm-card empty-state">
      <span class="big-check" aria-hidden="true">✓</span>
      <strong>Không còn khoản lệch nào</strong>
      <span>Mọi khoản tiền vào đều đã khớp đơn hoặc đã được xử lý.</span>
    </div>

    <TransitionGroup name="list" tag="ul" class="pay-list">
      <li v-for="(p, i) in items ?? []" :key="p.id" class="pay-card" :class="{ resolved: done.includes(p.id) }" :style="{ '--d': `${i * 40}ms` }">
        <div class="pay-main">
          <strong class="amount">{{ vnd(p.amountVnd) }}</strong>
          <span class="badge">⚠ {{ MATCH_STATUS_LABELS[p.matchStatus] ?? p.matchStatus }}</span>
        </div>
        <p class="content">Nội dung: <span class="mono">“{{ p.transferContent }}”</span></p>
        <p class="meta">
          {{ dateTime(p.paidAt) }} · {{ p.provider === 'sepay' ? 'SePay' : p.provider }}
          <template v-if="p.bankReference"> · Mã NH <span class="mono">{{ p.bankReference }}</span></template>
        </p>
        <p class="hint">{{ HINTS[p.matchStatus] ?? '' }}</p>
        <div class="pay-actions">
          <button v-if="p.orderId && codeIn(p.transferContent)" type="button" class="btn-ghost" @click="emit('open-order', codeIn(p.transferContent)!)">
            Xem đơn {{ codeIn(p.transferContent) }}
          </button>
          <button v-if="editing !== p.id" type="button" class="btn-outline" @click="editing = p.id; note = ''">Đánh dấu đã xử lý</button>
        </div>
        <form v-if="editing === p.id" class="resolve-form" @submit.prevent="resolve(p)">
          <label :for="`note-${p.id}`">Đã xử lý thế nào? (3–1.000 ký tự)</label>
          <textarea :id="`note-${p.id}`" v-model="note" rows="2" maxlength="1000" placeholder="VD: Đã gọi khách, hoàn 350.000đ qua VCB ngày 30/11"></textarea>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="busy || note.trim().length < 3">{{ busy ? 'Đang lưu…' : 'Lưu' }}</button>
            <button type="button" class="btn-ghost" @click="editing = null">Thôi</button>
          </div>
        </form>
      </li>
    </TransitionGroup>
  </section>
</template>

<style scoped>
.adm-note { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 0 12px; padding: 10px 14px; border-radius: 12px; background: var(--adm-accent-wash); color: var(--adm-ink); font-size: 13px; }
.pay-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
.pay-card { background: #fff; border: 1px solid var(--adm-line); border-left: 4px solid var(--adm-critical); border-radius: 18px; padding: 16px 18px; display: grid; gap: 6px; align-content: start; transition: opacity .4s, transform .4s; animation: rise .45s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d); }
.pay-card.resolved { opacity: .3; transform: scale(.98); border-left-color: var(--adm-good); }
.pay-main { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 8px; }
.amount { font: 800 22px var(--font-heading); color: var(--adm-ink); white-space: nowrap; }
.badge { font-size: 12px; font-weight: 600; color: var(--adm-critical); background: color-mix(in srgb, var(--adm-critical) 10%, #fff); padding: 3px 10px; border-radius: 999px; white-space: nowrap; }
.content, .meta, .hint { margin: 0; font-size: 13px; color: var(--adm-ink-2); }
.meta { color: var(--adm-ink-3); }
.hint { background: var(--adm-canvas); border-radius: 10px; padding: 8px 10px; }
.pay-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.resolve-form { display: grid; gap: 8px; margin-top: 6px; }
.resolve-form label { font-size: 13px; font-weight: 600; color: var(--adm-ink-2); }
.resolve-form textarea { border: 1px solid var(--adm-line); border-radius: 12px; padding: 10px; font: 14px var(--font-body); resize: vertical; }
.form-actions { display: flex; gap: 8px; }
.empty-state { display: grid; justify-items: center; gap: 6px; padding: 40px; text-align: center; color: var(--adm-ink-2); }
.big-check { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--adm-good) 14%, #fff); color: var(--adm-good); font-size: 24px; }
.list-leave-active { transition: opacity .3s, transform .3s; }
.list-leave-to { opacity: 0; transform: translateY(-6px); }
@keyframes rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .pay-card { animation: none; } }
</style>
