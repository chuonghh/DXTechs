// Số đếm lên khi dữ liệu đổi (700 ms, ease-out). Tắt khi người dùng chọn giảm chuyển động.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { prefersReducedMotion } from './format'

export function useCountUp(target: Ref<number>, duration = 700) {
  const shown = ref(0)
  let frame = 0
  const run = (to: number) => {
    cancelAnimationFrame(frame)
    const from = shown.value
    if (prefersReducedMotion() || from === to) {
      shown.value = to
      return
    }
    const start = performance.now()
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration)
      const eased = 1 - Math.pow(1 - k, 3)
      shown.value = Math.round(from + (to - from) * eased)
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  watch(target, run, { immediate: true })
  onBeforeUnmount(() => cancelAnimationFrame(frame))
  return shown
}
