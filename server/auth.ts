// Login sem senha: código de 6 dígitos enviado ao e-mail cadastrado. Sessão em cookie assinado (HttpOnly).
// Os códigos ficam no banco (só o hash), então funcionam com várias instâncias do servidor.
import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import { config, isDevMail } from './config'
import type { Storage } from './storage'

const CODE_TTL = 10 * 60_000
const MAX_TRIES = 5
const RESEND_MS = 45_000

const h = (s: string) => crypto.createHmac('sha256', config.sessionSecret).update(s).digest('base64url')

export async function issueCode(st: Storage, email: string): Promise<{ code: string; wait?: number }> {
  const key = email.toLowerCase()
  const prev = await st.codeGet(key)
  if (prev && !config.testMode && Date.now() - prev.sentAt < RESEND_MS) return { code: '', wait: Math.ceil((RESEND_MS - (Date.now() - prev.sentAt)) / 1000) }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  await st.codeSet(key, { hash: h(`${key}:${code}`), expiresAt: Date.now() + CODE_TTL, tries: 0, sentAt: Date.now() })
  return { code }
}

export async function checkCode(st: Storage, email: string, code: string): Promise<'ok' | 'invalid' | 'expired' | 'locked'> {
  const key = email.toLowerCase()
  // A tentativa é contada antes de conferir, numa operação só: chamadas simultâneas não ganham tentativas extras.
  const rec = await st.codeTake(key, MAX_TRIES)
  if (!rec) return (await st.codeGet(key)) ? 'locked' : 'expired'
  if (Date.now() > rec.expiresAt) { await st.codeDelete(key, rec.hash); return 'expired' }
  const a = Buffer.from(rec.hash), b = Buffer.from(h(`${key}:${String(code).trim()}`))
  // O código vale uma vez: só quem consegue apagá-lo entra.
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return (await st.codeDelete(key, rec.hash)) ? 'ok' : 'expired'
  return rec.tries >= MAX_TRIES ? 'locked' : 'invalid'
}

let transport: nodemailer.Transporter | null = null
export async function sendCodeEmail(email: string, code: string) {
  if (isDevMail()) { console.log(`[e-mail de desenvolvimento] código para ${email}: ${code}`); return }
  transport ??= nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined })
  await transport.sendMail({
    from: config.smtp.from, to: email, subject: `${code} é o seu código de acesso ao App CBLP`,
    text: `Seu código de acesso ao App CBLP é ${code}.\n\nEle vale por 10 minutos. Se você não pediu este código, ignore este e-mail.\n\nConfederação Brasileira de Levantamento de Pesos`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0E1A2E"><p style="font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#A9560A;font-weight:bold">App CBLP</p><p>Seu código de acesso é:</p><p style="font-size:34px;font-weight:bold;letter-spacing:.3em;background:#F2F4F8;padding:16px;text-align:center;border-radius:12px">${code}</p><p>Ele vale por 10 minutos. Se você não pediu este código, ignore este e-mail.</p><p style="color:#56647B;font-size:13px">Confederação Brasileira de Levantamento de Pesos</p></div>`,
  })
}

// ---------- sessão ----------

export interface SessionPayload { uid?: string; signupEmail?: string; exp: number; adm?: boolean }

export function signSession(p: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(p)).toString('base64url')
  return `${body}.${h(body)}`
}
export function readSession(token?: string): SessionPayload | null {
  if (!token) return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const a = Buffer.from(sig), b = Buffer.from(h(body))
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionPayload
    return p.exp > Date.now() ? p : null
  } catch { return null }
}

export const SESSION_COOKIE = 'cblp_sessao'
/** Contas administrativas (gestão, equipe, representantes) têm sessão mais curta. */
export const sessionTtl = (admin: boolean) => (admin ? 12 : 24 * 30) * 3600_000
