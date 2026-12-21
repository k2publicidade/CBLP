// Gera public/termos.html e public/privacidade.html a partir de src/data/termos.ts: o site e o app mostram o mesmo texto.
// Uso: npm run gerar:termos (rode depois de mudar um termo; tests/termos.test.ts confere se ficaram iguais).
import { readFileSync, writeFileSync } from 'node:fs'
import { TERMOS, type Termo } from '../src/data/termos'
import logo from '../src/ui/logo-path.json' with { type: 'json' }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const simbolo = `<svg viewBox="${logo.viewBox.join(' ')}" aria-hidden="true"><path fill="#F4F6FA" d="${logo.frame}"/><path fill="#F4F6FA" d="${logo.athlete}"/><path fill="#E8B23A" d="${logo.barbell}"/></svg>`

export function pagina(t: Termo, outro: { href: string; title: string }) {
  const corpo = t.sections.map((s) => [
    s.h && `<h2>${esc(s.h)}</h2>`,
    s.p && `<p>${esc(s.p)}</p>`,
    s.items && `<ol>\n${s.items.map((i) => `<li>${esc(i)}</li>`).join('\n')}\n</ol>`,
  ].filter(Boolean).join('\n')).join('\n')
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(t.title)} · CBLP</title><link rel="icon" href="icon.svg"><link rel="stylesheet" href="legal.css"></head>
<body>
<header><div class="in">${simbolo}<div><h1>${esc(t.title)}</h1><p>Confederação Brasileira de Levantamento de Pesos</p></div></div></header>
<main>
<p class="draft"><b>Minuta para revisão jurídica da CBLP.</b> Os campos entre colchetes devem ser preenchidos antes da publicação.</p>
<p class="muted">Versão ${esc(t.version)} · ${esc(t.date)}</p>
${t.intro ? `<p>${esc(t.intro)}</p>\n` : ''}${corpo}
<p class="muted fim"><a href="/">Voltar ao app</a> · <a href="${outro.href}">${esc(outro.title)}</a></p>
</main></body></html>
`
}

export const PAGINAS = {
  'termos.html': pagina(TERMOS.uso, { href: 'privacidade.html', title: TERMOS.privacidade.title }),
  'privacidade.html': pagina(TERMOS.privacidade, { href: 'termos.html', title: TERMOS.uso.title }),
}

export function paginaSemConexao() {
  return readFileSync('public/offline.html', 'utf8').replace(/<svg[\s\S]*?<\/svg>/, simbolo.replace('<svg', '<svg width="88" height="90"'))
}

if (process.argv[1]?.endsWith('gerar-termos.ts')) {
  for (const [f, html] of Object.entries(PAGINAS)) writeFileSync(`public/${f}`, html)
  writeFileSync('public/offline.html', paginaSemConexao())
}
