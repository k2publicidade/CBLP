// Servidor do App CBLP: API + entrega do PWA.
// Toda consulta passa pelo filtro de visibilidade e toda alteração pelas regras do domínio, no servidor.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { Hono, type Context } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { config, isDevMail } from './config'
import { createStorage, PgStorage, type Storage } from './storage'
import { issueCode, checkCode, sendCodeEmail, signSession, readSession, SESSION_COOKIE, sessionTtl, type SessionPayload } from './auth'
import { type Db, seedDb, productionBaseDb } from '../src/data/db'
import { apply, Forbidden, Invalid, ACTIONS, type ActionName, type ActionCtx } from '../src/domain/actions'
import { visibleDb } from '../src/domain/visibility'
import { verify } from '../src/domain/verification'
import * as P from '../src/data/permissions'

const storage: Storage = createStorage()
let db: Db

const uid = (prefix: string) => `${prefix}_${crypto.randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '0')}${Date.now().toString(36).slice(-3)}`

/** Alterações em fila única: nunca duas ações escrevendo ao mesmo tempo. */
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn)
  queue = next.catch(() => undefined)
  return next
}

async function boot() {
  const loaded = await storage.load()
  if (loaded) { db = loaded; return }
  db = config.demoData ? seedDb() : productionBaseDb()
  const now = new Date().toISOString()
  if (!config.demoData && config.admin.email) {
    const id = uid('p')
    db.people.push({ id, name: config.admin.name, birth: '1970-01-01', email: config.admin.email.toLowerCase(), phone: '', city: '', uf: 'RJ', cblpId: 'CBLP-000001', status: 'ativo', statusHistory: [{ at: now, by: 'sistema', to: 'ativo', reason: 'Primeiro gestor (configuração inicial)' }], createdAt: now, avatarHue: 215, mfaEnabled: true })
    const cblp = db.institutions[0]?.id ?? 'i_cblp'
    db.grants.push({ id: uid('g'), personId: id, profile: 1, institutionId: cblp, scope: 'nacional', status: 'ativo', start: now.slice(0, 10), grantedBy: 'sistema', history: [{ at: now, by: 'sistema', to: 'ativo' }] })
    db.audit.unshift({ id: uid('au'), at: now, actorId: 'sistema', action: 'Banco criado e primeiro gestor cadastrado', target: config.admin.email })
  }
  await storage.save(db, Object.keys(db) as (keyof Db)[])
  console.log(`[cblp] banco novo criado (${config.demoData ? 'dados de demonstração' : 'produção'})`)
}

// ---------------- app ----------------

const app = new Hono()

app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
  c.header('X-Frame-Options', 'DENY')
  if (config.prod) c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  if (!c.req.path.startsWith('/api/')) c.header('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'")
})

// CORS só para origens configuradas (quando o app é servido em outro domínio)
app.use('/api/*', async (c, next) => {
  const origin = c.req.header('origin')
  if (origin && config.allowedOrigins.includes(origin)) {
    c.header('Access-Control-Allow-Origin', origin); c.header('Access-Control-Allow-Credentials', 'true'); c.header('Vary', 'Origin')
    c.header('Access-Control-Allow-Headers', 'Content-Type'); c.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    if (c.req.method === 'OPTIONS') return c.body(null, 204)
  } else if (origin && c.req.method !== 'GET' && origin !== config.publicUrl && !origin.startsWith('http://localhost') && !origin.startsWith('http://127.0.0.1')) {
    return c.json({ error: 'Origem não autorizada.' }, 403) // proteção contra requisição forjada (CSRF)
  }
  await next()
})

// Limite simples de requisições por IP para as rotas de login
const hits = new Map<string, { n: number; t: number }>()
function limited(c: Context, key: string, max: number, windowMs: number) {
  if (config.testMode) return false
  const ip = c.req.header('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  const k = `${key}:${ip}`; const now = Date.now(); const r = hits.get(k)
  if (!r || now - r.t > windowMs) { hits.set(k, { n: 1, t: now }); return false }
  r.n++; return r.n > max
}

function session(c: Context): SessionPayload | null { return readSession(getCookie(c, SESSION_COOKIE)) }
function setSession(c: Context, p: Omit<SessionPayload, 'exp'>, admin = false) {
  const ttl = sessionTtl(admin)
  setCookie(c, SESSION_COOKIE, signSession({ ...p, adm: admin, exp: Date.now() + ttl }), { httpOnly: true, secure: config.prod, sameSite: 'Lax', path: '/', maxAge: Math.floor(ttl / 1000) })
}
const isAdminAccount = (userId: string) => db.grants.some((g) => g.personId === userId && g.status === 'ativo' && [1, 2, 8, 9].includes(g.profile))
const BLOCKED = ['suspenso', 'inativo', 'rejeitado']

/** Usuário da sessão, se ainda existe e não foi bloqueado. */
function currentUser(c: Context): string | null {
  const s = session(c)
  if (!s?.uid) return null
  const p = db.people.find((x) => x.id === s.uid)
  if (!p || BLOCKED.includes(p.status)) return null
  return p.id
}

const stateFor = (userId: string | null, acting?: string) => ({ userId, db: visibleDb(db, userId ?? '', acting), serverTime: new Date().toISOString() })

app.get('/api/health', async (c) => c.json({ ok: await storage.health(), storage: storage.kind, env: config.appEnv, time: new Date().toISOString() }))

app.get('/api/state', (c) => {
  const userId = currentUser(c)
  if (!userId) return c.json({ userId: null, db: visibleDb(db, ''), serverTime: new Date().toISOString(), signupEmail: session(c)?.signupEmail ?? null })
  return c.json(stateFor(userId, c.req.query('acting') || undefined))
})

app.post('/api/auth/code', async (c) => {
  if (limited(c, 'code', 8, 15 * 60_000)) return c.json({ error: 'Muitas tentativas. Espere alguns minutos e tente de novo.' }, 429)
  const { email } = await c.req.json<{ email?: string }>().catch(() => ({ email: '' }))
  const e = String(email ?? '').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(e)) return c.json({ error: 'Informe um e-mail válido.' }, 400)
  const { code, wait } = issueCode(e)
  if (wait) return c.json({ error: `Aguarde ${wait} s para pedir outro código.` }, 429)
  try { await sendCodeEmail(e, code) } catch (err) { console.error('[cblp] falha no envio de e-mail', err); return c.json({ error: 'Não conseguimos enviar o e-mail agora. Tente de novo em instantes.' }, 502) }
  // Por segurança a resposta é a mesma exista ou não conta com este e-mail.
  return c.json({ ok: true, ...(isDevMail() && !config.prod && config.appEnv !== 'homologacao' ? { devCode: code } : {}) })
})

app.post('/api/auth/verify', async (c) => {
  if (limited(c, 'verify', 20, 15 * 60_000)) return c.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, 429)
  const { email, code } = await c.req.json<{ email?: string; code?: string }>().catch(() => ({ email: '', code: '' }))
  const e = String(email ?? '').trim().toLowerCase()
  const r = checkCode(e, String(code ?? ''))
  if (r === 'expired') return c.json({ error: 'Código expirado. Peça um novo.' }, 400)
  if (r === 'locked') return c.json({ error: 'Muitas tentativas erradas. Peça um novo código.' }, 429)
  if (r === 'invalid') return c.json({ error: 'Código incorreto.' }, 400)
  const person = db.people.find((p) => p.email.toLowerCase() === e)
  if (person && BLOCKED.includes(person.status)) return c.json({ error: 'Este cadastro está bloqueado. Fale com a CBLP pelo e-mail de atendimento.' }, 403)
  if (!person) {
    // E-mail confirmado, mas sem conta: libera o cadastro com este e-mail.
    setSession(c, { signupEmail: e })
    return c.json({ userId: null, signupEmail: e, db: visibleDb(db, ''), serverTime: new Date().toISOString() })
  }
  setSession(c, { uid: person.id }, isAdminAccount(person.id))
  await serial(async () => { const r2 = apply(db, ctx(person.id), 'log', { action: 'Entrou no aplicativo', target: person.name }); db = r2.db; await storage.save(db, r2.changed) })
  return c.json(stateFor(person.id))
})

app.post('/api/auth/logout', (c) => { deleteCookie(c, SESSION_COOKIE, { path: '/' }); return c.json({ ok: true }) })

const ctx = (userId: string, acting?: string, online = true): ActionCtx => ({ userId, actingInstitutionId: acting, online, now: new Date().toISOString(), uid })

app.post('/api/action', async (c) => {
  const body = await c.req.json<{ name?: string; args?: unknown; actingInstitutionId?: string }>().catch(() => null)
  if (!body?.name || !(body.name in ACTIONS)) return c.json({ error: 'Ação inválida.' }, 400)
  const name = body.name as ActionName
  let userId = currentUser(c)
  const s = session(c)
  if (name === 'signup') {
    // Cadastro só com e-mail confirmado por código, e com o mesmo e-mail.
    const args = body.args as { email?: string }
    if (!s?.signupEmail || String(args?.email ?? '').toLowerCase() !== s.signupEmail) return c.json({ error: 'Confirme seu e-mail antes de criar a conta.' }, 403)
    userId = ''
  } else if (!userId) return c.json({ error: 'Sua sessão terminou. Entre de novo.' }, 401)
  const acting = body.actingInstitutionId && userId && P.representedInstitutions(db, userId).some((i) => i.id === body.actingInstitutionId) ? body.actingInstitutionId : undefined
  try {
    const out = await serial(async () => {
      const r = apply(db, ctx(userId!, acting), name, body.args as never)
      await storage.save(r.db, r.changed)
      db = r.db
      return r.result
    })
    if (name === 'signup') { userId = out as string; setSession(c, { uid: userId }) }
    return c.json({ result: out ?? null, ...stateFor(userId, acting) })
  } catch (e) {
    if (e instanceof Forbidden) return c.json({ error: e.message }, 403)
    if (e instanceof Invalid) return c.json({ error: e.message }, 400)
    console.error('[cblp] erro na ação', name, e)
    return c.json({ error: 'Não foi possível concluir. Tente de novo.' }, 500)
  }
})

// ---------------- arquivos ----------------

const MAX_FILE = 100 * 1024 * 1024
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|video\/(mp4|quicktime|webm))$/

app.post('/api/upload', async (c) => {
  const userId = currentUser(c)
  if (!userId) return c.json({ error: 'Entre com sua conta.' }, 401)
  const form = await c.req.formData().catch(() => null)
  const file = form?.get('file')
  if (!file || typeof file === 'string') return c.json({ error: 'Arquivo não recebido.' }, 400)
  if (!ALLOWED.test(file.type)) return c.json({ error: 'Formato não aceito. Envie PDF, JPG, PNG ou vídeo MP4.' }, 400)
  const isVideo = file.type.startsWith('video/')
  if (file.size > (isVideo ? MAX_FILE : 10 * 1024 * 1024)) return c.json({ error: isVideo ? 'Vídeo maior que 100 MB.' : 'Arquivo maior que 10 MB.' }, 400)
  const id = uid('f')
  fs.mkdirSync(config.uploadDir, { recursive: true })
  fs.writeFileSync(path.join(config.uploadDir, id), Buffer.from(await file.arrayBuffer()))
  await storage.saveFileMeta({ id, ownerId: userId, name: file.name.slice(0, 160), mime: file.type, size: file.size, createdAt: new Date().toISOString() })
  return c.json({ fileId: id, size: file.size, fileName: file.name })
})

app.get('/api/files/:id', async (c) => {
  const userId = currentUser(c)
  if (!userId) return c.json({ error: 'Entre com sua conta.' }, 401)
  const id = c.req.param('id')
  const meta = await storage.getFileMeta(id)
  if (!meta) return c.json({ error: 'Arquivo não encontrado.' }, 404)
  // Mesmo controle do registro principal: o arquivo só sai se o documento ou a demanda que o cita é visível.
  const v = visibleDb(db, userId)
  const allowed = meta.ownerId === userId || v.documents.some((d) => d.versions.some((x) => x.fileId === id)) || v.demands.some((d) => d.events.some((e) => e.attachment?.docId === id))
  if (!allowed) return c.json({ error: 'Sem permissão para este arquivo.' }, 403)
  const buf = fs.readFileSync(path.join(config.uploadDir, id))
  return new Response(buf, { headers: { 'Content-Type': meta.mime, 'Content-Disposition': `inline; filename="${encodeURIComponent(meta.name)}"`, 'Cache-Control': 'private, max-age=300' } })
})

// ---------------- conferência pública ----------------

app.get('/api/verificar/:code', (c) => {
  if (limited(c, 'verificar', 60, 60_000)) return c.json({ error: 'Muitas consultas. Tente em instantes.' }, 429)
  return c.json(verify(db, c.req.param('code')))
})

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Rota não encontrada.' }, 404) : c.text('Não encontrado', 404)))

// ---------------- PWA ----------------

if (fs.existsSync(config.staticDir)) {
  app.use('/assets/*', async (c, next) => { await next(); c.header('Cache-Control', 'public, max-age=31536000, immutable') })
  app.use('/*', serveStatic({ root: config.staticDir }))
  app.get('*', (c) => c.html(fs.readFileSync(path.join(config.staticDir, 'index.html'), 'utf8')))
}

if (config.prod && isDevMail()) console.warn('[cblp] ATENÇÃO: SMTP não configurado. Os códigos de acesso aparecem só neste log; configure SMTP_HOST antes de liberar para usuários.')

boot().then(() => {
  serve({ fetch: app.fetch, port: config.port }, (info) => console.log(`[cblp] ${config.appEnv} · ${storage.kind} · http://localhost:${info.port}`))
}).catch((e) => { console.error('[cblp] falha ao iniciar', e); process.exit(1) })

export { app }
export const _internal = { get db() { return db }, storage, PgStorage }
