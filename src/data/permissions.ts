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

/** Setores do perfil Interno (10, todos ligados à Presidência). */
export const SETOR = { presidencia: 's_pres', secretaria: 's_sec', operacional: 's_oper', tecnico: 's_tec', financeiro: 's_fin', integridade: 's_integ', juridico: 's_jur', integracao: 's_inst', marketing: 's_mkt', projetos: 's_proj' } as const
export const sectorsOf = (c: Ctx) => activeGrants(c.db, c.userId).filter((g) => g.profile === 2 && g.sectorId).map((g) => g.sectorId!)
export const sectorOf = (c: Ctx): string | undefined => sectorsOf(c)[0]
export const inSector = (c: Ctx, ...s: string[]) => sectorsOf(c).some((x) => s.includes(x))
export const isSecretaria = (c: Ctx) => inSector(c, SETOR.secretaria)
/** Funcionário da CBLP (perfis 1 e 2). */
export const isStaffPerson = (db: Db, personId: string) => activeGrants(db, personId).some((g) => g.profile === 1 || g.profile === 2)

/** Instituições que a pessoa representa (perfis 8 e 9). Sem senha coletiva. */
export const representedInstitutions = (db: Db, personId: string) =>
  db.representations.filter((r) => r.personId === personId && r.status === 'ativo').map((r) => db.institutions.find((i) => i.id === r.institutionId)!).filter(Boolean)

/** Instituições em que a pessoa é representante, mesmo com o cadastro ainda em análise: acompanha a situação e envia documentos. */
export const ownInstitutions = (db: Db, personId: string) =>
  db.representations.filter((r) => r.personId === personId && (r.status === 'ativo' || r.status === 'pendente')).map((r) => db.institutions.find((i) => i.id === r.institutionId)!).filter(Boolean)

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
  c.db.vinculos.some((v) => v.personId === athleteId && v.coachId === c.userId && v.status === 'ativo' && v.coachStatus !== 'pendente' && (v.kind === 'atleta' || v.kind === 'iniciante')) && has(c, 5)

export const athletesOfCoach = (c: Ctx) =>
  [...new Set(c.db.vinculos.filter((v) => v.coachId === c.userId && v.status === 'ativo' && v.coachStatus !== 'pendente' && (v.kind === 'atleta' || v.kind === 'iniciante')).map((v) => v.personId))]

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

/** Imagem do documento: titular, responsável (se menor), Gestor e todos os setores do perfil Interno.
 *  Documentos dos funcionários da CBLP: só Gestor, Secretaria e Jurídico. */
export function canViewDocument(c: Ctx, d: DocumentRec): boolean {
  if (d.ownerKind === 'pessoa') {
    if (d.ownerId === c.userId || isGuardianOf(c, d.ownerId)) return true
    if (isStaffPerson(c.db, d.ownerId)) return isGestor(c) || inSector(c, SETOR.secretaria, SETOR.juridico)
    return isStaff(c)
  }
  if (d.ownerKind === 'instituicao') return isStaff(c) || ownInstitutions(c.db, c.userId).some((i) => i.id === d.ownerId)
  return isStaff(c)
}

/** Demais perfis: sabem que o documento existe e se foi conferido, sem ver o arquivo. */
export function canSeeDocumentStatus(c: Ctx, d: DocumentRec): boolean {
  if (canViewDocument(c, d)) return true
  if (d.ownerKind === 'pessoa') return canViewPerson(c, d.ownerId)
  if (d.ownerKind === 'instituicao') { const scope = scopeInstitutionIds(c); return scope === 'all' || scope.includes(d.ownerId) }
  return false
}

/** Validar cadastros é da Secretaria (e do Gestor, que tem acesso total). */
export const canReviewRegistrations = (c: Ctx) => isGestor(c) || isSecretaria(c)
/** Ninguém valida o próprio cadastro, nem o de quem representa. */
export const canReviewPerson = (c: Ctx, personId: string) => canReviewRegistrations(c) && personId !== c.userId && !isGuardianOf(c, personId)
export const canReviewInstitution = (c: Ctx, id: string) => canReviewRegistrations(c) && !c.db.representations.some((r) => r.personId === c.userId && r.institutionId === id && r.status !== 'inativo')
export const canSeeAccessLog = (c: Ctx) => isGestor(c) || inSector(c, SETOR.presidencia, SETOR.integridade)
export const canRequestSuspension = (c: Ctx) => inSector(c, SETOR.integridade)
export const canManageCompetitions = (c: Ctx) => isGestor(c) || inSector(c, SETOR.operacional)
export const canSeeInternalNotes = (c: Ctx) => isStaff(c)
export const canManageCourses = (c: Ctx) => isStaff(c)
export const canSendAnnouncements = (c: Ctx) => isStaff(c) || c.db.representations.some((r) => r.personId === c.userId && r.status === 'ativo' && r.powers.includes('enviar_comunicados'))
export const canImport = (c: Ctx) => isStaff(c) || c.db.representations.some((r) => r.personId === c.userId && r.status === 'ativo' && r.powers.includes('importar_lote'))
export const canGrantRoles = (c: Ctx) => has(c, 1)

/** Setor em que a demanda está. Pedido sem setor está na fila da Secretaria. */
export const demandSector = (d: Demand) => d.sectorId ?? SETOR.secretaria

/** Tarefas: Gestor e Presidência veem as de todos os setores; cada um dos demais vê só as suas. */
function staffSeesDemand(c: Ctx, d: Demand): boolean {
  if (isGestor(c) || inSector(c, SETOR.presidencia, demandSector(d))) return true
  return d.authorId === c.userId || d.assigneeId === c.userId || d.recipientId === c.userId
}

/** Quem executa: o Gestor, o setor da demanda ou o responsável. A Presidência consulta e só executa o que lhe for delegado. */
export function canWorkDemand(c: Ctx, d: Demand): boolean {
  return isStaff(c) && (isGestor(c) || inSector(c, demandSector(d)) || d.assigneeId === c.userId || (d.flow !== 'atendimento' && d.authorId === c.userId))
}

/** Visibilidade de demanda. */
export function canViewDemand(c: Ctx, d: Demand): boolean {
  if (isStaff(c)) return staffSeesDemand(c, d)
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

// ---------------- Mensagens ----------------

export interface Contact { key: string; label: string; hint: string }

const nm = (db: Db, id: string) => db.people.find((p) => p.id === id)?.name ?? '—'
export const partyLabel = (db: Db, key: string): string => {
  const [kind, id] = key.split(':')
  if (kind === 'setor') return db.sectors.find((s) => s.id === id)?.name ?? 'CBLP'
  if (kind === 'inst') return db.institutions.find((i) => i.id === id)?.shortName ?? 'Instituição'
  return nm(db, id)
}

/** De que lado a pessoa pode falar: por si, pelo setor em que trabalha ou pela instituição que representa. */
export function sidesOf(c: Ctx): string[] {
  const out = [...sectorsOf(c).map((s) => `setor:${s}`), ...representedInstitutions(c.db, c.userId).map((i) => `inst:${i.id}`)]
  if (isGestor(c) && !out.length) out.push(`setor:${SETOR.secretaria}`)
  if (has(c, 3, 4, 5, 6, 7) || !out.length) out.push(`pessoa:${c.userId}`)
  return out
}

/** Com quem cada perfil troca mensagens (tabela "Campos por perfil"). */
export function contactsFor(c: Ctx, side: string): Contact[] {
  const { db } = c
  const out = new Map<string, Contact>()
  const add = (key: string, hint: string) => { if (key !== side && !out.has(key)) out.set(key, { key, label: partyLabel(db, key), hint }) }
  const sec = () => add(`setor:${SETOR.secretaria}`, 'CBLP')
  const tec = () => add(`setor:${SETOR.tecnico}`, 'CBLP')
  const active = db.vinculos.filter((v) => v.status === 'ativo')
  const fedOf = (id: string) => { const i = db.institutions.find((x) => x.id === id); return i?.type === 'federacao' ? i.id : i?.parentId }
  const [kind, id] = side.split(':')
  if (kind === 'pessoa') {
    const mine = active.filter((v) => v.personId === id)
    if (has(c, 3)) { sec(); mine.filter((v) => v.kind === 'iniciante').forEach((v) => { if (v.coachId && v.coachStatus !== 'pendente') add(`pessoa:${v.coachId}`, 'Treinador'); add(`inst:${v.institutionId}`, 'Entidade') }) }
    if (has(c, 4)) mine.filter((v) => v.kind === 'atleta').forEach((v) => { if (v.coachId && v.coachStatus !== 'pendente') add(`pessoa:${v.coachId}`, 'Treinador'); const f = fedOf(v.institutionId); if (f) add(`inst:${f}`, 'Federação'); add(`inst:${v.institutionId}`, 'Entidade'); tec() })
    if (has(c, 5)) { athletesOfCoach(c).forEach((a) => add(`pessoa:${a}`, 'Atleta ou iniciante')); mine.filter((v) => v.kind === 'treinador').forEach((v) => { add(`inst:${v.institutionId}`, 'Entidade'); const f = fedOf(v.institutionId); if (f) add(`inst:${f}`, 'Federação') }); sec(); tec() }
    if (has(c, 6)) { mine.filter((v) => v.kind === 'arbitro').forEach((v) => { const f = fedOf(v.institutionId); if (f) add(`inst:${f}`, 'Federação') }); tec() }
    if (has(c, 7)) { attendedBy(c).forEach((a) => { add(`pessoa:${a}`, 'Atleta atendido'); active.filter((v) => v.personId === a && v.coachId && v.coachStatus !== 'pendente').forEach((v) => add(`pessoa:${v.coachId}`, 'Treinador')) }); tec() }
    if (!out.size) sec()
  } else if (kind === 'inst') {
    const inst = db.institutions.find((i) => i.id === id)
    if (inst?.type === 'federacao') {
      sec(); tec()
      const kids = db.institutions.filter((i) => i.parentId === id && i.status === 'ativo')
      kids.forEach((i) => add(`inst:${i.id}`, 'Entidade'))
      const ids = [id, ...kids.map((i) => i.id)]
      active.filter((v) => ids.includes(v.institutionId) && ['treinador', 'atleta', 'arbitro'].includes(v.kind)).forEach((v) => add(`pessoa:${v.personId}`, KIND[v.kind]))
    } else if (inst) {
      if (inst.parentId) add(`inst:${inst.parentId}`, 'Federação')
      tec()
      active.filter((v) => v.institutionId === id && ['treinador', 'atleta', 'iniciante'].includes(v.kind)).forEach((v) => add(`pessoa:${v.personId}`, KIND[v.kind]))
    }
  } else {
    // Setores respondem e iniciam conversa com qualquer cadastro ativo.
    db.institutions.filter((i) => i.type !== 'confederacao' && i.status === 'ativo').forEach((i) => add(`inst:${i.id}`, i.type === 'federacao' ? 'Federação' : 'Entidade'))
    db.people.filter((p) => p.status === 'ativo').forEach((p) => { const g = activeGrants(db, p.id).find((x) => x.profile >= 3 && x.profile <= 7); if (g) add(`pessoa:${p.id}`, KIND[['', '', '', 'iniciante', 'atleta', 'treinador', 'arbitro', 'profissional'][g.profile] ?? 'atleta']) })
  }
  // Quem já escreveu para este lado sempre pode ser respondido.
  db.messages.filter((m) => m.parties.includes(side)).forEach((m) => add(m.parties[0] === side ? m.parties[1] : m.parties[0], 'Conversa em andamento'))
  return [...out.values()]
}
const KIND: Record<string, string> = { atleta: 'Atleta', iniciante: 'Iniciante', treinador: 'Treinador', arbitro: 'Árbitro', profissional: 'Profissional auxiliar' }

/** Conversas visíveis: os lados da pessoa e, como responsável, as do menor. */
export const canSeeThread = (c: Ctx, parties: string[]) => {
  const sides = [...sidesOf(c), `pessoa:${c.userId}`, ...wardsOf(c).map((w) => `pessoa:${w}`)]
  return parties.some((p) => sides.includes(p))
}

// ---------------- Competições e atendimentos ----------------

/** Atletas atendidos por um profissional auxiliar (comissão técnica vigente). */
export const attendedBy = (c: Ctx) => c.db.guardianships.filter((g) => g.kind === 'comissao' && g.holderId === c.userId && g.status === 'ativo' && (!g.end || g.end >= new Date().toISOString().slice(0, 10))).map((g) => g.subjectId)

/** Quem inscreve: a entidade ou o treinador do atleta; a federação, em competição nacional; e o Operacional. */
export function canEnter(c: Ctx, athleteId: string, level: string): boolean {
  if (canManageCompetitions(c) || isCoachOf(c, athleteId)) return true
  const mine = c.db.vinculos.filter((v) => v.personId === athleteId && v.status === 'ativo' && (v.kind === 'atleta' || v.kind === 'iniciante'))
  return representedInstitutions(c.db, c.userId).some((i) => {
    if (i.type !== 'federacao') return mine.some((v) => v.institutionId === i.id)
    return level !== 'estadual' && mine.some((v) => v.institutionId === i.id || c.db.institutions.find((x) => x.id === v.institutionId)?.parentId === i.id)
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
