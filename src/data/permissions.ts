// Motor de permissões: o acesso depende do perfil, da instituição, do setor, do vínculo vigente e da informação consultada.
// Em produção estas mesmas regras rodam no servidor em cada consulta; no app elas definem telas e ações.
import type { Db } from './db'
import type { Demand, ProfileId, RoleGrant, DocumentRec } from './types'

export interface Ctx {
  db: Db
  userId: string
  actingInstitutionId?: string
}

export const activeGrants = (db: Db, personId: string): RoleGrant[] => db.grants.filter((g) => g.personId === personId && g.status === 'ativo')
export const allGrants = (db: Db, personId: string): RoleGrant[] => db.grants.filter((g) => g.personId === personId)
export const profilesOf = (db: Db, personId: string): ProfileId[] => [...new Set(activeGrants(db, personId).map((g) => g.profile))].sort()
export const has = (c: Ctx, ...p: ProfileId[]) => activeGrants(c.db, c.userId).some((g) => p.includes(g.profile))
export const isStaff = (c: Ctx) => has(c, 1, 2)
export const isGestor = (c: Ctx) => has(c, 1)
export const sectorOf = (c: Ctx) => activeGrants(c.db, c.userId).find((g) => g.profile === 2)?.sectorId

/** Instituições que a pessoa representa (perfis 8 e 9). Sem senha coletiva. */
export const representedInstitutions = (db: Db, personId: string) =>
  db.representations.filter((r) => r.personId === personId && r.status === 'ativo').map((r) => db.institutions.find((i) => i.id === r.institutionId)!).filter(Boolean)

/** Âmbito institucional: federação vê a si e às entidades filiadas; entidade vê a si. */
export function scopeInstitutionIds(c: Ctx): string[] | 'all' {
  if (isStaff(c)) return 'all'
  const inst = c.actingInstitutionId ? [c.actingInstitutionId] : representedInstitutions(c.db, c.userId).map((i) => i.id)
  const out = new Set<string>()
  inst.forEach((id) => {
    out.add(id)
    c.db.institutions.filter((i) => i.parentId === id).forEach((ch) => out.add(ch.id))
  })
  return [...out]
}

export const isGuardianOf = (c: Ctx, subjectId: string, power?: string) =>
  c.db.guardianships.some((g) => g.holderId === c.userId && g.subjectId === subjectId && g.kind === 'responsavel' && g.status === 'ativo' && (!power || g.powers.includes(power)))

export const wardsOf = (c: Ctx) => c.db.guardianships.filter((g) => g.holderId === c.userId && g.kind === 'responsavel' && g.status === 'ativo').map((g) => g.subjectId)

export const isCommissionFor = (c: Ctx, subjectId: string, power = 'ver_treinos') =>
  c.db.guardianships.some((g) => g.holderId === c.userId && g.subjectId === subjectId && g.kind === 'comissao' && g.status === 'ativo' && g.powers.includes(power) && (!g.end || g.end >= new Date().toISOString().slice(0, 10)))

/** Treinador só acessa praticantes com vínculo ativo apontando para ele. */
export const isCoachOf = (c: Ctx, athleteId: string) =>
  c.db.vinculos.some((v) => v.personId === athleteId && v.coachId === c.userId && v.status === 'ativo' && (v.kind === 'atleta' || v.kind === 'iniciante')) && has(c, 5)

export const athletesOfCoach = (c: Ctx) =>
  [...new Set(c.db.vinculos.filter((v) => v.coachId === c.userId && v.status === 'ativo' && (v.kind === 'atleta' || v.kind === 'iniciante')).map((v) => v.personId))]

/** Pessoas cuja ficha (dados não restritos) o usuário pode consultar. */
export function canViewPerson(c: Ctx, personId: string): boolean {
  if (personId === c.userId) return true
  if (isStaff(c)) return true
  if (isGuardianOf(c, personId) || isCoachOf(c, personId) || isCommissionFor(c, personId)) return true
  const scope = scopeInstitutionIds(c)
  if (scope !== 'all' && scope.length && (has(c, 8) || has(c, 9))) {
    return c.db.vinculos.some((v) => v.personId === personId && scope.includes(v.institutionId) && v.status !== 'rejeitado')
  }
  return false
}

/** Dados de treino: praticante, responsável, treinador vinculado e comissão autorizada. Gestão não tem acesso automático. */
export function canViewTraining(c: Ctx, athleteId: string): boolean {
  return athleteId === c.userId || isGuardianOf(c, athleteId, 'ver_treinos') || isCoachOf(c, athleteId) || isCommissionFor(c, athleteId, 'ver_treinos')
}

export const canPrescribe = (c: Ctx, athleteId: string) => isCoachOf(c, athleteId)

/** Documentos restritos (saúde): titular, responsável e Registro/Gestor para análise. */
export function canViewDocument(c: Ctx, d: DocumentRec): boolean {
  if (d.ownerKind === 'pessoa') {
    if (d.ownerId === c.userId || isGuardianOf(c, d.ownerId)) return true
    if (d.restricted) return has(c, 1) || sectorOf(c) === 's_reg'
    return canViewPerson(c, d.ownerId) && (isStaff(c) || has(c, 8, 9))
  }
  if (d.ownerKind === 'instituicao') {
    if (isStaff(c)) return true
    const scope = scopeInstitutionIds(c)
    return scope !== 'all' && scope.includes(d.ownerId)
  }
  return isStaff(c)
}

export const canReviewRegistrations = (c: Ctx) => has(c, 1) || sectorOf(c) === 's_reg'
export const canSeeInternalNotes = (c: Ctx) => isStaff(c)
export const canManageCourses = (c: Ctx) => isStaff(c)
export const canSendAnnouncements = (c: Ctx) => isStaff(c) || c.db.representations.some((r) => r.personId === c.userId && r.status === 'ativo' && r.powers.includes('enviar_comunicados'))
export const canImport = (c: Ctx) => isStaff(c) || c.db.representations.some((r) => r.personId === c.userId && r.status === 'ativo' && r.powers.includes('importar_lote'))
export const canGrantRoles = (c: Ctx) => has(c, 1)

/** Visibilidade de demanda. */
export function canViewDemand(c: Ctx, d: Demand): boolean {
  if (isStaff(c)) return true
  if (d.flow === 'interno') return false
  if (d.authorId === c.userId || d.recipientId === c.userId) return !d.actingInstitutionId || d.authorId === c.userId || representedInstitutions(c.db, c.userId).some((i) => i.id === d.actingInstitutionId)
  if (d.actingInstitutionId && representedInstitutions(c.db, c.userId).some((i) => i.id === d.actingInstitutionId)) return true
  if (isGuardianOf(c, d.authorId, 'abrir_demandas') || (d.recipientId && isGuardianOf(c, d.recipientId))) return true
  return false
}

export function myDemands(c: Ctx): Demand[] {
  return c.db.demands.filter((d) => {
    if (d.flow === 'gestao' && !d.recipientId && !isStaff(c)) return false // registro "pai" de pedido múltiplo
    if (c.actingInstitutionId) return d.actingInstitutionId === c.actingInstitutionId
    return (d.authorId === c.userId && !d.actingInstitutionId) || d.recipientId === c.userId || isGuardianOf(c, d.authorId) || (!!d.recipientId && isGuardianOf(c, d.recipientId))
  })
}

/** Abas inferiores conforme os perfis ativos. */
export function tabsFor(c: Ctx): { key: string; label: string; route: string }[] {
  const tabs = [{ key: 'home', label: 'Início', route: 'home' }, { key: 'demandas', label: 'Demandas', route: 'demandas' }]
  const trains = has(c, 3, 4, 5) || c.db.guardianships.some((g) => g.holderId === c.userId && g.status === 'ativo' && g.powers.includes('ver_treinos'))
  if (trains) tabs.push({ key: 'treinos', label: 'Treinos', route: 'treinos' })
  if (isStaff(c) || has(c, 8, 9)) tabs.push({ key: 'gestao', label: 'Gestão', route: 'gestao' })
  tabs.push({ key: 'cursos', label: 'Cursos', route: 'cursos' })
  if (tabs.length < 5) tabs.push({ key: 'conta', label: 'Conta', route: 'conta' })
  return tabs
}
