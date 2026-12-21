// Base das regras de negócio: contexto de quem age, erros, registro de auditoria e avisos.
import type { Db } from '../data/db'
import type { Notification } from '../data/types'
import * as P from '../data/permissions'

export interface ActionCtx {
  userId: string // '' para quem ainda não tem conta (cadastro)
  actingInstitutionId?: string
  online: boolean
  now: string
  uid: (prefix: string) => string
  /** IP de quem age (só o servidor informa): fica nos aceites e no registro de acessos. */
  ip?: string
}

export class Forbidden extends Error {
  status = 403
  constructor(msg = 'Você não tem permissão para esta ação.') { super(msg) }
}
export class Invalid extends Error {
  status = 400
}

export const DAY = 86400000
export const pctx = (db: Db, c: ActionCtx): P.Ctx => ({ db, userId: c.userId, actingInstitutionId: c.actingInstitutionId })
export const need = (ok: unknown, msg?: string) => { if (!ok) throw new Forbidden(msg) }
export const must = <T>(v: T | undefined | null, what: string): T => { if (v == null) throw new Invalid(`${what} não encontrado.`); return v }
export const nameOf = (db: Db, id?: string) => db.people.find((p) => p.id === id)?.name ?? '—'
export const instShort = (db: Db, id?: string) => db.institutions.find((i) => i.id === id)?.shortName ?? '—'
export const staffOf = (db: Db, sectorId?: string) => db.grants.filter((g) => g.status === 'ativo' && g.profile === 2 && (!sectorId || g.sectorId === sectorId)).map((g) => g.personId)
export const guardiansOf = (db: Db, personId: string) => db.guardianships.filter((g) => g.subjectId === personId && g.kind === 'responsavel' && g.status === 'ativo').map((g) => g.holderId)
export const isActiveUser = (db: Db, c: ActionCtx) => { const p = db.people.find((x) => x.id === c.userId); return !!p && p.status !== 'rejeitado' && p.status !== 'suspenso' && p.status !== 'inativo' }
/** Remove o que o banco não aceita (nulos e metades de emoji) e corta sem partir um caractere. */
export const clean = (s: unknown, max = 4000) =>
  [...String(s ?? '').trim()].filter((ch) => ch !== '\u0000' && !(ch.length === 1 && ch >= '\ud800' && ch <= '\udfff')).slice(0, max).join('')
export const repsOf = (db: Db, institutionId?: string) => db.representations.filter((r) => r.institutionId === institutionId && r.status === 'ativo').map((r) => r.personId)
export const today = (c: ActionCtx) => c.now.slice(0, 10)
/** Próxima matrícula nacional: maior número já usado + 1. */
export function nextCblpId(db: Db): string {
  const max = db.people.reduce((m, p) => Math.max(m, Number(p.cblpId.match(/^CBLP-(\d{6})$/)?.[1] ?? 0)), 28100)
  return `CBLP-${String(max + 1).padStart(6, '0')}`
}
export const hueOf = (cblpId: string) => (Number(cblpId.slice(5)) * 47) % 360

export function audit(db: Db, c: ActionCtx, action: string, target: string, detail?: string) {
  db.audit = [{ id: c.uid('au'), at: c.now, actorId: c.userId || 'sistema', actingInstitutionId: c.actingInstitutionId, action, target, detail }, ...db.audit]
}
export function notify(db: Db, c: ActionCtx, personIds: string[], n: Omit<Notification, 'id' | 'personId' | 'at'>) {
  const uniq = [...new Set(personIds)].filter((p) => p && p !== c.userId)
  db.notifications = [...uniq.map((personId) => ({ ...n, id: c.uid('n'), personId, at: c.now })), ...db.notifications]
}
