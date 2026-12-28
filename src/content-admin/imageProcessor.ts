// Bộ xử lý ảnh phía trình duyệt: hỗ trợ bắt ảnh từ Clipboard (Ctrl+V), tự động xoay đúng chiều EXIF
// (imageOrientation: 'from-image'), chuyển sang WebP và nén lặp xuống <= 2 MB trước khi tải lên server.

export const MAX_STORED_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB chuẩn lưu trữ
export const MAX_INPUT_IMAGE_BYTES = 25 * 1024 * 1024 // Cho phép đầu vào tối đa 25 MB để tự nén xuống <= 2 MB
const MAX_SERVER_DIMENSION = 6000
const TARGET_COMPRESS_LONG_EDGE = 2560

export const ACCEPTED_UPLOAD_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/gif',
]

const SERVER_NATIVE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface PreparedImageResult {
  file: File
  originalBytes: number
  finalBytes: number
  converted: boolean
  width: number
  height: number
}

/** Trích xuất danh sách file ảnh từ sự kiện dán Clipboard (Ctrl+V / Cmd+V). */
export function extractClipboardImages(event: ClipboardEvent): File[] {
  const dt = event.clipboardData
  if (!dt) return []

  const results: File[] = []
  const items = dt.items ? Array.from(dt.items) : []
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile()
      if (f) results.push(normalizeClipboardFileName(f, results.length))
    }
  }

  if (!results.length && dt.files?.length) {
    for (const f of Array.from(dt.files)) {
      if (f.type.startsWith('image/')) {
        results.push(normalizeClipboardFileName(f, results.length))
      }
    }
  }

  return results
}

function normalizeClipboardFileName(file: File, index: number): File {
  if (file.name && file.name !== 'image.png' && file.name !== 'blob') return file
  const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/webp' ? 'webp' : 'png'
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return new File([file], `clipboard-${stamp}-${index + 1}.${ext}`, {
    type: file.type || 'image/png',
    lastModified: Date.now(),
  })
}

function replaceExtension(name: string, ext: string): string {
  const base = name.replace(/\.[^/.]+$/, '') || 'image'
  return `${base}.${ext}`
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Không thể mã hoá ảnh trên trình duyệt.'))),
      mime,
      quality,
    )
  })
}

/**
 * Chuẩn bị ảnh trước khi tải lên:
 * - Từ chối file không phải ảnh raster hoặc vượt ngưỡng đầu vào (25 MB).
 * - Nếu ảnh đã thuộc JPEG/PNG/WebP, <= 2 MB và kích thước <= 6000×6000 px: giữ nguyên chất lượng gốc.
 * - Nếu ảnh > 2 MB, kích thước > 6000 px hoặc định dạng khác (BMP/GIF/ảnh chụp màn hình nặng):
 *   tự giải mã có xoay EXIF, thu phóng hợp lý và nén sang WebP (fallback JPEG) lặp tới khi <= 2 MB.
 */
export async function prepareImageForUpload(
  file: File,
  maxBytes = MAX_STORED_IMAGE_BYTES,
): Promise<PreparedImageResult> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Chỉ nhận ảnh JPEG, PNG hoặc WebP (không nhận SVG).')
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(`Ảnh gốc quá lớn (${formatBytes(file.size)}) — tối đa ${formatBytes(MAX_INPUT_IMAGE_BYTES)}.`)
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Không đọc được dữ liệu ảnh — tệp có thể bị hỏng hoặc sai định dạng.')
  }

  try {
    const origW = bitmap.width
    const origH = bitmap.height
    const needsTranscode =
      file.size > maxBytes ||
      !SERVER_NATIVE_MIMES.has(file.type) ||
      origW > MAX_SERVER_DIMENSION ||
      origH > MAX_SERVER_DIMENSION

    if (!needsTranscode) {
      return {
        file,
        originalBytes: file.size,
        finalBytes: file.size,
        converted: false,
        width: origW,
        height: origH,
      }
    }

    let scale = 1
    const longest = Math.max(origW, origH)
    if (longest > TARGET_COMPRESS_LONG_EDGE) {
      scale = TARGET_COMPRESS_LONG_EDGE / longest
    }

    const qualities = [0.86, 0.78, 0.68, 0.58, 0.48, 0.38]
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D để nén ảnh.')

    let bestBlob: Blob | null = null
    let finalW = origW
    let finalH = origH
    let outMime = 'image/webp'
    let outExt = 'webp'

    for (let round = 0; round < 5; round++) {
      finalW = Math.max(1, Math.round(origW * scale))
      finalH = Math.max(1, Math.round(origH * scale))
      canvas.width = finalW
      canvas.height = finalH
      ctx.clearRect(0, 0, finalW, finalH)
      ctx.drawImage(bitmap, 0, 0, finalW, finalH)

      for (const q of qualities) {
        let blob = await canvasToBlob(canvas, 'image/webp', q)
        if (blob.type !== 'image/webp') {
          outMime = 'image/jpeg'
          outExt = 'jpg'
          blob = await canvasToBlob(canvas, 'image/jpeg', q)
        } else {
          outMime = 'image/webp'
          outExt = 'webp'
        }

        bestBlob = blob
        if (blob.size <= maxBytes) {
          const outFile = new File([blob], replaceExtension(file.name, outExt), {
            type: outMime,
            lastModified: Date.now(),
          })
          return {
            file: outFile,
            originalBytes: file.size,
            finalBytes: outFile.size,
            converted: true,
            width: finalW,
            height: finalH,
          }
        }
      }

      scale *= 0.78
    }

    if (bestBlob && bestBlob.size <= maxBytes) {
      const outFile = new File([bestBlob], replaceExtension(file.name, outExt), {
        type: outMime,
        lastModified: Date.now(),
      })
      return {
        file: outFile,
        originalBytes: file.size,
        finalBytes: outFile.size,
        converted: true,
        width: finalW,
        height: finalH,
      }
    }

    throw new Error('Không thể nén ảnh xuống dưới 2 MB — vui lòng chọn ảnh có độ phân giải thấp hơn.')
  } finally {
    bitmap.close()
  }
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}
