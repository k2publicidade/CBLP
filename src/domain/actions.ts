// Regras de negócio do App CBLP, independentes de tela e de armazenamento.
// O mesmo código roda no aparelho (modo demonstração) e no servidor (produção).
// Cada ação verifica a permissão de quem age ANTES de alterar o banco: a tela nunca é a única barreira.
import type { Db } from '../data/db'
import type {
  Announcement, Certificate, Course, Demand, DemandEvent, DemandFlow, DemandStatus, DocumentRec, Execution, Notification,
  Plan, PlanItem, Priority, ProfileId, Session, Situacao, VideoUpload, Vinculo, ImportReport, Institution,
} from '../data/types'
import * as P from '../data/permissions'

export interface ActionCtx {
  userId: string // '' para quem ainda não tem conta (cadastro)
  actingInstitutionId?: string
  online: boolean
  now: string
  uid: (prefix: string) => string
}

export class Forbidden extends Error {
  status = 403
  constructor(msg = 'Você não tem permissão para esta ação.') { super(msg) }
}
export class Invalid extends Error {
  status = 400
}

const DAY = 86400000
const pctx = (db: Db, c: ActionCtx): P.Ctx => ({ db, userId: c.userId, actingInstitutionId: c.actingInstitutionId })
const need = (ok: unknown, msg?: string) => { if (!ok) throw new Forbidden(msg) }
const must = <T>(v: T | undefined | null, what: string): T => { if (v == null) throw new Invalid(`${what} não encontrado.`); return v }
const nameOf = (db: Db, id?: string) => db.people.find((p) => p.id === id)?.name ?? '—'
const instShort = (db: Db, id?: string) => db.institutions.find((i) => i.id === id)?.shortName ?? '—'
const staffOf = (db: Db, sectorId?: string) => db.grants.filter((g) => g.status === 'ativo' && g.profile === 2 && (!sectorId || g.sectorId === sectorId)).map((g) => g.personId)
const guardiansOf = (db: Db, personId: string) => db.guardianships.filter((g) => g.subjectId === personId && g.kind === 'responsavel' && g.status === 'ativo').map((g) => g.holderId)
const isActiveUser = (db: Db, c: ActionCtx) => { const p = db.people.find((x) => x.id === c.userId); return !!p && p.status !== 'rejeitado' && p.status !== 'suspenso' && p.status !== 'inativo' }
const clean = (s: unknown, max = 4000) => String(s ?? '').trim().slice(0, max)

export function audit(db: Db, c: ActionCtx, action: string, target: string, detail?: string) {
  db.audit = [{ id: c.uid('au'), at: c.now, actorId: c.userId || 'sistema', actingInstitutionId: c.actingInstitutionId, action, target, detail }, ...db.audit]
}
export function notify(db: Db, c: ActionCtx, personIds: string[], n: Omit<Notification, 'id' | 'personId' | 'at'>) {
  const uniq = [...new Set(personIds)].filter((p) => p && p !== c.userId)
  db.notifications = [...uniq.map((personId) => ({ ...n, id: c.uid('n'), personId, at: c.now })), ...db.notifications]
}

// ---------------- Sessão ----------------

function setActing(db: Db, c: ActionCtx, a: { institutionId?: string }) {
  if (a.institutionId) need(P.representedInstitutions(db, c.userId).some((i) => i.id === a.institutionId), 'Você não representa esta instituição.')
  audit(db, c, a.institutionId ? 'Passou a atuar em nome da instituição' : 'Passou a atuar em nome próprio', a.institutionId ? instShort(db, a.institutionId) : nameOf(db, c.userId))
}

function log(db: Db, c: ActionCtx, a: { action: string; target: string; detail?: string }) {
  need(c.userId)
  // Só registros informativos iniciados pelo usuário (ex.: exportação). Autor e data vêm do servidor.
  const allowed = ['Exportou cadastros (CSV)', 'Exportou os próprios dados (LGPD)', 'Marcou como não duplicado', 'Entrou no aplicativo']
  if (!allowed.includes(a.action)) throw new Invalid('Registro não permitido.')
  audit(db, c, a.action, clean(a.target, 200), a.detail ? clean(a.detail, 400) : undefined)
}

function markRead(db: Db, c: ActionCtx, a: { id: string }) {
  db.notifications = db.notifications.map((n) => (n.id === a.id && n.personId === c.userId && !n.readAt ? { ...n, readAt: c.now } : n))
}
function markAllRead(db: Db, c: ActionCtx) {
  db.notifications = db.notifications.map((n) => (n.personId === c.userId && !n.readAt ? { ...n, readAt: c.now } : n))
}

// ---------------- Fase 1: cadastro e vínculos ----------------

export function defaultPowers(db: Db, institutionId: string) {
  const fed = db.institutions.find((i) => i.id === institutionId)?.type === 'federacao'
  return fed ? ['gerir_vinculos', 'enviar_demandas', 'ver_indicadores', 'importar_lote', 'enviar_comunicados'] : ['gerir_vinculos', 'enviar_demandas', 'ver_indicadores', 'importar_lote']
}

export interface SignupArgs { id?: string; name: string; birth: string; email: string; phone: string; city: string; uf: string; cpf?: string; profile: ProfileId; institutionId: string; coachId?: string; category?: string; guardian?: { name: string; email: string; relation: string } }

function signup(db: Db, c: ActionCtx, p: SignupArgs) {
  if (p.profile === 1 || p.profile === 2) throw new Forbidden('Perfis de gestão e equipe interna são concedidos pela CBLP.')
  if (!/^\S+@\S+\.\S+$/.test(p.email) || clean(p.name).split(' ').length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(p.birth)) throw new Invalid('Dados de cadastro incompletos.')
  if (db.people.some((x) => x.email.toLowerCase() === p.email.toLowerCase())) throw new Invalid('Já existe uma conta com este e-mail.')
  must(db.institutions.find((i) => i.id === p.institutionId), 'Instituição')
  const id = p.id && /^p_[a-z0-9]{6,}$/.test(p.id) && !db.people.some((x) => x.id === p.id) ? p.id : c.uid('p')
  const now = c.now
  const seq = 28100 + db.people.length
  db.people = [...db.people, { id, name: clean(p.name, 120), birth: p.birth, email: clean(p.email, 160), phone: clean(p.phone, 40), city: clean(p.city, 80), uf: clean(p.uf, 2), cpf: p.cpf ? clean(p.cpf, 20) : undefined, cblpId: `CBLP-0${seq}`, status: 'pendente', statusHistory: [{ at: now, by: id, to: 'pendente' }], createdAt: now, lgpdConsentAt: now, avatarHue: (seq * 47) % 360, bodyweightCategory: p.category }]
  db.grants = [...db.grants, { id: c.uid('g'), personId: id, profile: p.profile, institutionId: p.institutionId, status: 'pendente', start: now.slice(0, 10), history: [{ at: now, by: id, to: 'pendente' }] }]
  const kind: Vinculo['kind'] | null = p.profile === 4 ? 'atleta' : p.profile === 3 ? 'iniciante' : p.profile === 5 ? 'treinador' : p.profile === 6 ? 'arbitro' : p.profile === 7 ? 'profissional' : null
  if (kind) db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: id, kind, institutionId: p.institutionId, coachId: p.coachId, category: p.category, start: now.slice(0, 10), status: 'pendente', history: [{ at: now, by: id, to: 'pendente' }], requestedAt: now }]
  if (p.profile === 8 || p.profile === 9) db.representations = [...db.representations, { id: c.uid('r'), personId: id, institutionId: p.institutionId, role: 'Representante', powers: ['enviar_demandas'], start: now.slice(0, 10), status: 'pendente' }]
  const docs: DocumentRec[] = [{ id: c.uid('doc'), ownerKind: 'pessoa', ownerId: id, type: 'Documento de identidade', status: 'pendente', required: true, versions: [] }]
  if (p.profile === 3 || p.profile === 4) docs.push({ id: c.uid('doc'), ownerKind: 'pessoa', ownerId: id, type: 'Atestado médico de aptidão', status: 'pendente', required: true, restricted: true, versions: [] })
  if (p.guardian) docs.push({ id: c.uid('doc'), ownerKind: 'pessoa', ownerId: id, type: 'Autorização do responsável', status: 'pendente', required: true, versions: [] })
  db.documents = [...db.documents, ...docs]
  const c2 = { ...c, userId: id }
  notify(db, c2, staffOf(db, 's_reg'), { kind: 'cadastro', title: 'Novo cadastro aguardando análise', body: `${p.name} solicitou o perfil ${p.profile}.`, route: { name: 'pessoa', id } })
  audit(db, c2, 'Criou conta e aceitou os termos (LGPD)', p.name, p.guardian ? `Responsável informado: ${clean(p.guardian.name, 120)} (${clean(p.guardian.relation, 30)})` : undefined)
  return id
}

const CONTACT_FIELDS = ['phone', 'email', 'address', 'city'] as const
function updatePerson(db: Db, c: ActionCtx, a: { id: string; patch: Record<string, string>; fieldsLabel: string }) {
  const ctx = pctx(db, c)
  need(a.id === c.userId || P.canReviewRegistrations(ctx), 'Você só pode alterar o próprio cadastro.')
  // Atualização simples: só contato. Dados de identificação passam por demanda de correção.
  const patch: Record<string, string> = {}
  for (const k of CONTACT_FIELDS) if (a.patch[k] != null) patch[k] = clean(a.patch[k], 200)
  if (patch.email && db.people.some((p) => p.id !== a.id && p.email.toLowerCase() === patch.email.toLowerCase())) throw new Invalid('Este e-mail já está em uso.')
  db.people = db.people.map((p) => (p.id === a.id ? { ...p, ...patch } : p))
  audit(db, c, 'Atualizou dados cadastrais', nameOf(db, a.id), clean(a.fieldsLabel, 100))
}

function setPersonStatus(db: Db, c: ActionCtx, a: { id: string; to: Situacao; reason?: string }) {
  need(P.canReviewRegistrations(pctx(db, c)))
  const target = must(db.people.find((p) => p.id === a.id), 'Cadastro')
  if (a.to !== 'ativo' && !clean(a.reason)) throw new Invalid('Informe o motivo.')
  db.people = db.people.map((p) => (p.id === a.id ? { ...p, status: a.to, statusHistory: [...p.statusHistory, { at: c.now, by: c.userId, from: p.status, to: a.to, reason: a.reason ? clean(a.reason, 500) : undefined }] } : p))
  if (a.to === 'ativo') {
    db.grants = db.grants.map((g) => (g.personId === a.id && (g.status === 'pendente' || g.status === 'complementacao') && g.profile !== 1 && g.profile !== 2 ? { ...g, status: 'ativo', history: [...g.history, { at: c.now, by: c.userId, to: 'ativo' }] } : g))
    db.representations = db.representations.map((r) => (r.personId === a.id && r.status === 'pendente' ? { ...r, status: 'ativo', powers: defaultPowers(db, r.institutionId) } : r))
  }
  audit(db, c, `Alterou situação para ${a.to}`, target.name, a.reason)
  notify(db, c, [a.id, ...guardiansOf(db, a.id)], { kind: 'cadastro', title: a.to === 'ativo' ? 'Cadastro aprovado' : a.to === 'complementacao' ? 'Seu cadastro precisa de complemento' : 'Situação cadastral alterada', body: a.reason ?? 'Abra para ver os detalhes.', route: { name: 'meu-cadastro' } })
}

function requestVinculo(db: Db, c: ActionCtx, v: { personId: string; kind: Vinculo['kind']; institutionId: string; coachId?: string; category?: string; transferFromId?: string }) {
  const ctx = pctx(db, c)
  need(v.personId === c.userId || P.isGuardianOf(ctx, v.personId) || P.canReviewRegistrations(ctx), 'Você só pode pedir vínculos para você ou para quem representa.')
  must(db.institutions.find((i) => i.id === v.institutionId), 'Instituição')
  if (v.transferFromId) need(db.vinculos.some((x) => x.id === v.transferFromId && x.personId === v.personId && x.status === 'ativo'), 'Vínculo de origem inválido.')
  if (v.coachId) need(db.vinculos.some((x) => x.personId === v.coachId && x.kind === 'treinador' && x.institutionId === v.institutionId && x.status === 'ativo'), 'Treinador sem vínculo nesta instituição.')
  db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: v.personId, kind: v.kind, institutionId: v.institutionId, coachId: v.coachId, category: v.category ? clean(v.category, 60) : undefined, start: c.now.slice(0, 10), status: 'pendente', originVinculoId: v.transferFromId, history: [{ at: c.now, by: c.userId, to: 'pendente', reason: v.transferFromId ? 'Pedido de transferência' : 'Novo vínculo solicitado' }], requestedAt: c.now }]
  audit(db, c, v.transferFromId ? 'Solicitou transferência de vínculo' : 'Solicitou vínculo', nameOf(db, v.personId), instShort(db, v.institutionId))
  notify(db, c, staffOf(db, 's_reg'), { kind: 'cadastro', title: 'Vínculo aguardando análise', body: `${nameOf(db, v.personId)} → ${instShort(db, v.institutionId)}`, route: { name: 'pessoa', id: v.personId } })
}

export function canManageVinculo(ctx: P.Ctx, institutionId: string) {
  if (P.canReviewRegistrations(ctx)) return true
  const scope = P.scopeInstitutionIds(ctx)
  return scope !== 'all' && scope.includes(institutionId) && ctx.db.representations.some((r) => r.personId === ctx.userId && r.status === 'ativo' && r.powers.includes('gerir_vinculos'))
}

function setVinculoStatus(db: Db, c: ActionCtx, a: { id: string; to: Situacao; reason?: string }) {
  const v = must(db.vinculos.find((x) => x.id === a.id), 'Vínculo')
  need(canManageVinculo(pctx(db, c), v.institutionId))
  if (a.to !== 'ativo' && !clean(a.reason)) throw new Invalid('Informe o motivo.')
  db.vinculos = db.vinculos.map((x) => {
    if (x.id === a.id) return { ...x, status: a.to, end: a.to === 'inativo' ? c.now.slice(0, 10) : x.end, history: [...x.history, { at: c.now, by: c.userId, from: x.status, to: a.to, reason: a.reason }] }
    // Transferência aprovada: encerra o vínculo de origem sem apagar o histórico.
    if (a.to === 'ativo' && v.originVinculoId === x.id && x.status === 'ativo') return { ...x, status: 'inativo', end: c.now.slice(0, 10), history: [...x.history, { at: c.now, by: c.userId, from: x.status, to: 'inativo', reason: 'Transferência aprovada' }] }
    return x
  })
  audit(db, c, `Vínculo ${a.to === 'ativo' ? 'aprovado' : a.to === 'inativo' ? 'encerrado' : a.to}`, nameOf(db, v.personId), a.reason)
  const origin = db.vinculos.find((x) => x.id === v.originVinculoId)
  const revokedCoach = a.to === 'inativo' ? v.coachId : a.to === 'ativo' && origin?.coachId !== v.coachId ? origin?.coachId : undefined
  if (revokedCoach) audit(db, c, 'Acesso do treinador revogado', nameOf(db, revokedCoach), `Treinos de ${nameOf(db, v.personId)}; dados locais marcados para limpeza`)
  notify(db, c, [v.personId], { kind: 'cadastro', title: 'Atualização de vínculo', body: `${instShort(db, v.institutionId)}: ${a.to}`, route: { name: 'vinculos' } })
}

function grantRole(db: Db, c: ActionCtx, a: { personId: string; profile: ProfileId; institutionId: string; sectorId?: string }) {
  need(P.canGrantRoles(pctx(db, c)), 'Só a gestão concede funções.')
  must(db.people.find((p) => p.id === a.personId), 'Pessoa')
  db.grants = [...db.grants, { id: c.uid('g'), personId: a.personId, profile: a.profile, institutionId: a.institutionId, sectorId: a.sectorId, status: 'ativo', start: c.now.slice(0, 10), grantedBy: c.userId, history: [{ at: c.now, by: c.userId, to: 'ativo' }] }]
  audit(db, c, 'Concedeu perfil', nameOf(db, a.personId), `Perfil ${a.profile}${a.sectorId ? ' · ' + db.sectors.find((s) => s.id === a.sectorId)?.name : ''}`)
}

function setGrantStatus(db: Db, c: ActionCtx, a: { grantId: string; to: Situacao; reason?: string }) {
  need(P.canGrantRoles(pctx(db, c)), 'Só a gestão altera funções.')
  const g = must(db.grants.find((x) => x.id === a.grantId), 'Função')
  need(g.personId !== c.userId, 'Ninguém altera as próprias funções.')
  db.grants = db.grants.map((x) => (x.id === a.grantId ? { ...x, status: a.to, end: a.to === 'inativo' ? c.now.slice(0, 10) : x.end, history: [...x.history, { at: c.now, by: c.userId, from: x.status, to: a.to, reason: a.reason }] } : x))
  audit(db, c, a.to === 'inativo' ? 'Revogou perfil' : `Perfil ${a.to}`, nameOf(db, g.personId), `Perfil ${g.profile}${a.reason ? ' · ' + a.reason : ''}`)
}

function upsertDocument(db: Db, c: ActionCtx, d: { docId?: string; id?: string; ownerKind: DocumentRec['ownerKind']; ownerId: string; type: string; fileName: string; size: number; fileId?: string; validUntil?: string; restricted?: boolean; note?: string }) {
  const ctx = pctx(db, c)
  const existing = d.docId ? must(db.documents.find((x) => x.id === d.docId), 'Documento') : undefined
  const ownerKind = existing?.ownerKind ?? d.ownerKind, ownerId = existing?.ownerId ?? d.ownerId
  if (ownerKind === 'pessoa') need(ownerId === c.userId || P.isGuardianOf(ctx, ownerId) || P.canReviewRegistrations(ctx), 'Você só envia documentos seus ou de quem representa.')
  else if (ownerKind === 'instituicao') need(P.isStaff(ctx) || P.representedInstitutions(db, c.userId).some((i) => i.id === ownerId), 'Só representantes enviam documentos da instituição.')
  else need(P.isStaff(ctx))
  if (!(d.size > 0 && d.size <= 10 * 1024 * 1024)) throw new Invalid('Arquivo vazio ou maior que 10 MB.')
  const file = { fileName: clean(d.fileName, 160), size: d.size, at: c.now, by: c.userId, note: d.note ? clean(d.note, 200) : undefined, fileId: d.fileId }
  let id = existing?.id ?? (d.id && !db.documents.some((x) => x.id === d.id) ? d.id : c.uid('doc'))
  if (existing) {
    const v = (existing.versions.at(-1)?.v ?? 0) + 1
    db.documents = db.documents.map((x) => (x.id === existing.id ? { ...x, status: 'em_analise', validUntil: d.validUntil ?? x.validUntil, versions: [...x.versions, { v, ...file }], reviewNote: undefined } : x))
  } else {
    db.documents = [...db.documents, { id, ownerKind, ownerId, type: clean(d.type, 80), status: 'em_analise', validUntil: d.validUntil, restricted: d.restricted, versions: [{ v: 1, ...file }] }]
  }
  audit(db, c, 'Enviou documento', existing?.type ?? d.type, file.fileName)
  notify(db, c, staffOf(db, 's_reg'), { kind: 'documento', title: 'Documento para análise', body: `${existing?.type ?? d.type} — ${ownerKind === 'pessoa' ? nameOf(db, ownerId) : instShort(db, ownerId)}`, route: ownerKind === 'pessoa' ? { name: 'pessoa', id: ownerId } : { name: 'instituicao', id: ownerId } })
  return id
}

function reviewDocument(db: Db, c: ActionCtx, a: { docId: string; to: DocumentRec['status']; note?: string }) {
  need(P.canReviewRegistrations(pctx(db, c)), 'Só o Registro analisa documentos.')
  const d = must(db.documents.find((x) => x.id === a.docId), 'Documento')
  if (a.to === 'rejeitado' && !clean(a.note)) throw new Invalid('Diga o que precisa ser corrigido.')
  db.documents = db.documents.map((x) => (x.id === a.docId ? { ...x, status: a.to, reviewNote: a.note, reviewedBy: c.userId } : x))
  audit(db, c, `Documento ${a.to === 'aprovado' ? 'aprovado' : 'rejeitado'}`, d.type, a.note)
  const owners = d.ownerKind === 'pessoa' ? [d.ownerId, ...guardiansOf(db, d.ownerId)] : db.representations.filter((r) => r.institutionId === d.ownerId && r.status === 'ativo').map((r) => r.personId)
  notify(db, c, owners, { kind: 'documento', title: a.to === 'aprovado' ? `${d.type} aprovado` : `${d.type} precisa ser reenviado`, body: a.note ?? 'Veja os detalhes no app.', route: d.ownerKind === 'pessoa' ? { name: 'documentos' } : { name: 'minha-instituicao' } })
}

function importBatch(db: Db, c: ActionCtx, a: { report: Omit<ImportReport, 'id' | 'at' | 'by'>; people: { name: string; birth: string; email: string; category?: string }[] }) {
  const ctx = pctx(db, c)
  need(P.canImport(ctx))
  const scope = P.scopeInstitutionIds(ctx)
  need(scope === 'all' || scope.includes(a.report.institutionId), 'Instituição fora do seu âmbito.')
  if (a.people.length > 2000) throw new Invalid('Lote muito grande: divida em arquivos de até 2.000 linhas.')
  const uf = db.institutions.find((x) => x.id === a.report.institutionId)?.uf ?? ''
  a.people.forEach((np, i) => {
    if (!clean(np.name) || !/^\d{4}-\d{2}-\d{2}$/.test(np.birth)) return
    const id = c.uid('p')
    // Importação nunca ativa funções privilegiadas nem representações: tudo entra pendente.
    db.people = [...db.people, { id, name: clean(np.name, 120), birth: np.birth, email: clean(np.email, 160), phone: '', city: '', uf, cblpId: `CBLP-0${28300 + db.people.length + i}`, status: 'pendente', statusHistory: [{ at: c.now, by: c.userId, to: 'pendente', reason: 'Importação em lote' }], createdAt: c.now, avatarHue: (i * 47) % 360, bodyweightCategory: np.category }]
    db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: id, kind: 'atleta', institutionId: a.report.institutionId, category: np.category, start: c.now.slice(0, 10), status: 'pendente', history: [{ at: c.now, by: c.userId, to: 'pendente', reason: 'Importação em lote' }], requestedAt: c.now }]
  })
  db.imports = [{ ...a.report, fileName: clean(a.report.fileName, 160), id: c.uid('imp'), at: c.now, by: c.userId }, ...db.imports]
  audit(db, c, 'Importou cadastros em lote', a.report.fileName, `${a.report.accepted} aceitos · ${a.report.rejected} rejeitados · ${a.report.review} em revisão`)
  notify(db, c, staffOf(db, 's_reg'), { kind: 'cadastro', title: 'Lote importado para análise', body: `${a.report.accepted + a.report.review} cadastros de ${instShort(db, a.report.institutionId)}`, route: { name: 'cadastros' } })
}

function createInstitution(db: Db, c: ActionCtx, a: { id?: string; name: string; shortName: string; type: Institution['type']; cnpj?: string; uf: string; city: string; parentId?: string; email?: string; phone?: string; affiliationUntil?: string }) {
  const ctx = pctx(db, c)
  const gestor = P.has(ctx, 1) || P.canReviewRegistrations(ctx)
  const scope = P.scopeInstitutionIds(ctx)
  if (a.type === 'confederacao') throw new Forbidden('Já existe a confederação.')
  if (a.type === 'federacao') need(gestor, 'Só a CBLP cadastra federações.')
  else need(gestor || (P.has(ctx, 8) && !!a.parentId && scope !== 'all' && scope.includes(a.parentId)), 'Cadastre entidades só na sua federação.')
  if (clean(a.name).length < 3 || clean(a.shortName).length < 2 || !/^[A-Z]{2}$/.test(a.uf)) throw new Invalid('Preencha nome, sigla e UF.')
  if (a.cnpj && db.institutions.some((i) => i.cnpj && i.cnpj.replace(/\D/g, '') === a.cnpj!.replace(/\D/g, ''))) throw new Invalid('Já existe instituição com este CNPJ.')
  const parentId = a.type === 'federacao' ? db.institutions.find((i) => i.type === 'confederacao')?.id : a.parentId
  if (a.type !== 'federacao') need(db.institutions.some((i) => i.id === parentId && i.type === 'federacao'), 'Escolha a federação.')
  const id = a.id && /^i_[a-z0-9]{6,}$/.test(a.id) && !db.institutions.some((i) => i.id === a.id) ? a.id : c.uid('i')
  db.institutions = [...db.institutions, { id, name: clean(a.name, 160), shortName: clean(a.shortName, 40), type: a.type, cnpj: a.cnpj ? clean(a.cnpj, 20) : undefined, uf: a.uf, city: clean(a.city, 80), parentId, email: a.email ? clean(a.email, 160) : undefined, phone: a.phone ? clean(a.phone, 40) : undefined, status: gestor ? 'ativo' : 'pendente', affiliation: a.affiliationUntil ? { status: gestor ? 'ativo' : 'pendente', validUntil: a.affiliationUntil } : undefined }]
  audit(db, c, 'Cadastrou instituição', clean(a.shortName, 40), `${a.type} · ${a.city}/${a.uf}`)
  if (!gestor) notify(db, c, staffOf(db, 's_reg'), { kind: 'cadastro', title: 'Instituição aguardando análise', body: clean(a.name, 120), route: { name: 'instituicao', id } })
  return id
}

function setInstitutionStatus(db: Db, c: ActionCtx, a: { id: string; to: Situacao; reason?: string; affiliationUntil?: string }) {
  need(P.has(pctx(db, c), 1) || P.canReviewRegistrations(pctx(db, c)), 'Só a CBLP altera a situação de instituições.')
  const inst = must(db.institutions.find((i) => i.id === a.id), 'Instituição')
  if (a.to !== 'ativo' && !clean(a.reason)) throw new Invalid('Informe o motivo.')
  db.institutions = db.institutions.map((i) => (i.id === a.id ? { ...i, status: a.to, affiliation: a.affiliationUntil ? { status: a.to, validUntil: a.affiliationUntil } : i.affiliation ? { ...i.affiliation, status: a.to } : undefined } : i))
  audit(db, c, `Instituição ${a.to}`, inst.shortName, a.reason)
}

function invitePerson(db: Db, c: ActionCtx, a: { id?: string; name: string; email: string; profile: ProfileId; institutionId: string; sectorId?: string; role?: string }) {
  const ctx = pctx(db, c)
  need(P.has(ctx, 1) || P.canReviewRegistrations(ctx), 'Só a CBLP convida pessoas.')
  if ((a.profile === 1 || a.profile === 2) && !P.has(ctx, 1)) throw new Forbidden('Só o gestor inclui pessoas na gestão ou na equipe interna.')
  const email = clean(a.email, 160).toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email) || clean(a.name).split(' ').length < 2) throw new Invalid('Informe nome completo e e-mail.')
  if (db.people.some((p) => p.email.toLowerCase() === email)) throw new Invalid('Já existe uma conta com este e-mail.')
  must(db.institutions.find((i) => i.id === a.institutionId), 'Instituição')
  if (a.profile === 2) must(db.sectors.find((s) => s.id === a.sectorId), 'Setor')
  const id = a.id && /^p_[a-z0-9]{6,}$/.test(a.id) && !db.people.some((p) => p.id === a.id) ? a.id : c.uid('p')
  const seq = 28100 + db.people.length
  db.people = [...db.people, { id, name: clean(a.name, 120), birth: '', email, phone: '', city: '', uf: db.institutions.find((i) => i.id === a.institutionId)?.uf ?? '', cblpId: `CBLP-0${seq}`, status: 'ativo', statusHistory: [{ at: c.now, by: c.userId, to: 'ativo', reason: 'Convite da CBLP' }], createdAt: c.now, avatarHue: (seq * 47) % 360, mfaEnabled: [1, 2, 8, 9].includes(a.profile) }]
  db.grants = [...db.grants, { id: c.uid('g'), personId: id, profile: a.profile, institutionId: a.institutionId, sectorId: a.profile === 2 ? a.sectorId : undefined, scope: a.profile === 1 || a.profile === 2 ? 'nacional' : undefined, status: 'ativo', start: c.now.slice(0, 10), grantedBy: c.userId, history: [{ at: c.now, by: c.userId, to: 'ativo', reason: 'Convite' }] }]
  if (a.profile === 8 || a.profile === 9) db.representations = [...db.representations, { id: c.uid('r'), personId: id, institutionId: a.institutionId, role: clean(a.role ?? 'Representante', 60), powers: defaultPowers(db, a.institutionId), start: c.now.slice(0, 10), status: 'ativo' }]
  audit(db, c, 'Convidou pessoa', clean(a.name, 120), `Perfil ${a.profile} · ${instShort(db, a.institutionId)}`)
  return id
}

// ---------------- Fase 2: demandas ----------------

export interface CreateDemandArgs { id?: string; flow: DemandFlow; type: string; subject: string; description: string; priority: Priority; recipients?: string[]; assigneeId?: string; sectorId?: string; attachment?: { fileName: string; size: number; fileId?: string } }

function nextProtocol(db: Db) {
  const max = db.demands.reduce((m, d) => Math.max(m, Number(d.protocol.match(/CBLP-\d{4}-0*(\d+)/)?.[1] ?? 0)), 4800)
  return `CBLP-${new Date().getFullYear()}-${String(max + 1).padStart(6, '0')}`
}

function createDemand(db: Db, c: ActionCtx, d: CreateDemandArgs) {
  const ctx = pctx(db, c)
  need(c.userId && isActiveUser(db, c) || db.people.some((p) => p.id === c.userId && p.status === 'pendente' || p.id === c.userId && p.status === 'complementacao'), 'Entre com sua conta para abrir solicitações.')
  if (d.flow !== 'atendimento') need(P.isStaff(ctx), 'Só a equipe interna abre este tipo de demanda.')
  if (c.actingInstitutionId) need(P.representedInstitutions(db, c.userId).some((i) => i.id === c.actingInstitutionId), 'Você não representa esta instituição.')
  const t = must(db.demandTypes.find((x) => x.id === d.type), 'Tipo de demanda')
  const subject = clean(d.subject, 140), description = clean(d.description, 4000)
  if (subject.length < 4 || description.length < 5) throw new Invalid('Preencha assunto e descrição.')
  const priority: Priority = P.isStaff(ctx) ? d.priority : d.priority === 'alta' ? 'alta' : 'normal'
  let recipients = (d.recipients ?? []).filter((r) => db.people.some((p) => p.id === r))
  if (d.flow === 'gestao') { recipients = recipients.filter((r) => P.canViewPerson(ctx, r)); if (!recipients.length) throw new Invalid('Escolha ao menos um destinatário.') }
  if (d.flow === 'interno' && d.assigneeId) need(staffOf(db).includes(d.assigneeId) || db.grants.some((g) => g.personId === d.assigneeId && g.profile === 1 && g.status === 'ativo'), 'Responsável precisa ser da equipe interna.')
  const id = d.id && /^d_[a-z0-9]{6,}$/.test(d.id) && !db.demands.some((x) => x.id === d.id) ? d.id : c.uid('d')
  const dueAt = new Date(new Date(c.now).getTime() + t.slaDays * DAY).toISOString()
  const protocol = nextProtocol(db)
  const acting = c.actingInstitutionId
  const base: Demand = {
    id, protocol, flow: d.flow, authorId: c.userId, actingInstitutionId: acting, type: d.type, subject, description,
    sectorId: d.sectorId ?? (d.flow === 'atendimento' ? undefined : t.sectorId), assigneeId: d.flow === 'interno' ? d.assigneeId : undefined, priority, dueAt,
    status: d.flow === 'interno' && d.assigneeId ? 'atendimento' : d.flow === 'gestao' ? 'atendimento' : 'aberta', createdAt: c.now, updatedAt: c.now,
    events: [{ id: c.uid('e'), at: c.now, by: c.userId, kind: 'criada', text: acting ? `Solicitação registrada em nome de ${instShort(db, acting)}.` : recipients.length > 1 ? `Pedido enviado a ${recipients.length} destinatários.` : 'Solicitação registrada.', visibility: d.flow === 'interno' ? 'interna' : 'publica' }],
  }
  if (d.attachment) base.events.push({ id: c.uid('e'), at: c.now, by: c.userId, kind: 'anexo', visibility: d.flow === 'interno' ? 'interna' : 'publica', attachment: { fileName: clean(d.attachment.fileName, 160), size: d.attachment.size, docId: d.attachment.fileId } })
  const list: Demand[] = [base]
  if (d.flow === 'gestao') {
    if (recipients.length === 1) { base.recipientId = recipients[0]; base.status = 'aguardando_complemento' }
    else recipients.forEach((r, i) => list.push({ ...base, id: `${id}_${i + 1}`, parentId: id, protocol: `${protocol}-${i + 1}`, recipientId: r, status: 'aguardando_complemento', events: [{ id: c.uid('e'), at: c.now, by: c.userId, kind: 'criada', text: 'Pedido recebido.', visibility: 'publica' }] }))
    recipients.forEach((r, i) => notify(db, c, [r, ...guardiansOf(db, r)], { kind: 'demanda', title: `Pedido da ${acting ? instShort(db, acting) : 'CBLP'}: ${subject}`, body: 'Responda pelo app até o prazo indicado.', route: { name: 'demanda', id: recipients.length === 1 ? id : `${id}_${i + 1}` } }))
  }
  if (d.flow === 'atendimento') notify(db, c, staffOf(db, 's_atend'), { kind: 'demanda', title: 'Nova solicitação na fila', body: `${protocol} · ${subject}`, route: { name: 'demanda', id } })
  if (d.flow === 'interno' && d.assigneeId) notify(db, c, [d.assigneeId], { kind: 'demanda', title: 'Atividade interna atribuída a você', body: subject, route: { name: 'demanda', id } })
  db.demands = [...list, ...db.demands]
  audit(db, c, 'Abriu demanda', protocol, subject)
  return id
}

const isParticipant = (ctx: P.Ctx, d: Demand) => d.authorId === ctx.userId || d.recipientId === ctx.userId || P.isGuardianOf(ctx, d.authorId) || (!!d.recipientId && P.isGuardianOf(ctx, d.recipientId)) || (!!d.actingInstitutionId && P.representedInstitutions(ctx.db, ctx.userId).some((i) => i.id === d.actingInstitutionId))

function addDemandEvent(db: Db, c: ActionCtx, a: { id: string; kind: DemandEvent['kind']; text?: string; visibility: DemandEvent['visibility']; attachment?: DemandEvent['attachment'] }) {
  const ctx = pctx(db, c)
  const d = must(db.demands.find((x) => x.id === a.id), 'Demanda')
  need(P.canViewDemand(ctx, d))
  if (a.visibility === 'interna') need(P.canSeeInternalNotes(ctx), 'Só a equipe interna registra notas internas.')
  if (!['mensagem', 'nota', 'anexo'].includes(a.kind)) throw new Invalid('Tipo de registro inválido.')
  if (d.status === 'concluida' || d.status === 'cancelada') need(P.isStaff(ctx), 'Demanda encerrada. Peça a reabertura.')
  const staff = P.isStaff(ctx)
  db.demands = db.demands.map((x) => (x.id === a.id ? { ...x, updatedAt: c.now, firstResponseAt: x.firstResponseAt ?? (staff && a.visibility === 'publica' && x.authorId !== c.userId ? c.now : undefined), events: [...x.events, { id: c.uid('e'), at: c.now, by: c.userId, kind: a.kind, text: a.text ? clean(a.text, 4000) : undefined, visibility: a.visibility, attachment: a.attachment ? { fileName: clean(a.attachment.fileName, 160), size: a.attachment.size, docId: a.attachment.docId } : undefined }] } : x))
  if (a.visibility === 'publica') {
    const targets = [d.authorId, d.recipientId, d.assigneeId].filter(Boolean) as string[]
    notify(db, c, targets, { kind: 'demanda', title: `Nova ${a.kind === 'anexo' ? 'resposta com anexo' : 'mensagem'} no protocolo ${d.protocol.slice(-6)}`, body: a.text?.slice(0, 80) ?? a.attachment?.fileName ?? '', route: { name: 'demanda', id: a.id } })
  }
  audit(db, c, a.visibility === 'interna' ? 'Registrou nota interna' : 'Respondeu demanda', d.protocol)
}

function changeDemandStatus(db: Db, c: ActionCtx, a: { id: string; to: DemandStatus; text: string; visibility?: DemandEvent['visibility'] }) {
  const ctx = pctx(db, c)
  const d = must(db.demands.find((x) => x.id === a.id), 'Demanda')
  const staff = P.isStaff(ctx)
  if (!staff) {
    need(isParticipant(ctx, d))
    const closed = d.status === 'concluida' || d.status === 'cancelada'
    const ownCancel = a.to === 'cancelada' && !closed && d.authorId === c.userId && d.flow === 'atendimento'
    const answerComplement = d.status === 'aguardando_complemento' && a.to === 'atendimento'
    need(ownCancel || answerComplement, 'Você não pode mudar a situação desta demanda.')
  }
  if (a.to === 'aguardando_decisao') need(staff)
  if (d.status === 'aguardando_decisao' && (a.to === 'concluida' || a.to === 'cancelada') && d.assigneeId && d.assigneeId !== c.userId) need(P.isGestor(ctx), 'A decisão cabe a quem recebeu o encaminhamento.')
  const text = clean(a.text, 2000)
  if (['concluida', 'cancelada', 'aguardando_complemento'].includes(a.to) && text.length < 3) throw new Invalid('Registre o motivo ou o resultado.')
  if ((d.status === 'concluida' || d.status === 'cancelada') && a.to !== d.status && text.length < 3) throw new Invalid('Reabertura exige motivo.')
  // Ao sair de "aguardando complemento", o prazo volta a contar e é estendido pelo tempo suspenso.
  const pausedAt = d.status === 'aguardando_complemento' && a.to !== 'aguardando_complemento' ? [...d.events].reverse().find((e) => e.to === 'aguardando_complemento')?.at ?? d.updatedAt : undefined
  const dueAt = pausedAt ? new Date(new Date(d.dueAt).getTime() + (new Date(c.now).getTime() - new Date(pausedAt).getTime())).toISOString() : d.dueAt
  const vis = staff ? a.visibility ?? 'publica' : 'publica'
  db.demands = db.demands.map((x) => (x.id === a.id ? { ...x, dueAt, status: a.to, updatedAt: c.now, closedAt: a.to === 'concluida' || a.to === 'cancelada' ? c.now : undefined, slaPaused: a.to === 'aguardando_complemento', events: [...x.events, { id: c.uid('e'), at: c.now, by: c.userId, kind: 'status', text, visibility: vis, from: x.status, to: a.to }] } : x))
  // Pedido a vários destinatários: concluir um acompanhamento nunca conclui os demais.
  audit(db, c, `Demanda: ${d.status} → ${a.to}`, d.protocol, text)
  if (vis === 'publica') notify(db, c, [d.authorId, d.recipientId, ...(d.recipientId ? guardiansOf(db, d.recipientId) : [])].filter(Boolean) as string[], { kind: 'demanda', title: `Protocolo ${d.protocol.slice(-6)}: situação atualizada`, body: text, route: { name: 'demanda', id: a.id } })
}

function assignDemand(db: Db, c: ActionCtx, a: { id: string; sectorId: string; assigneeId?: string; priority?: Priority }) {
  need(P.isStaff(pctx(db, c)), 'Só a equipe interna faz triagem.')
  const d = must(db.demands.find((x) => x.id === a.id), 'Demanda')
  const sector = must(db.sectors.find((s) => s.id === a.sectorId), 'Setor').name
  if (a.assigneeId) need(staffOf(db).includes(a.assigneeId) || db.grants.some((g) => g.personId === a.assigneeId && g.profile === 1 && g.status === 'ativo'), 'Responsável precisa ser da equipe interna.')
  const to: DemandStatus = a.assigneeId ? 'atendimento' : 'triagem'
  db.demands = db.demands.map((x) => (x.id === a.id ? { ...x, sectorId: a.sectorId, assigneeId: a.assigneeId, priority: a.priority ?? x.priority, status: x.status === 'aberta' || x.status === 'triagem' ? to : x.status, updatedAt: c.now, events: [...x.events, { id: c.uid('e'), at: c.now, by: c.userId, kind: 'atribuicao', text: `Setor ${sector}${a.assigneeId ? ', responsável ' + nameOf(db, a.assigneeId) : ''}.`, visibility: 'publica', from: x.status, to: x.status === 'aberta' || x.status === 'triagem' ? to : x.status }] } : x))
  if (a.assigneeId) notify(db, c, [a.assigneeId], { kind: 'demanda', title: 'Demanda atribuída a você', body: `${d.protocol} · ${d.subject}`, route: { name: 'demanda', id: a.id } })
  audit(db, c, 'Triagem e atribuição', d.protocol, `${sector}${a.assigneeId ? ' · ' + nameOf(db, a.assigneeId) : ''}`)
}

function forwardDemand(db: Db, c: ActionCtx, a: { id: string; toPersonId: string; text: string }) {
  need(P.isStaff(pctx(db, c)), 'Só a equipe interna encaminha.')
  const d = must(db.demands.find((x) => x.id === a.id), 'Demanda')
  need(db.grants.some((g) => g.personId === a.toPersonId && g.profile === 1 && g.status === 'ativo'), 'Encaminhe a um gestor.')
  db.demands = db.demands.map((x) => (x.id === a.id ? { ...x, status: 'aguardando_decisao', assigneeId: a.toPersonId, updatedAt: c.now, events: [...x.events, { id: c.uid('e'), at: c.now, by: c.userId, kind: 'encaminhamento', text: `Encaminhada a ${nameOf(db, a.toPersonId)} para decisão.`, visibility: 'publica', from: x.status, to: 'aguardando_decisao' }, ...(clean(a.text) ? [{ id: c.uid('e'), at: c.now, by: c.userId, kind: 'nota' as const, text: clean(a.text, 2000), visibility: 'interna' as const }] : [])] } : x))
  notify(db, c, [a.toPersonId], { kind: 'demanda', title: 'Decisão pendente', body: `${d.protocol} · ${d.subject}`, route: { name: 'demanda', id: a.id } })
  audit(db, c, 'Encaminhou demanda para decisão', d.protocol, nameOf(db, a.toPersonId))
}

function markDemandRead(db: Db, c: ActionCtx, a: { id: string }) {
  const d = db.demands.find((x) => x.id === a.id)
  if (!d || d.recipientId !== c.userId || d.events.some((e) => e.kind === 'leitura' && e.by === c.userId)) return
  db.demands = db.demands.map((x) => (x.id === a.id ? { ...x, events: [...x.events, { id: c.uid('e'), at: c.now, by: c.userId, kind: 'leitura', text: `Lido por ${nameOf(db, c.userId)}.`, visibility: 'publica' }] } : x))
}

function sendAnnouncement(db: Db, c: ActionCtx, a: Omit<Announcement, 'id' | 'at' | 'delivered' | 'read' | 'authorId' | 'institutionId'>) {
  const ctx = pctx(db, c)
  need(P.canSendAnnouncements(ctx))
  const scope = P.scopeInstitutionIds(ctx)
  // O servidor recalcula o alcance: ninguém envia comunicado para fora do próprio âmbito.
  const recipients = a.recipients.filter((r) => r !== c.userId && db.people.some((p) => p.id === r && p.status === 'ativo') && (scope === 'all' || db.vinculos.some((v) => v.personId === r && v.status === 'ativo' && scope.includes(v.institutionId)) || db.grants.some((g) => g.personId === r && g.status === 'ativo' && g.institutionId && scope.includes(g.institutionId))))
  if (!clean(a.title) || !clean(a.body) || !recipients.length) throw new Invalid('Preencha título, mensagem e público.')
  db.announcements = [{ ...a, title: clean(a.title, 140), body: clean(a.body, 4000), recipients, id: c.uid('a'), at: c.now, authorId: c.userId, institutionId: c.actingInstitutionId ?? db.grants.find((g) => g.personId === c.userId && g.status === 'ativo' && g.institutionId)?.institutionId, delivered: [...recipients], read: [] }, ...db.announcements]
  notify(db, c, recipients, { kind: 'comunicado', title: clean(a.title, 140), body: clean(a.body, 90), route: { name: 'notificacoes' } })
  audit(db, c, 'Enviou comunicado', a.title, `${recipients.length} destinatários`)
}

function readAnnouncement(db: Db, c: ActionCtx, a: { id: string }) {
  db.announcements = db.announcements.map((x) => (x.id === a.id && !x.read.includes(c.userId) && x.recipients.includes(c.userId) ? { ...x, read: [...x.read, c.userId] } : x))
}

// ---------------- Fase 3: treinamento ----------------

function savePlan(db: Db, c: ActionCtx, a: { plan: Plan; sessions: Session[] }) {
  const ctx = pctx(db, c)
  need(P.has(ctx, 5), 'Só treinadores prescrevem.')
  const existing = db.plans.find((p) => p.id === a.plan.id)
  if (existing) need(existing.coachId === c.userId, 'Plano de outro treinador.')
  need(a.plan.athleteIds.length > 0 && a.plan.athleteIds.every((x) => P.isCoachOf(ctx, x)), 'Inclua apenas praticantes com vínculo ativo com você.')
  if (existing?.status === 'publicado') {
    // Plano publicado: sessões existentes só mudam por updateSession (com versão). Aqui só entram metadados e sessões novas.
    const keep = db.sessions.filter((s) => s.planId === existing.id)
    const added = a.sessions.filter((s) => !keep.some((k) => k.id === s.id)).map((s) => ({ ...s, planId: existing.id }))
    db.plans = db.plans.map((p) => (p.id === existing.id ? { ...existing, title: clean(a.plan.title, 120), goal: clean(a.plan.goal, 600), end: a.plan.end } : p))
    db.sessions = [...db.sessions, ...added]
  } else {
    const plan: Plan = { ...a.plan, coachId: c.userId, title: clean(a.plan.title, 120), goal: clean(a.plan.goal, 600), status: 'rascunho', createdAt: existing?.createdAt ?? c.now }
    db.plans = existing ? db.plans.map((p) => (p.id === plan.id ? plan : p)) : [plan, ...db.plans]
    db.sessions = [...db.sessions.filter((s) => s.planId !== plan.id), ...a.sessions.map((s) => ({ ...s, planId: plan.id }))]
  }
  audit(db, c, existing ? 'Atualizou plano de treino' : 'Criou plano de treino', a.plan.title)
}

function publishPlan(db: Db, c: ActionCtx, a: { planId: string }) {
  const plan = must(db.plans.find((p) => p.id === a.planId), 'Plano')
  need(plan.coachId === c.userId && P.has(pctx(db, c), 5), 'Plano de outro treinador.')
  db.plans = db.plans.map((p) => (p.id === a.planId ? { ...p, status: 'publicado', publishedAt: c.now } : p))
  db.sessions = db.sessions.map((s) => (s.planId === a.planId && s.versions.length === 0 ? { ...s, versions: [{ v: 1, at: c.now, by: c.userId, summary: 'Sessão publicada' }] } : s))
  notify(db, c, plan.athleteIds, { kind: 'treino', title: 'Novo plano de treino publicado', body: plan.title, route: { name: 'treinos' } })
  audit(db, c, 'Publicou plano de treino', plan.title, `${plan.athleteIds.length} praticante(s)`)
}

function updateSession(db: Db, c: ActionCtx, a: { sessionId: string; items: PlanItem[]; guidance?: string; summary: string }) {
  const s = must(db.sessions.find((x) => x.id === a.sessionId), 'Sessão')
  const plan = must(db.plans.find((p) => p.id === s.planId), 'Plano')
  need(plan.coachId === c.userId, 'Sessão de outro treinador.')
  const published = plan.status === 'publicado'
  if (published && !clean(a.summary)) throw new Invalid('Descreva o que mudou.')
  // Mudança em sessão publicada gera nova versão; execuções antigas continuam apontando para a versão que viram.
  db.sessions = db.sessions.map((x) => (x.id === a.sessionId ? { ...x, items: a.items, guidance: a.guidance, version: published ? x.version + 1 : x.version, versions: published ? [...x.versions, { v: x.version + 1, at: c.now, by: c.userId, summary: clean(a.summary, 200) }] : x.versions } : x))
  if (published) notify(db, c, plan.athleteIds, { kind: 'treino', title: 'Sessão de treino atualizada', body: `${s.title}: ${a.summary}`, route: { name: 'sessao', id: a.sessionId } })
  audit(db, c, published ? 'Alterou sessão publicada (nova versão)' : 'Editou sessão em rascunho', s.title, a.summary)
}

function registerExecution(db: Db, c: ActionCtx, e: Omit<Execution, 'id' | 'at' | 'pendingSync' | 'feedback' | 'clientId'> & { clientId?: string; id?: string }) {
  need(e.athleteId === c.userId, 'Cada praticante registra a própria execução.')
  const s = must(db.sessions.find((x) => x.id === e.sessionId), 'Sessão')
  const plan = must(db.plans.find((p) => p.id === s.planId), 'Plano')
  need(plan.status === 'publicado' && plan.athleteIds.includes(c.userId), 'Esta sessão não foi prescrita para você.')
  const clientId = e.clientId ?? c.uid('c')
  // Idempotência: o mesmo registro reenviado (mesmo clientId) não cria duplicidade.
  const dup = db.executions.find((x) => x.clientId === clientId)
  if (dup) return dup.id
  const id = e.id && /^ex_[a-z0-9]{6,}$/.test(e.id) && !db.executions.some((x) => x.id === e.id) ? e.id : c.uid('ex')
  if ((e.videos ?? []).some((v) => v.sizeMb > 100 || v.durationSec > 60)) throw new Invalid('Vídeos de até 60 s e 100 MB.')
  db.executions = [{ ...e, notes: e.notes ? clean(e.notes, 2000) : undefined, id, clientId, at: c.now, pendingSync: !c.online, feedback: [], videos: (e.videos ?? []).map((v: VideoUpload) => ({ ...v, status: c.online ? 'enviando' : 'aguardando_conexao', progress: c.online ? 5 : 0 })) }, ...db.executions]
  if (c.online) notify(db, c, [plan.coachId], { kind: 'treino', title: `${nameOf(db, e.athleteId).split(' ')[0]} registrou o treino`, body: `${s.title} — ${e.status.replace('_', ' ')}${e.rpe ? ', PSE ' + e.rpe : ''}`, route: { name: 'execucao', id } })
  audit(db, c, c.online ? 'Registrou execução de treino' : 'Registrou execução sem conexão (pendente de sincronização)', s.title)
  return id
}

function addFeedback(db: Db, c: ActionCtx, a: { executionId: string; text: string }) {
  const ex = must(db.executions.find((x) => x.id === a.executionId), 'Registro')
  need(P.isCoachOf(pctx(db, c), ex.athleteId), 'Só o treinador vinculado registra devolutiva.')
  const text = clean(a.text, 2000)
  if (text.length < 2) throw new Invalid('Escreva a devolutiva.')
  db.executions = db.executions.map((x) => (x.id === a.executionId ? { ...x, feedback: [...x.feedback, { id: c.uid('f'), by: c.userId, at: c.now, text }] } : x))
  notify(db, c, [ex.athleteId], { kind: 'treino', title: `${nameOf(db, c.userId).split(' ')[0]} comentou seu treino`, body: `“${text.slice(0, 70)}”`, route: { name: 'execucao', id: a.executionId } })
  audit(db, c, 'Registrou devolutiva de treino', nameOf(db, ex.athleteId))
}

function addVideo(db: Db, c: ActionCtx, a: { executionId: string; video: Omit<VideoUpload, 'id' | 'status' | 'progress'> }) {
  const ex = must(db.executions.find((x) => x.id === a.executionId), 'Registro')
  need(ex.athleteId === c.userId, 'Vídeo só do próprio praticante.')
  if (a.video.sizeMb > 100 || a.video.durationSec > 60) throw new Invalid('Vídeos de até 60 s e 100 MB.')
  db.executions = db.executions.map((x) => (x.id === a.executionId ? { ...x, videos: [...x.videos, { ...a.video, id: c.uid('vd'), status: c.online ? 'enviando' : 'aguardando_conexao', progress: c.online ? 5 : 0 }] } : x))
}

function retryVideo(db: Db, c: ActionCtx, a: { executionId: string; videoId: string }) {
  const ex = must(db.executions.find((x) => x.id === a.executionId), 'Registro')
  need(ex.athleteId === c.userId)
  db.executions = db.executions.map((x) => (x.id === a.executionId ? { ...x, videos: x.videos.map((v) => (v.id === a.videoId ? { ...v, status: c.online ? 'enviando' : 'aguardando_conexao', progress: Math.max(v.progress, 5), failedOnce: true } : v)) } : x))
}

function syncOffline(db: Db, c: ActionCtx) {
  let synced = 0
  db.executions = db.executions.map((e) => {
    if (e.athleteId !== c.userId) return e
    const vids = e.videos.map((v) => (v.status === 'aguardando_conexao' ? { ...v, status: 'enviando' as const, progress: 5 } : v))
    if (e.pendingSync) { synced++; return { ...e, pendingSync: false, videos: vids } }
    return { ...e, videos: vids }
  })
  if (synced) audit(db, c, 'Sincronizou registros feitos sem conexão', `${synced} execução(ões)`)
  return synced
}

// ---------------- Fase 4: cursos ----------------

function enroll(db: Db, c: ActionCtx, a: { courseId: string; personId: string }) {
  const ctx = pctx(db, c)
  const course = must(db.courses.find((x) => x.id === a.courseId), 'Curso')
  const staff = P.canManageCourses(ctx)
  need(a.personId === c.userId || P.isGuardianOf(ctx, a.personId) || staff, 'Matrícula só para você ou para quem representa.')
  if (!staff) {
    need(course.status === 'publicado', 'Curso indisponível.')
    const profs = P.profilesOf(db, a.personId)
    need(course.audience.some((p) => profs.includes(p)), 'Curso não disponível para este perfil.')
    if (course.prerequisiteCourseId) need(db.enrollments.some((e) => e.personId === a.personId && e.courseId === course.prerequisiteCourseId && e.status === 'concluida'), 'Conclua o curso pré-requisito antes.')
  }
  if (db.enrollments.some((e) => e.courseId === a.courseId && e.personId === a.personId && e.status !== 'cancelada')) return
  const status = course.enrollment === 'liberacao' && !staff ? 'solicitada' : 'ativa'
  db.enrollments = [...db.enrollments, { id: c.uid('en'), courseId: a.courseId, personId: a.personId, status, enrolledAt: c.now, enrolledBy: c.userId, completedLessonIds: [], attempts: [] }]
  if (status === 'solicitada') notify(db, c, db.grants.filter((g) => g.status === 'ativo' && (g.profile === 1 || (g.profile === 2 && g.sectorId === 's_edu'))).map((g) => g.personId).concat(course.authorId), { kind: 'curso', title: 'Matrícula aguardando liberação', body: `${nameOf(db, a.personId)} · ${course.title}`, route: { name: 'gestao-cursos' } })
  notify(db, c, [a.personId], { kind: 'curso', title: status === 'ativa' ? 'Você foi matriculado em um curso' : 'Matrícula solicitada', body: course.title, route: { name: 'curso', id: a.courseId } })
  audit(db, c, status === 'solicitada' ? 'Solicitou matrícula' : 'Matrícula realizada', course.title, nameOf(db, a.personId))
}

function approveEnrollment(db: Db, c: ActionCtx, a: { enrollmentId: string; approve: boolean }) {
  need(P.canManageCourses(pctx(db, c)), 'Só a gestão de cursos libera matrículas.')
  const en = must(db.enrollments.find((e) => e.id === a.enrollmentId), 'Matrícula')
  db.enrollments = db.enrollments.map((e) => (e.id === a.enrollmentId ? { ...e, status: a.approve ? 'ativa' : 'cancelada' } : e))
  const course = db.courses.find((x) => x.id === en.courseId)
  notify(db, c, [en.personId], { kind: 'curso', title: a.approve ? 'Matrícula liberada' : 'Matrícula não liberada', body: course?.title ?? '', route: { name: 'curso', id: en.courseId } })
  audit(db, c, a.approve ? 'Liberou matrícula' : 'Recusou matrícula', course?.title ?? '', nameOf(db, en.personId))
}

const ownEnrollment = (db: Db, c: ActionCtx, id: string) => {
  const en = must(db.enrollments.find((e) => e.id === id), 'Matrícula')
  need(en.personId === c.userId || P.isGuardianOf(pctx(db, c), en.personId), 'Matrícula de outra pessoa.')
  need(en.status === 'ativa' || en.status === 'concluida', 'Matrícula ainda não liberada.')
  return en
}

function completeLesson(db: Db, c: ActionCtx, a: { enrollmentId: string; lessonId: string }) {
  const en = ownEnrollment(db, c, a.enrollmentId)
  const course = db.courses.find((x) => x.id === en.courseId)
  need(course?.modules.some((m) => m.lessons.some((l) => l.id === a.lessonId)), 'Aula inexistente.')
  db.enrollments = db.enrollments.map((e) => (e.id === a.enrollmentId && !e.completedLessonIds.includes(a.lessonId) ? { ...e, completedLessonIds: [...e.completedLessonIds, a.lessonId], lastLessonId: a.lessonId } : e))
}

function openLesson(db: Db, c: ActionCtx, a: { enrollmentId: string; lessonId: string }) {
  ownEnrollment(db, c, a.enrollmentId)
  db.enrollments = db.enrollments.map((e) => (e.id === a.enrollmentId ? { ...e, lastLessonId: a.lessonId } : e))
}

function submitQuiz(db: Db, c: ActionCtx, a: { enrollmentId: string; answers: number[] }) {
  const en = ownEnrollment(db, c, a.enrollmentId)
  const course = must(db.courses.find((x) => x.id === en.courseId), 'Curso')
  const qs = course.quiz.questions
  need(qs.length > 0, 'Curso sem avaliação.')
  need(en.attempts.length < course.quiz.maxAttempts, 'Você já usou todas as tentativas.')
  // A nota é calculada aqui, com o gabarito que nunca vai para o aparelho do aluno.
  const correct = qs.filter((q, i) => a.answers[i] === q.correct).length
  const score = Math.round((correct / qs.length) * 100)
  const passed = score >= course.quiz.passPercent
  const allLessons = course.modules.flatMap((m) => m.lessons.map((l) => l.id))
  const complete = allLessons.every((l) => en.completedLessonIds.includes(l))
  let certificateId = en.certificateId
  if (passed && complete && !certificateId) {
    certificateId = c.uid('cert')
    const code = 'CBLP-CERT-' + certificateId.slice(-8, -4).toUpperCase() + '-' + certificateId.slice(-4).toUpperCase()
    db.certificates = [...db.certificates, { id: certificateId, code, courseId: course.id, personId: en.personId, issuedAt: c.now, hours: course.hours, status: 'valido' }]
    notify(db, c, [en.personId], { kind: 'curso', title: 'Certificado emitido', body: course.title, route: { name: 'certificado', id: certificateId } })
    audit(db, c, 'Emitiu certificado', course.title, `${nameOf(db, en.personId)} · ${code}`)
  }
  db.enrollments = db.enrollments.map((e) => (e.id === a.enrollmentId ? { ...e, attempts: [...e.attempts, { at: c.now, score, passed }], status: passed && complete ? 'concluida' : e.status, certificateId } : e))
  // Gabarito devolvido só depois da tentativa, para a tela de resultado.
  return { score, passed, certificateId: passed && complete ? certificateId : undefined, correct: qs.map((q) => q.correct) }
}

function setCertificateStatus(db: Db, c: ActionCtx, a: { id: string; status: Certificate['status']; note: string }) {
  need(P.canManageCourses(pctx(db, c)))
  const cert = must(db.certificates.find((x) => x.id === a.id), 'Certificado')
  if (clean(a.note).length < 3) throw new Invalid('Informe o motivo.')
  db.certificates = db.certificates.map((x) => (x.id === a.id ? { ...x, status: a.status, statusNote: clean(a.note, 500) } : x))
  audit(db, c, a.status === 'invalidado' ? 'Invalidou certificado' : 'Corrigiu certificado', cert.code, a.note)
}

function saveCourse(db: Db, c: ActionCtx, a: { course: Course }) {
  need(P.canManageCourses(pctx(db, c)), 'Só a gestão de cursos publica conteúdo.')
  const exists = db.courses.some((x) => x.id === a.course.id)
  db.courses = exists ? db.courses.map((x) => (x.id === a.course.id ? a.course : x)) : [a.course, ...db.courses]
  audit(db, c, exists ? `Atualizou curso (${a.course.status})` : 'Criou curso', a.course.title)
}

// ---------------- Registro ----------------

export const ACTIONS = {
  setActing, log, markRead, markAllRead,
  signup, updatePerson, setPersonStatus, createInstitution, setInstitutionStatus, invitePerson, requestVinculo, setVinculoStatus, grantRole, setGrantStatus, upsertDocument, reviewDocument, importBatch,
  createDemand, addDemandEvent, changeDemandStatus, assignDemand, forwardDemand, markDemandRead, sendAnnouncement, readAnnouncement,
  savePlan, publishPlan, updateSession, registerExecution, addFeedback, addVideo, retryVideo, syncOffline,
  enroll, approveEnrollment, completeLesson, openLesson, submitQuiz, setCertificateStatus, saveCourse,
} as const

export type ActionName = keyof typeof ACTIONS
export type ActionArgs<N extends ActionName> = Parameters<(typeof ACTIONS)[N]>[2]
export type ActionResult<N extends ActionName> = ReturnType<(typeof ACTIONS)[N]>

/** Ações que não exigem sessão (o servidor ainda exige e-mail verificado para o cadastro). */
export const PUBLIC_ACTIONS: ActionName[] = ['signup']

/** Aplica uma ação sobre uma cópia rasa do banco: as coleções alteradas são substituídas, nunca mutadas. */
export function apply<N extends ActionName>(db: Db, ctx: ActionCtx, name: N, args: ActionArgs<N>): { db: Db; result: ActionResult<N>; changed: (keyof Db)[] } {
  const fn = ACTIONS[name] as unknown as (db: Db, c: ActionCtx, a: unknown) => ActionResult<N>
  if (!fn) throw new Invalid('Ação desconhecida.')
  if (!ctx.userId && !PUBLIC_ACTIONS.includes(name)) throw new Forbidden('Entre com sua conta.')
  const draft = { ...db }
  const result = fn(draft, ctx, args ?? {})
  const changed = (Object.keys(draft) as (keyof Db)[]).filter((k) => draft[k] !== db[k])
  return { db: draft, result, changed }
}
