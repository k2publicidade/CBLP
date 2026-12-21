// Servidor Node do App CBLP (desenvolvimento local e imagem Docker): API + arquivos do PWA.
// Na Vercel a mesma API roda como função (server/vercel.ts) e a própria Vercel entrega o PWA.
import fs from 'node:fs'
import path from 'node:path'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { config, isDevMail } from './config'
import { createStorage } from './storage'
import { createBlobs } from './blobs'
import { createApp } from './app'

const storage = createStorage(config)
const blobs = createBlobs(config)
const api = createApp(storage, blobs)

const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'"

const root = new Hono()
root.route('/', api)
if (fs.existsSync(config.staticDir)) {
  root.use('*', async (c, next) => { await next(); c.header('Content-Security-Policy', CSP); c.header('X-Frame-Options', 'DENY'); c.header('X-Content-Type-Options', 'nosniff') })
  root.use('/assets/*', async (c, next) => { await next(); c.header('Cache-Control', 'public, max-age=31536000, immutable') })
  root.use('/*', serveStatic({ root: config.staticDir }))
  root.get('*', (c) => c.html(fs.readFileSync(path.join(config.staticDir, 'index.html'), 'utf8')))
}

if (config.prod && isDevMail()) console.warn('[cblp] ATENÇÃO: SMTP não configurado. Os códigos de acesso aparecem só neste log; configure SMTP_HOST antes de liberar para usuários.')

serve({ fetch: root.fetch, port: config.port }, (info) => console.log(`[cblp] ${config.appEnv} · ${storage.kind} · arquivos: ${blobs.kind} · http://localhost:${info.port}`))
