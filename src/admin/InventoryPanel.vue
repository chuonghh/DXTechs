<script setup lang="ts">
// Kho license key. Nhập key: dán danh sách → "Kiểm tra" (dry-run, server đếm trùng/lỗi rồi rollback) → "Nhập vào kho".
// Server không bao giờ trả lại nội dung key; sau khi nhập xong, ô dán được xoá ngay khỏi bộ nhớ trang.
import { computed, onMounted, ref, watch } from 'vue'
import { adminApi, ApiError, type ImportBatchView, type ImportKeysResult, type StockLevel } from '../api'
import { dateTime, num } from './format'

const props = defineProps<{ stock: StockLevel[]; loading: boolean; lowStockThreshold: number }>()
const emit = defineEmits<{ (e: 'reload'): void }>()

const SEGMENTS = [
  { key: 'available', label: 'Trong kho', color: '#0062ff' },
  { key: 'reserved', label: 'Đang giữ cho đơn chờ', color: '#c98500' },
  { key: 'delivered', label: 'Đã giao', color: '#13955a' },
  { key: 'revoked', label: 'Đã thu hồi', color: '#d8442f' },
] as const

const batches = ref<ImportBatchView[]>([])
const sku = ref('')
const keysText = ref('')
const note = ref('')
const busy = ref(false)
const error = ref('')
const preview = ref<ImportKeysResult | null>(null)
const result = ref<ImportKeysResult | null>(null)

async function loadBatches() {
  try {
    batches.value = await adminApi.batches(10)
  } catch {
    /* bảng phụ — lỗi không chặn trang */
  }
}
onMounted(loadBatches)

const lineCount = computed(() => keysText.value.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length)
const selected = computed(() => props.stock.find((s) => s.sku === sku.value) ?? null)
watch([sku, keysText], () => (preview.value = null))

function total(s: StockLevel) {
  return s.available + s.reserved + s.delivered + s.revoked
}

async function run(dryRun: boolean) {
  if (!sku.value || lineCount.value === 0) return
  busy.value = true
  error.value = ''
  result.value = null
  try {
    const r = await adminApi.importKeys(sku.value, keysText.value, note.value.trim(), dryRun)
    if (dryRun) preview.value = r
    else {
      result.value = r
      preview.value = null
      keysText.value = ''
      note.value = ''
      emit('reload')
      loadBatches()
    }
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Không nhập được key.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section aria-labelledby="inv-title" class="inv">
    <div class="panel-intro">
      <h2 id="inv-title">Kho license key</h2>
      <p>Key lưu mã hoá AES-256-GCM. Trang này chỉ hiện số lượng; khách xem key ở trang đơn của mình sau khi trả tiền.</p>
    </div>

    <div class="inv-grid">
      <div class="adm-card flush" :class="{ refetch: loading }">
        <header class="card-head pad">
          <div>
            <h3>Tồn kho theo gói</h3>
            <p>Ít hàng xếp trước. Cảnh báo khi còn dưới {{ lowStockThreshold }} key.</p>
          </div>
        </header>
        <ul class="seg-legend" aria-label="Chú giải">
          <li v-for="s in SEGMENTS" :key="s.key"><i :style="{ background: s.color }"></i>{{ s.label }}</li>
        </ul>
        <ul class="stock-list">
          <li v-for="(s, i) in stock" :key="s.variantId" class="stock-row" :style="{ '--d': `${i * 50}ms` }">
            <div class="stock-head">
              <div>
                <strong>{{ s.productName }}</strong>
                <span class="sub">{{ s.variantName }} · <span class="mono">{{ s.sku }}</span><template v-if="!s.isActive"> · đang tắt</template></span>
              </div>
              <div class="stock-avail" :class="{ low: s.isActive && s.available < lowStockThreshold }">
                <strong>{{ num(s.available) }}</strong>
                <span v-if="s.isActive && s.available < lowStockThreshold" class="low-badge">▲ Sắp hết</span>
                <span v-else class="sub">còn trong kho</span>
              </div>
            </div>
            <div class="meter" role="img" :aria-label="`${s.productName}: ${s.available} trong kho, ${s.reserved} đang giữ, ${s.delivered} đã giao, ${s.revoked} thu hồi`">
              <template v-if="total(s) > 0">
                <span v-for="seg in SEGMENTS" v-show="s[seg.key] > 0" :key="seg.key" :style="{ flexGrow: s[seg.key], background: seg.color }"></span>
              </template>
              <span v-else class="empty-track"></span>
            </div>
            <p class="stock-foot">
              Đang giữ {{ num(s.reserved) }} · Đã giao {{ num(s.delivered) }} · Thu hồi {{ num(s.revoked) }} · Nhập gần nhất {{ dateTime(s.lastImportAt) }}
            </p>
          </li>
          <li v-if="stock.length === 0 && !loading" class="empty-cell">Chưa có gói nào giao bằng license key.</li>
        </ul>
      </div>

      <form class="adm-card import" @submit.prevent="run(false)">
        <header class="card-head">
          <div>
            <h3>Nhập key</h3>
            <p>Mỗi dòng một key. Dòng trống và dòng bắt đầu bằng # được bỏ qua. Key trùng (kể cả đã có trong kho) không nhập lại.</p>
          </div>
        </header>
        <label for="imp-sku">Gói</label>
        <select id="imp-sku" v-model="sku" required>
          <option value="" disabled>Chọn gói…</option>
          <option v-for="s in stock" :key="s.variantId" :value="s.sku">{{ s.productName }} · {{ s.variantName }} ({{ s.available }} còn)</option>
        </select>
        <label for="imp-keys">Danh sách key <span class="sub">({{ num(lineCount) }} dòng)</span></label>
        <textarea id="imp-keys" v-model="keysText" rows="7" spellcheck="false" autocomplete="off" class="mono" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"></textarea>
        <label for="imp-note">Ghi chú lô <span class="sub">(số hoá đơn nhà phân phối…)</span></label>
        <input id="imp-note" v-model="note" maxlength="500" />

        <p v-if="error" class="adm-alert" role="alert">{{ error }}</p>
        <div v-if="preview" class="preview" role="status">
          <strong>Kiểm tra xong, chưa ghi gì.</strong>
          <span>Sẽ nhập <b>{{ num(preview.inserted) }}</b> key mới vào <b>{{ selected?.productName }}</b></span>
          <span>Trùng: {{ num(preview.duplicates) }} · Sai định dạng: {{ num(preview.invalid) }}<template v-if="preview.invalidLines.length"> (dòng {{ preview.invalidLines.join(', ') }})</template></span>
        </div>
        <p v-if="result" class="adm-ok" role="status">
          Đã nhập {{ num(result.inserted) }} key<template v-if="result.duplicates"> · bỏ {{ num(result.duplicates) }} trùng</template><template v-if="result.invalid"> · {{ num(result.invalid) }} dòng lỗi</template>.
        </p>

        <div class="form-actions">
          <button type="button" class="btn-outline" :disabled="busy || !sku || lineCount === 0" @click="run(true)">{{ busy && !preview ? 'Đang kiểm tra…' : 'Kiểm tra' }}</button>
          <button type="submit" class="btn-primary" :disabled="busy || !preview || preview.inserted === 0">{{ busy && preview ? 'Đang nhập…' : 'Nhập vào kho' }}</button>
        </div>
        <p class="sub">Bắt buộc bấm "Kiểm tra" trước để xem số key sẽ nhập.</p>
      </form>
    </div>

    <div class="adm-card flush batches">
      <header class="card-head pad"><div><h3>Lô nhập gần đây</h3></div></header>
      <div class="table-scroll">
        <table class="adm-table">
          <thead>
            <tr><th>Thời gian</th><th>Gói</th><th>Nguồn</th><th class="num">Nhập</th><th class="num">Trùng</th><th class="num">Lỗi</th><th>Ghi chú</th></tr>
          </thead>
          <tbody>
            <tr v-for="b in batches" :key="b.id">
              <td>{{ dateTime(b.createdAt) }}</td>
              <td><span class="cell-title">{{ b.productName }}</span><span class="cell-sub mono">{{ b.sku }}</span></td>
              <td>{{ b.source === 'admin' ? 'Web' : 'Lệnh CLI' }}</td>
              <td class="num strong">{{ num(b.insertedRows) }}</td>
              <td class="num">{{ num(b.duplicateRows) }}</td>
              <td class="num">{{ num(b.invalidRows) }}</td>
              <td>{{ b.note ?? '—' }}</td>
            </tr>
            <tr v-if="batches.length === 0"><td colspan="7" class="empty-cell">Chưa có lô nhập nào.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<style scoped>
.inv-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; align-items: start; margin-bottom: 16px; }
.pad { padding: 20px 20px 0; }
.seg-legend { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 12px 20px 0; padding: 0; font-size: 12px; color: var(--adm-ink-2); }
.seg-legend li { display: flex; align-items: center; gap: 6px; }
.seg-legend i { width: 10px; height: 10px; border-radius: 3px; }
.stock-list { list-style: none; margin: 0; padding: 8px 0; }
.stock-row { padding: 14px 20px; border-top: 1px solid var(--adm-line); display: grid; gap: 8px; animation: rise .45s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d); }
.stock-row:first-child { border-top: 0; }
.stock-head { display: flex; justify-content: space-between; gap: 12px; }
.stock-head strong { display: block; color: var(--adm-ink); font-size: 15px; }
.sub { color: var(--adm-ink-3); font-size: 12px; font-weight: 400; }
.stock-avail { text-align: right; display: grid; justify-items: end; }
.stock-avail strong { font: 800 22px var(--font-heading); }
.low-badge { font-size: 12px; font-weight: 700; color: var(--adm-warning-ink); background: color-mix(in srgb, var(--adm-warning) 18%, #fff); padding: 2px 8px; border-radius: 999px; }
.meter { display: flex; gap: 2px; height: 8px; }
.meter span { border-radius: 999px; min-width: 4px; flex-basis: 0; transform-origin: left; animation: grow-x .7s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d); }
.empty-track { flex: 1; background: var(--adm-line); }
.stock-foot { margin: 0; font-size: 12px; color: var(--adm-ink-3); }
.import { display: grid; gap: 8px; }
.import label { font-size: 13px; font-weight: 600; color: var(--adm-ink-2); margin-top: 4px; }
.import select, .import input, .import textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--adm-line); border-radius: 12px; padding: 10px 12px; font: 14px var(--font-body); background: #fff; color: var(--adm-ink); }
.import textarea { font-family: var(--font-mono); font-size: 13px; resize: vertical; }
.preview { display: grid; gap: 4px; font-size: 13px; padding: 12px; border-radius: 12px; background: var(--adm-accent-wash); color: var(--adm-ink); animation: rise .3s both; }
.form-actions { display: flex; gap: 8px; margin-top: 6px; }
.empty-cell { padding: 20px; }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes grow-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (max-width: 960px) { .inv-grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .stock-row, .meter span, .preview { animation: none; } }
</style>
