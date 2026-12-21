// API do App CBLP. Toda consulta passa pelo filtro de visibilidade e toda alteração pelas regras do domínio.
// Este módulo não guarda estado entre requisições além de caches que se revalidam no banco: roda igual
// num servidor Node (desenvolvimento, Docker) e em funções serverless (Vercel).
import crypto from 'node:crypto'
import { Hono, type Context } from 'hono'
import { getConnInfo } from '@hono/node-server/conninfo'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { config, isDevMail } from './config'
import type { Storage } from './storage'
import type { Blobs } from './blobs'
import { issueCode, checkCode, sendCodeEmail, signSession, readSession, SESSION_COOKIE, sessionTtl, type SessionPayload } from './auth'
import { type Db, seedDb, productionBaseDb } from '../src/data/db'
import { apply, expireRegistrations, Forbidden, Invalid, ACTIONS, type ActionName, type ActionCtx } from '../src/domain/actions'
import { signupDb, visibleDb } from '../src/domain/visibility'
import { verify } from '../src/domain/verification'
import * as P from '../src/data/permissions'

export const uid = (prefix: string) => `${prefix}_${crypto.randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '0')}${Date.now().toString(36).slice(-3)}`

/** Banco inicial: dados fictícios (homologação) ou estrutura de produção com o primeiro gestor. */
export function initialDb(): Db {
  const db = config.demoData ? seedDb() : productionBaseDb()
  const now = new Date().toISOString()
  if (!config.demoData && config.admin.email) {
    const id = uid('p')
    db.people.push({ id, name: config.admin.name, birth: '', email: config.admin.email.toLowerCase(), phone: '', city: '', uf: 'RJ', cblpId: 'CBLP-000001', status: 'ativo', statusHistory: [{ at: now, by: 'sistema', to: 'ativo', reason: 'Primeiro gestor (configuração inicial)' }], createdAt: now, avatarHue: 215, mfaEnabled: true })
    const cblp = db.institutions.find((i) => i.type === 'confederacao')?.id ?? 'i_cblp'
    db.grants.push({ id: uid('g'), personId: id, profile: 1, institutionId: cblp, scope: 'nacional', status: 'ativo', start: now.slice(0, 10), grantedBy: 'sistema', history: [{ at: now, by: 'sistema', to: 'ativo' }] })
    db.audit.unshift({ id: uid('au'), at: now, actorId: 'sistema', action: 'Banco criado e primeiro gestor cadastrado', target: config.admin.email })
  }
  return db
}

const MAX_VIDEO = 100 * 1024 * 1024
const MAX_DOC = 10 * 1024 * 1024
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|video\/(mp4|quicktime|webm))$/
const BLOCKED = ['suspenso', 'inativo', 'rejeitado']

export function createApp(storage: Storage, blobs: Blobs) {
  let ready: Promise<void> | null = null
  const ensureReady = () => (ready ??= storage.init(initialDb).catch((e) => { ready = null; throw e }))

  const app = new Hono()

  app.use('*', async (c, next) => {
    await next()
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    c.header('X-Frame-Options', 'DENY')
    if (config.prod) c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    if (c.req.path.startsWith('/api/')) c.header('Cache-Control', c.res.headers.get('Cache-Control') ?? 'no-store')
  })

  // Proteção contra requisição forjada (CSRF): alterações só a partir do próprio app ou de origens autorizadas.
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin')
    const okOrigin = (o: string) => o === config.publicUrl || config.allowedOrigins.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) || o === new URL(c.req.url).origin
    if (origin && okOrigin(origin) && origin !== new URL(c.req.url).origin) {
      c.header('Access-Control-Allow-Origin', origin); c.header('Access-Control-Allow-Credentials', 'true'); c.header('Vary', 'Origin')
      c.header('Access-Control-Allow-Headers', 'Content-Type'); c.header('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')
      if (c.req.method === 'OPTIONS') return c.body(null, 204)
    } else if (origin && c.req.method !== 'GET' && !okOrigin(origin)) {
      return c.json({ error: 'Origem não autorizada.' }, 403)
    }
    try { await ensureReady() } catch (e) { console.error('[cblp] banco indisponível', e); return c.json({ error: 'Serviço indisponível no momento. Tente de novo em instantes.' }, 503) }
    await next()
  })

  /** IP de quem acessa. Os cabeçalhos do proxy só valem quando existe um proxy confiável na frente: de outro modo qualquer um os inventa. */
  const ip = (c: Context) => {
    const proxied = config.trustProxy ? c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0].trim() : undefined
    if (proxied) return proxied.slice(0, 60)
    try { return getConnInfo(c).remote.address ?? 'local' } catch { return 'local' }
  }
  async function limited(c: Context, key: string, max: number, windowSec: number) {
    if (config.testMode) return false
    return (await storage.hit(`${key}:${ip(c)}`, windowSec)) > max
  }

  const session = (c: Context): SessionPayload | null => readSession(getCookie(c, SESSION_COOKIE))
  function setSession(c: Context, p: Omit<SessionPayload, 'exp'>, admin = false) {
    const ttl = sessionTtl(admin)
    setCookie(c, SESSION_COOKIE, signSession({ ...p, adm: admin, exp: Date.now() + ttl }), { httpOnly: true, secure: config.prod, sameSite: 'Lax', path: '/', maxAge: Math.floor(ttl / 1000) })
  }
  const isAdminAccount = (db: Db, userId: string) => db.grants.some((g) => g.personId === userId && g.status === 'ativo' && [1, 2, 8, 9].includes(g.profile))

  /** Usuário da sessão, se ainda existe e não foi bloqueado. */
  function currentUser(c: Context, db: Db): string | null {
    const s = session(c)
    if (!s?.uid) return null
    const p = db.people.find((x) => x.id === s.uid)
    if (!p || BLOCKED.includes(p.status)) return null
    return p.id
  }

  const ctx = (c: Context, userId: string, acting?: string): ActionCtx => ({ userId, actingInstitutionId: acting, online: true, now: new Date().toISOString(), uid, ip: ip(c) })

  /** Vencimentos (atestado, registro, filiação) valem a partir da data: conferidos na leitura, no máximo a cada 10 minutos por instância. */
  let expiredAt = 0
  async function readDb(c: Context) {
    const db = await storage.read()
    if (Date.now() - expiredAt < 600_000) return db
    expiredAt = Date.now()
    const run = (d: Db) => { const draft = { ...d }; expireRegistrations(draft, ctx(c, '')); return { db: draft, changed: (Object.keys(draft) as (keyof Db)[]).filter((k) => draft[k] !== d[k]), result: undefined } }
    if (!run(db).changed.length) return db
    await storage.write(run)
    return storage.read()
  }

  /** Dono dos envios: a conta ou, durante o cadastro, o e-mail confirmado. */
  const uploader = (c: Context, db: Db) => { const u = currentUser(c, db); if (u) return u; const e = session(c)?.signupEmail; return e ? `signup:${e}` : null }

  /** Todo arquivo citado numa ação precisa existir, ter chegado inteiro e ser de quem está agindo. O tamanho gravado é o conferido. */
  async function checkFiles(name: ActionName, args: unknown, owner: string) {
    const a = (args ?? {}) as { docs?: { fileId?: string; size?: number }[]; fileId?: string; size?: number; attachment?: { fileId?: string; docId?: string; size?: number } }
    const items: { id?: string; set: (size: number) => void }[] = []
    if (name === 'signup') (Array.isArray(a.docs) ? a.docs : []).forEach((d) => items.push({ id: d?.fileId, set: (n) => { d.size = n } }))
    if (name === 'upsertDocument') items.push({ id: a.fileId, set: (n) => { a.size = n } })
    if ((name === 'createDemand' || name === 'addDemandEvent') && a.attachment) { const t = a.attachment; items.push({ id: name === 'createDemand' ? t.fileId : t.docId, set: (n) => { t.size = n } }) }
    for (const it of items) {
      const meta = typeof it.id === 'string' ? await storage.fileGet(it.id) : null
      if (!meta || meta.status !== 'ok' || meta.ownerId !== owner) throw new Invalid('Envie o arquivo de novo: o anterior não foi recebido.')
      it.set(meta.size)
    }
  }
  const stateFor = (db: Db, userId: string | null, acting?: string) => ({ userId, db: visibleDb(db, userId ?? '', acting), serverTime: new Date().toISOString() })

  app.get('/api/health', async (c) => c.json({ ok: await storage.health(), storage: storage.kind, files: blobs.kind, env: config.appEnv, time: new Date().toISOString() }))

  // Homologação com dados fictícios: lista as contas de demonstração para a tela de entrada. Nunca em produção.
  app.get('/api/demo', async (c) => {
    if (!(config.showCodes && config.demoData)) return c.json({ accounts: [] })
    const db = await storage.read()
    return c.json({ accounts: db.people.filter((p) => !BLOCKED.includes(p.status)).map((p) => ({ id: p.id, name: p.name, email: p.email })) })
  })

  app.get('/api/state', async (c) => {
    const db = await readDb(c)
    const userId = currentUser(c, db)
    if (!userId) { const e = session(c)?.signupEmail; return c.json({ ...stateFor(db, null), ...(e ? { db: signupDb(db) } : {}), signupEmail: e ?? null }) }
    const acting = c.req.query('acting')
    return c.json(stateFor(db, userId, acting && P.representedInstitutions(db, userId).some((i) => i.id === acting) ? acting : undefined))
  })

  app.post('/api/auth/code', async (c) => {
    if (await limited(c, 'code', 8, 15 * 60)) return c.json({ error: 'Muitas tentativas. Espere alguns minutos e tente de novo.' }, 429)
    const { email } = await c.req.json<{ email?: string }>().catch(() => ({ email: '' }))
    const e = String(email ?? '').trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(e) || e.length > 160) return c.json({ error: 'Informe um e-mail válido.' }, 400)
    // Publicado sem serviço de e-mail: melhor dizer do que deixar a pessoa esperando um código que não chega.
    if (config.prod && isDevMail() && !config.showCodes) return c.json({ error: 'O envio de e-mail ainda não foi configurado neste servidor (SMTP_HOST). Avise a equipe técnica da CBLP.' }, 503)
    const { code, wait } = await issueCode(storage, e)
    if (wait) return c.json({ error: `Aguarde ${wait} s para pedir outro código.` }, 429)
    try { await sendCodeEmail(e, code) } catch (err) { console.error('[cblp] falha no envio de e-mail', err); return c.json({ error: 'Não conseguimos enviar o e-mail agora. Tente de novo em instantes.' }, 502) }
    // A resposta é a mesma exista ou não conta com este e-mail. O código só volta na tela em desenvolvimento
    // e em homologação com SHOW_CODES=true (demonstração ao cliente); nunca em produção.
    const show = (isDevMail() && !config.prod && config.appEnv === 'desenvolvimento') || config.showCodes
    return c.json({ ok: true, ...(show ? { devCode: code } : {}) })
  })

  app.post('/api/auth/verify', async (c) => {
    if (await limited(c, 'verify', 20, 15 * 60)) return c.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, 429)
    const { email, code } = await c.req.json<{ email?: string; code?: string }>().catch(() => ({ email: '', code: '' }))
    const e = String(email ?? '').trim().toLowerCase()
    const r = await checkCode(storage, e, String(code ?? ''))
    if (r === 'expired') return c.json({ error: 'Código expirado. Peça um novo.' }, 400)
    if (r === 'locked') return c.json({ error: 'Muitas tentativas erradas. Peça um novo código.' }, 429)
    if (r === 'invalid') return c.json({ error: 'Código incorreto.' }, 400)
    const db = await readDb(c)
    const person = db.people.find((p) => p.email.toLowerCase() === e)
    if (person && BLOCKED.includes(person.status)) return c.json({ error: 'Este cadastro está bloqueado. Fale com a CBLP pelo e-mail de atendimento.' }, 403)
    if (!person) {
      setSession(c, { signupEmail: e }) // e-mail confirmado, sem conta: libera o cadastro com este e-mail
      return c.json({ userId: null, signupEmail: e, db: signupDb(db), serverTime: new Date().toISOString() })
    }
    setSession(c, { uid: person.id }, isAdminAccount(db, person.id))
    await storage.write((d) => apply(d, ctx(c, person.id), 'log', { action: 'Entrou no aplicativo', target: person.name }))
    return c.json(stateFor(await storage.read(), person.id))
  })

  app.post('/api/auth/logout', (c) => { deleteCookie(c, SESSION_COOKIE, { path: '/' }); return c.json({ ok: true }) })

  app.post('/api/action', async (c) => {
    const body = await c.req.json<{ name?: string; args?: unknown; actingInstitutionId?: string }>().catch(() => null)
    if (!body?.name || !Object.prototype.hasOwnProperty.call(ACTIONS, body.name)) return c.json({ error: 'Ação inválida.' }, 400)
    const name = body.name as ActionName
    const db0 = await storage.read()
    let userId = currentUser(c, db0)
    const s = session(c)
    if (name === 'signup') {
      // Cadastro só com e-mail confirmado por código, e com o mesmo e-mail.
      const args = body.args as { person?: { email?: string } }
      if (!s?.signupEmail || String(args?.person?.email ?? '').trim().toLowerCase() !== s.signupEmail) return c.json({ error: 'Confirme seu e-mail antes de criar a conta.' }, 403)
      userId = ''
    } else if (!userId) return c.json({ error: 'Sua sessão terminou. Entre de novo.' }, 401)
    const acting = body.actingInstitutionId && userId && P.representedInstitutions(db0, userId).some((i) => i.id === body.actingInstitutionId) ? body.actingInstitutionId : undefined
    try {
      const owner = name === 'signup' ? `signup:${s!.signupEmail}` : userId!
      await checkFiles(name, body.args, owner)
      const out = await storage.write((db) => apply(db, ctx(c, userId!, acting), name, body.args as never))
      if (name === 'signup') { userId = out as string; await storage.fileReassign(owner, userId); setSession(c, { uid: userId }) }
      const db = await storage.read()
      // Quem revogou um termo obrigatório ou encerrou o próprio registro sai na mesma hora.
      if (BLOCKED.includes(db.people.find((p) => p.id === userId)?.status ?? '')) { deleteCookie(c, SESSION_COOKIE, { path: '/' }); return c.json({ result: out ?? null, ...stateFor(db, null) }) }
      return c.json({ result: out ?? null, ...stateFor(db, userId, acting) })
    } catch (e) {
      if (e instanceof Forbidden) return c.json({ error: e.message }, 403)
      if (e instanceof Invalid) return c.json({ error: e.message }, 400)
      console.error('[cblp] erro na ação', name, e)
      return c.json({ error: 'Não foi possível concluir. Tente de novo.' }, 500)
    }
  })

  // ---------------- arquivos: início, envio direto, conclusão, abertura ----------------

  app.post('/api/upload/start', async (c) => {
    const db = await storage.read()
    const userId = uploader(c, db)
    if (!userId) return c.json({ error: 'Entre com sua conta.' }, 401)
    if (await limited(c, 'upload', 60, 60 * 60)) return c.json({ error: 'Muitos envios seguidos. Tente mais tarde.' }, 429)
    const b = await c.req.json<{ name?: string; type?: string; size?: number }>().catch(() => ({} as { name?: string; type?: string; size?: number }))
    const type = String(b.type ?? ''), size = Number(b.size ?? 0), name = String(b.name ?? 'arquivo').slice(0, 160)
    if (!ALLOWED.test(type)) return c.json({ error: 'Formato não aceito. Envie PDF, JPG, PNG ou vídeo MP4.' }, 400)
    const isVideo = type.startsWith('video/')
    if (!(size > 0) || size > (isVideo ? MAX_VIDEO : MAX_DOC)) return c.json({ error: isVideo ? 'Vídeo vazio ou maior que 100 MB.' : 'Arquivo vazio ou maior que 10 MB.' }, 400)
    const id = uid('f')
    await storage.fileCreate({ id, ownerId: userId, name, mime: type, size, status: 'pendente', createdAt: new Date().toISOString() })
    try {
      return c.json({ fileId: id, upload: await blobs.uploadTarget(id, type) })
    } catch (e) { console.error('[cblp] storage', e); return c.json({ error: 'Não foi possível preparar o envio. Tente de novo.' }, 502) }
  })

  app.put('/api/upload/local/:id', async (c) => {
    if (!blobs.putLocal) return c.json({ error: 'Rota indisponível.' }, 404)
    const db = await storage.read()
    const userId = uploader(c, db)
    const meta = await storage.fileGet(c.req.param('id'))
    if (!userId || !meta || meta.ownerId !== userId || meta.status !== 'pendente') return c.json({ error: 'Envio não autorizado.' }, 403)
    const buf = await c.req.arrayBuffer()
    if (buf.byteLength !== meta.size) return c.json({ error: 'Tamanho diferente do informado.' }, 400)
    await blobs.putLocal(meta.id, buf)
    return c.json({ ok: true })
  })

  app.post('/api/upload/finish', async (c) => {
    const db = await storage.read()
    const userId = uploader(c, db)
    if (!userId) return c.json({ error: 'Entre com sua conta.' }, 401)
    const { fileId } = await c.req.json<{ fileId?: string }>().catch(() => ({ fileId: '' }))
    const meta = fileId ? await storage.fileGet(fileId) : null
    if (!meta || meta.ownerId !== userId) return c.json({ error: 'Arquivo não encontrado.' }, 404)
    if (meta.status === 'ok') return c.json({ fileId: meta.id, size: meta.size, fileName: meta.name })
    const got = await blobs.stat(meta.id)
    if (!got) return c.json({ error: 'O arquivo não chegou. Tente enviar de novo.' }, 400)
    // O endereço de envio aceita qualquer conteúdo: o que não for o arquivo autorizado é apagado.
    if (got.size !== meta.size || (got.mime && got.mime.split(';')[0].trim().toLowerCase() !== meta.mime)) {
      await blobs.remove(meta.id)
      return c.json({ error: 'O arquivo recebido é diferente do informado. Envie de novo.' }, 400)
    }
    await storage.fileMarkOk(meta.id, got.size)
    return c.json({ fileId: meta.id, size: got.size, fileName: meta.name })
  })

  app.get('/api/files/:id', async (c) => {
    const db = await storage.read()
    const userId = currentUser(c, db)
    if (!userId) return c.json({ error: 'Entre com sua conta.' }, 401)
    const id = c.req.param('id')
    const meta = await storage.fileGet(id)
    if (!meta || meta.status !== 'ok') return c.json({ error: 'Arquivo não encontrado.' }, 404)
    // Mesmo controle do registro principal: o arquivo só sai se o documento ou a demanda que o cita é visível.
    const v = visibleDb(db, userId)
    const doc = db.documents.find((d) => d.versions.some((x) => x.fileId === id))
    const inDemand = db.demands.some((d) => d.events.some((e) => e.attachment?.docId === id))
    const allowed = v.documents.some((d) => d.versions.some((x) => x.fileId === id)) || v.demands.some((d) => d.events.some((e) => e.attachment?.docId === id)) || (!doc && !inDemand && meta.ownerId === userId)
    if (!allowed) return c.json({ error: 'Sem permissão para este arquivo.' }, 403)
    const download = c.req.query('baixar') === '1'
    // Cada abertura de documento fica registrada: quem, quando e de qual IP. Sem o registro, o arquivo não sai.
    if (doc) await storage.write((d) => apply(d, ctx(c, userId), 'logDocAccess', { docId: doc.id, action: download ? 'baixou' : 'visualizou' }))
    return blobs.open(id, meta.name, meta.mime, download)
  })

  // ---------------- conferência pública ----------------

  app.get('/api/verificar/:code', async (c) => {
    if (await limited(c, 'verificar', 60, 60)) return c.json({ error: 'Muitas consultas. Tente em instantes.' }, 429)
    return c.json(verify(await readDb(c), c.req.param('code')))
  })

  app.notFound((c) => c.json({ error: 'Rota não encontrada.' }, 404))
  app.onError((e, c) => { console.error('[cblp] erro', e); return c.json({ error: 'Erro inesperado. Tente de novo.' }, 500) })

  return app
}
