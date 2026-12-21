// Copia todos os arquivos do bucket do Supabase Storage para uma pasta local.
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-arquivos.mjs ./backups/arquivos
import fs from 'node:fs'
import path from 'node:path'

const url = process.env.SUPABASE_URL?.replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const bucket = process.env.SUPABASE_BUCKET || 'arquivos'
const out = process.argv[2] || './backups/arquivos'
if (!url || !key) { console.error('defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
const auth = { Authorization: `Bearer ${key}`, apikey: key }

fs.mkdirSync(out, { recursive: true })
let offset = 0, total = 0
for (;;) {
  const r = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: '', limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
  })
  if (!r.ok) throw new Error(`listagem falhou: ${r.status} ${await r.text()}`)
  const items = (await r.json()).filter((i) => i.id) // pastas vêm sem id
  for (const it of items) {
    const dest = path.join(out, it.name)
    if (fs.existsSync(dest) && fs.statSync(dest).size === it.metadata?.size) continue
    const f = await fetch(`${url}/storage/v1/object/authenticated/${bucket}/${encodeURIComponent(it.name)}`, { headers: auth })
    if (!f.ok) throw new Error(`download de ${it.name} falhou: ${f.status}`)
    fs.writeFileSync(dest, Buffer.from(await f.arrayBuffer()))
    total++
  }
  if (items.length < 1000) break
  offset += 1000
}
console.log(`${total} arquivo(s) novos copiados para ${out}`)
