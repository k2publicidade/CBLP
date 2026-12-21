/** Reduz uma imagem para miniatura (data URL JPEG): fica no cadastro e aparece na carteirinha sem baixar o arquivo original. */
export async function thumbnail(file: File, w = 240, h = 320): Promise<string | undefined> {
  if (!file.type.startsWith('image/')) return undefined
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('imagem')); img.src = url })
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const g = cv.getContext('2d')
    if (!g) return undefined
    // Recorte central na proporção 3×4.
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * k, dh = img.naturalHeight * k
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
    g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
    for (const q of [0.82, 0.65, 0.45]) { const d = cv.toDataURL('image/jpeg', q); if (d.length < 115_000) return d }
    return undefined
  } catch { return undefined } finally { URL.revokeObjectURL(url) }
}

/** Foto fictícia da demonstração: silhueta sobre fundo claro. */
export function samplePhoto(hue = 215): string | undefined {
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 320
  const g = cv.getContext('2d')
  if (!g) return undefined
  g.fillStyle = `hsl(${hue} 32% 88%)`; g.fillRect(0, 0, 240, 320)
  g.fillStyle = `hsl(${hue} 38% 46%)`
  g.beginPath(); g.arc(120, 128, 54, 0, 7); g.fill()
  g.beginPath(); g.ellipse(120, 300, 98, 100, 0, 0, 7); g.fill()
  return cv.toDataURL('image/jpeg', 0.7)
}
