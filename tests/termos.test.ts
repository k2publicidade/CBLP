import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { PAGINAS } from '../scripts/gerar-termos'

test('as páginas públicas de termos têm o mesmo texto aceito no app', () => {
  for (const [f, html] of Object.entries(PAGINAS)) expect(readFileSync(`public/${f}`, 'utf8'), `rode "npm run gerar:termos" (${f})`).toBe(html)
})
