// Conferência pública de carteirinha e certificado: mostra só o mínimo necessário para validar.
import type { Db } from '../data/db'
import type { Person, RoleGrant } from '../data/types'
import { PROFILES, SITUACAO } from '../data/labels'

/** Código impresso no QR: muda quando a situação muda, então um QR antigo aparece como desatualizado. */
export const verifyCode = (p: Person, g: RoleGrant) => `${p.cblpId}-${g.profile}${p.status.slice(0, 2).toUpperCase()}`

export function validity(db: Db, p: Person, g: RoleGrant) {
  const inst = db.institutions.find((i) => i.id === g.institutionId)
  const medical = db.documents.find((d) => d.ownerId === p.id && d.type.startsWith('Atestado'))
  const dates = [inst?.affiliation?.validUntil, (g.profile === 3 || g.profile === 4) ? medical?.validUntil : undefined].filter(Boolean) as string[]
  return dates.sort()[0]
}

export const abbrev = (name: string) => name.replace(/^(Dra?\.)\s+/, '').split(' ').map((x, i) => (i === 0 ? x : x.length <= 2 ? '' : x[0] + '.')).filter(Boolean).join(' ')

const fmt = (iso?: string) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—')

export type VerifyResult = { ok: false } | { ok: boolean; kind: 'Carteirinha' | 'Certificado'; rows: [string, string][]; note?: string; outdated?: boolean }

export function verify(db: Db, raw: string): VerifyResult {
  const q = raw.trim().toUpperCase()
  if (q.startsWith('CBLP-CERT-')) {
    const cert = db.certificates.find((x) => x.code === q)
    if (!cert) return { ok: false }
    const person = db.people.find((x) => x.id === cert.personId)
    const course = db.courses.find((x) => x.id === cert.courseId)
    if (!person || !course) return { ok: false }
    return { ok: cert.status !== 'invalidado', kind: 'Certificado', rows: [['Titular', abbrev(person.name)], ['Curso', course.title], ['Carga horária', `${cert.hours} h`], ['Emitido em', fmt(cert.issuedAt)], ['Situação', cert.status === 'valido' ? 'Válido' : cert.status === 'corrigido' ? 'Válido (corrigido)' : 'Invalidado']], note: cert.statusNote }
  }
  const m = q.match(/^(CBLP-\d{6})-(\d)([A-Z]{2})$/)
  if (!m) return { ok: false }
  const person = db.people.find((x) => x.cblpId === m[1])
  const g = person && db.grants.find((x) => x.personId === person.id && x.profile === Number(m[2]))
  if (!person || !g) return { ok: false }
  const valid = person.status === 'ativo' && g.status === 'ativo'
  const v = validity(db, person, g)
  return { ok: valid, outdated: verifyCode(person, g) !== q, kind: 'Carteirinha', rows: [['Titular', abbrev(person.name)], ['Função', PROFILES[g.profile].name], ['Instituição', db.institutions.find((i) => i.id === g.institutionId)?.shortName ?? '—'], ['Situação', SITUACAO[person.status === 'ativo' ? g.status : person.status].label], ['Vigência', v ? `até ${fmt(v)}` : 'Indeterminada']] }
}
