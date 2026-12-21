// Regras de negócio do App CBLP, independentes de tela e de armazenamento.
// O mesmo código roda no aparelho (modo demonstração) e no servidor (produção).
// Cada ação verifica a permissão de quem age ANTES de alterar o banco: a tela nunca é a única barreira.
import type { Db } from '../data/db'
import type {
  Announcement, Certificate, Course, Demand, DemandEvent, DemandFlow, DemandStatus, Execution,
  Plan, PlanItem, Priority, Session, VideoUpload,
} from '../data/types'
import * as P from '../data/permissions'
import { type ActionCtx, DAY, Forbidden, Invalid, audit, clean, guardiansOf, instShort, isActiveUser, must, nameOf, need, notify, pctx, staffOf } from './core'
import * as Cadastro from './cadastro'
import * as Operacao from './operacao'

export { type ActionCtx, Forbidden, Invalid, audit, notify } from './core'
export { canManageVinculo, defaultPowers, expireRegistrations, type SignupArgs } from './cadastro'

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

// ---------------- Fase 2: demandas ----------------

export interface CreateDemandArgs { id?: string; flow: DemandFlow; type: string; subject: string; description: string; priority: Priority; recipients?: string[]; assigneeId?: string; sectorId?: string; attachment?: { fileName: string; size: number; fileId?: string } }

function nextProtocol(db: Db) {
  const max = db.demands.reduce((m, d) => Math.max(m, Number(d.protocol.match(/CBLP-\d{4}-0*(\d+)/)?.[1] ?? 0)), 4800)
  return `CBLP-${new Date().getFullYear()}-${String(max + 1).padStart(6, '0')}`
}

function createDemand(db: Db, c: ActionCtx, d: CreateDemandArgs) {
  const ctx = pctx(db, c)
  need(isActiveUser(db, c), 'Entre com sua conta para abrir solicitações.')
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
    // Todo requerimento chega à Secretaria, que encaminha ao setor competente.
    sectorId: d.flow === 'atendimento' ? P.SETOR.secretaria : d.sectorId && db.sectors.some((s) => s.id === d.sectorId) ? d.sectorId : t.sectorId, assigneeId: d.flow === 'interno' ? d.assigneeId : undefined, priority, dueAt,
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
  if (d.flow === 'atendimento') notify(db, c, staffOf(db, P.SETOR.secretaria), { kind: 'demanda', title: 'Nova solicitação na fila', body: `${protocol} · ${subject}`, route: { name: 'demanda', id } })
  if (d.flow === 'interno' && !d.assigneeId) notify(db, c, staffOf(db, base.sectorId), { kind: 'demanda', title: 'Nova tarefa para o setor', body: subject, route: { name: 'demanda', id } })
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
  const staff = P.canWorkDemand(ctx, d)
  if (!staff) {
    need(isParticipant(ctx, d), 'Esta tarefa é de outro setor.')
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
  const d = must(db.demands.find((x) => x.id === a.id), 'Demanda')
  need(P.canWorkDemand(pctx(db, c), d), 'Só a Secretaria e o setor da demanda encaminham.')
  const sector = must(db.sectors.find((s) => s.id === a.sectorId), 'Setor').name
  if (a.assigneeId) need(staffOf(db).includes(a.assigneeId) || db.grants.some((g) => g.personId === a.assigneeId && g.profile === 1 && g.status === 'ativo'), 'Responsável precisa ser da equipe interna.')
  const to: DemandStatus = a.assigneeId ? 'atendimento' : 'triagem'
  db.demands = db.demands.map((x) => (x.id === a.id ? { ...x, sectorId: a.sectorId, assigneeId: a.assigneeId, priority: a.priority ?? x.priority, status: x.status === 'aberta' || x.status === 'triagem' ? to : x.status, updatedAt: c.now, events: [...x.events, { id: c.uid('e'), at: c.now, by: c.userId, kind: 'atribuicao', text: `Setor ${sector}${a.assigneeId ? ', responsável ' + nameOf(db, a.assigneeId) : ''}.`, visibility: 'publica', from: x.status, to: x.status === 'aberta' || x.status === 'triagem' ? to : x.status }] } : x))
  if (!a.assigneeId && a.sectorId !== d.sectorId) notify(db, c, staffOf(db, a.sectorId), { kind: 'demanda', title: 'Demanda encaminhada ao setor', body: `${d.protocol} · ${d.subject}`, route: { name: 'demanda', id: a.id } })
  if (a.assigneeId) notify(db, c, [a.assigneeId], { kind: 'demanda', title: 'Demanda atribuída a você', body: `${d.protocol} · ${d.subject}`, route: { name: 'demanda', id: a.id } })
  audit(db, c, 'Triagem e atribuição', d.protocol, `${sector}${a.assigneeId ? ' · ' + nameOf(db, a.assigneeId) : ''}`)
}

function forwardDemand(db: Db, c: ActionCtx, a: { id: string; toPersonId: string; text: string }) {
  const d = must(db.demands.find((x) => x.id === a.id), 'Demanda')
  need(P.canWorkDemand(pctx(db, c), d), 'Só a Secretaria e o setor da demanda encaminham.')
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
  if (status === 'solicitada') notify(db, c, db.grants.filter((g) => g.status === 'ativo' && (g.profile === 1 || (g.profile === 2 && g.sectorId === P.SETOR.tecnico))).map((g) => g.personId).concat(course.authorId), { kind: 'curso', title: 'Matrícula aguardando liberação', body: `${nameOf(db, a.personId)} · ${course.title}`, route: { name: 'gestao-cursos' } })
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
  signup: Cadastro.signup, updatePerson: Cadastro.updatePerson, updateGrantData: Cadastro.updateGrantData, updateInstitution: Cadastro.updateInstitution,
  openReview: Cadastro.openReview, checkItem: Cadastro.checkItem, setReviewStatus: Cadastro.setReviewStatus, resubmit: Cadastro.resubmit,
  createInstitution: Cadastro.createInstitution, confirmInstitution: Cadastro.confirmInstitution, renewAffiliation: Cadastro.renewAffiliation, invitePerson: Cadastro.invitePerson,
  requestVinculo: Cadastro.requestVinculo, setVinculoStatus: Cadastro.setVinculoStatus, proposeLink: Cadastro.proposeLink, answerLink: Cadastro.answerLink, reportWeight: Cadastro.reportWeight,
  grantRole: Cadastro.grantRole, setGrantStatus: Cadastro.setGrantStatus, addCargo: Cadastro.addCargo,
  upsertDocument: Cadastro.upsertDocument, reviewDocument: Cadastro.reviewDocument, logDocAccess: Cadastro.logDocAccess, importBatch: Cadastro.importBatch,
  acceptTerms: Cadastro.acceptTerms, revokeConsent: Cadastro.revokeConsent,
  requestSuspension: Operacao.requestSuspension, sendMessage: Operacao.sendMessage, readThread: Operacao.readThread, addAttendance: Operacao.addAttendance,
  saveCompetition: Operacao.saveCompetition, enterCompetition: Operacao.enterCompetition, answerEntry: Operacao.answerEntry, callAthlete: Operacao.callAthlete, recordResult: Operacao.recordResult, setReferee: Operacao.setReferee, registerActing: Operacao.registerActing,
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
