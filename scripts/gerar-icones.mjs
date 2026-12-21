// Gera os ícones do app (public/icon*.png, apple-touch-icon.png, favicon) a partir do símbolo em src/ui/logo-path.json.
// Uso: node scripts/gerar-icones.mjs (precisa do Playwright, já usado nos testes).
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const g = JSON.parse(readFileSync(new URL('../src/ui/logo-path.json', import.meta.url), 'utf8'))
const out = (f) => new URL(`../public/${f}`, import.meta.url)
/** `scale`: quanto do quadro o símbolo ocupa. */
const svg = (scale, rx) => {
  const [x, y, w, h] = g.viewBox, side = Math.max(w, h) / scale
  const vb = [x + w / 2 - side / 2, y + h / 2 - side / 2, side, side]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map((n) => +n.toFixed(2)).join(' ')}"><rect x="${vb[0].toFixed(2)}" y="${vb[1].toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" rx="${(side * rx).toFixed(2)}" fill="#0B1E3A"/><path fill="#F4F6FA" d="${g.frame}"/><path fill="#F4F6FA" d="${g.athlete}"/><path fill="#E8B23A" d="${g.barbell}"/></svg>`
}
// Logo animada em arquivo único, para usar em qualquer site: <img src="logo-animada.svg">. `cor` é a da figura.
const css = readFileSync(new URL('../src/ui/logo-anim.css', import.meta.url), 'utf8').split('/* Nome:')[0].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
const animada = (cor) => {
  const [x, y, w, h] = g.viewBox, m = 90
  const l = (c, ds) => ds.map((d) => `<path class="lg-line ${c}" pathLength="1" d="${d}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" class="lg" color="${cor}" viewBox="${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}"><title>CBLP</title><style>${css}@media (prefers-reduced-motion: reduce){.lg-p,.lg-line{animation:none}.lg-ring{display:none}}</style><clipPath id="f"><path d="${g.frame}"/></clipPath><path class="lg-ring" d="${g.ring}"/><g clip-path="url(#f)">${l('lg-low', g.lineLow)}${l('lg-top', g.lineTop)}</g><g fill="currentColor"><path class="lg-p lg-legs" d="${g.legs}"/><path class="lg-p lg-arms" d="${g.arms}"/><path class="lg-p lg-head" d="${g.head}"/></g><g class="lg-p lg-bar" fill="#E8B23A"><path d="${g.rod}"/><path class="lg-p lg-plates" d="${g.plates}"/></g></svg>`
}
writeFileSync(out('logo-animada-clara.svg'), animada('#F4F6FA'))
writeFileSync(out('logo-animada-escura.svg'), animada('#0B1E3A'))
const b = await chromium.launch()
const shot = async (file, size, s) => {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${s}`)
  writeFileSync(out(file), await p.screenshot({ omitBackground: true })); await p.close()
}
writeFileSync(out('icon.svg'), svg(0.86, 0.22))
await shot('icon-192.png', 192, svg(0.86, 0.22))
await shot('icon-512.png', 512, svg(0.86, 0.22))
await shot('icon-maskable-512.png', 512, svg(0.66, 0))
await shot('apple-touch-icon.png', 180, svg(0.8, 0))
await b.close()
