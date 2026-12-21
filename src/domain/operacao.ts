// Operação do dia a dia ligada aos perfis: mensagens, competições, atendimentos e pedido de suspensão.
import type { Db } from '../data/db'
import type { Competition, Demand, Entry } from '../data/types'
import * as P from '../data/permissions'
import { ageCategory, weightCategoryFor, weightCategoryOf, weightGroup, weightOptions } from '../data/categorias'
import { DOC } from '../data/campos'
import { validDate } from '../data/validacao'
import { type ActionCtx, DAY, Invalid, audit, clean, guardiansOf, must, nameOf, need, notify, pctx, repsOf, staffOf, today } from './core'

// ---------------- Integridade ----------------

/** Integridade e Compliance pede a suspensão; quem decide e executa é a Secretaria. */
export function requestSuspension(db: Db, c: ActionCtx, a: { personId?: string; institutionId?: string; reason: string }) {
  need(P.canRequestSuspension(pctx(db, c)), 'Só o setor Integridade e Compliance pede suspensão.')
  const target = a.personId ? must(db.people.find((p) => p.id === a.personId), 'Pessoa').name : must(db.institutions.find((i) => i.id === a.institutionId), 'Instituição').shortName
  const reason = clean(a.reason, 2000)
  if (reason.length < 5) throw new Invalid('Informe o motivo.')
  const max = db.demands.reduce((m, d) => Math.max(m, Number(d.protocol.match(/CBLP-\d{4}-0*(\d+)/)?.[1] ?? 0)), 4800)
  const id = c.uid('d')
  const d: Demand = {
    id, protocol: `CBLP-${c.now.slice(0, 4)}-${String(max + 1).padStart(6, '0')}`, flow: 'interno', authorId: c.userId, type: 't_susp', subject: `Pedido de suspensão: ${target}`, description: reason, sectorId: P.SETOR.secretaria, priority: 'alta',
    dueAt: new Date(new Date(c.now).getTime() + 2 * DAY).toISOString(), status: 'aberta', createdAt: c.now, updatedAt: c.now, events: [{ id: c.uid('e'), at: c.now, by: c.userId, kind: 'criada', text: 'Pedido de suspensão registrado.', visibility: 'interna' }],
  }
  db.demands = [d, ...db.demands]
  audit(db, c, 'Pediu suspensão à Secretaria', target, reason.slice(0, 200))
  notify(db, c, staffOf(db, P.SETOR.secretaria), { kind: 'demanda', title: 'Pedido de suspensão', body: target, route: { name: 'demanda', id } })
  return id
}

// ---------------- Mensagens ----------------

const party = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a])
function peopleOf(db: Db, key: string): string[] {
  const [kind, id] = key.split(':')
  if (kind === 'setor') return staffOf(db, id)
  if (kind === 'inst') return repsOf(db, id)
  return [id, ...guardiansOf(db, id)]
}

export function sendMessage(db: Db, c: ActionCtx, a: { id?: string; side: string; to: string; text: string }) {
  const ctx = pctx(db, c)
  need(P.sidesOf(ctx).includes(a.side), 'Você não fala por este lado.')
  need(P.contactsFor(ctx, a.side).some((k) => k.key === a.to), 'Este contato não está disponível para o seu perfil.')
  const me = must(db.people.find((p) => p.id === c.userId), 'Cadastro')
  need(!['suspenso', 'inativo', 'rejeitado'].includes(me.status))
  const text = clean(a.text, 2000)
  if (!text) throw new Invalid('Escreva a mensagem.')
  const id = a.id && /^m_[a-z0-9]{6,}$/.test(a.id) && !db.messages.some((m) => m.id === a.id) ? a.id : c.uid('m')
  db.messages = [...db.messages, { id, parties: party(a.side, a.to), from: c.userId, side: a.side, text, at: c.now, readBy: [c.userId] }]
  notify(db, c, peopleOf(db, a.to), { kind: 'mensagem', title: `Mensagem de ${P.partyLabel(db, a.side)}`, body: text.slice(0, 90), route: { name: 'conversa', with: a.side, as: a.to } })
}

export function readThread(db: Db, c: ActionCtx, a: { side: string; with: string }) {
  const parties = party(a.side, a.with)
  if (!P.canSeeThread(pctx(db, c), parties)) return
  const mine = (m: Db['messages'][number]) => m.parties[0] === parties[0] && m.parties[1] === parties[1] && !m.readBy.includes(c.userId)
  if (db.messages.some(mine)) db.messages = db.messages.map((m) => (mine(m) ? { ...m, readBy: [...m.readBy, c.userId] } : m))
}

// ---------------- Atendimentos do profissional auxiliar ----------------

export function addAttendance(db: Db, c: ActionCtx, a: { athleteId: string; kind: string; notes: string; at?: string }) {
  const ctx = pctx(db, c)
  need(P.has(ctx, 7) && P.attendedBy(ctx).includes(a.athleteId), 'Só atletas que você atende.')
  const notes = clean(a.notes, 2000)
  if (notes.length < 3 || !clean(a.kind)) throw new Invalid('Descreva o atendimento.')
  if (a.at && (!validDate(a.at) || a.at > today(c))) throw new Invalid('Data inválida.')
  db.attendances = [{ id: c.uid('at'), professionalId: c.userId, athleteId: a.athleteId, at: a.at ? `${a.at}T12:00:00.000Z` : c.now, kind: clean(a.kind, 60), notes }, ...db.attendances]
  audit(db, c, 'Registrou atendimento', nameOf(db, a.athleteId))
  notify(db, c, [a.athleteId, ...guardiansOf(db, a.athleteId)], { kind: 'cadastro', title: 'Novo atendimento registrado', body: nameOf(db, c.userId), route: { name: 'atendimentos' } })
}

// ---------------- Competições ----------------

const LEVELS = ['estadual', 'nacional', 'internacional']
const comp = (db: Db, id: string) => must(db.competitions.find((x) => x.id === id), 'Competição')

export function saveCompetition(db: Db, c: ActionCtx, a: { id?: string; name: string; level: Competition['level']; uf?: string; city: string; start: string; end: string; entriesUntil: string; status?: Competition['status'] }) {
  need(P.canManageCompetitions(pctx(db, c)), 'Competições são do setor Operacional.')
  if (clean(a.name).length < 5 || !clean(a.city) || !LEVELS.includes(a.level)) throw new Invalid('Preencha nome, nível e cidade.')
  if (![a.start, a.end, a.entriesUntil].every(validDate) || a.end < a.start || a.entriesUntil > a.start) throw new Invalid('Confira as datas: as inscrições terminam até o início da competição.')
  const old = db.competitions.find((x) => x.id === a.id)
  const id = old?.id ?? (a.id && /^k_[a-z0-9]{6,}$/.test(a.id) ? a.id : c.uid('k'))
  const rec: Competition = { id, name: clean(a.name, 140), level: a.level, uf: a.level === 'estadual' ? clean(a.uf, 2) : undefined, city: clean(a.city, 80), start: a.start, end: a.end, entriesUntil: a.entriesUntil, status: a.status ?? old?.status ?? 'aberta', referees: old?.referees ?? [] }
  db.competitions = old ? db.competitions.map((x) => (x.id === id ? rec : x)) : [rec, ...db.competitions]
  audit(db, c, old ? 'Atualizou competição' : 'Criou competição', rec.name, rec.status)
  return id
}

/** Inscrição. Feita pelo atleta, vira um pedido que a entidade confirma. */
export function enterCompetition(db: Db, c: ActionCtx, a: { competitionId: string; personId: string; weightCategory: string }) {
  const ctx = pctx(db, c)
  const k = comp(db, a.competitionId)
  const p = must(db.people.find((x) => x.id === a.personId), 'Atleta')
  const can = P.canEnter(ctx, p.id, k.level)
  need(can || p.id === c.userId || P.isGuardianOf(ctx, p.id), 'A inscrição é feita pela entidade, pela federação ou pelo treinador do atleta.')
  if (k.status !== 'aberta' || (k.entriesUntil < today(c) && !P.canManageCompetitions(ctx))) throw new Invalid('Inscrições encerradas.')
  if (p.status !== 'ativo') throw new Invalid('O cadastro precisa estar ativo para a inscrição.')
  const v = db.vinculos.find((x) => x.personId === p.id && x.status === 'ativo' && (x.kind === 'atleta' || x.kind === 'iniciante'))
  if (!v) throw new Invalid('Sem vínculo ativo com uma entidade.')
  if (k.uf && db.institutions.find((i) => i.id === v.institutionId)?.uf !== k.uf) throw new Invalid(`Competição estadual: só atletas de ${k.uf}.`)
  if (db.entries.some((e) => e.competitionId === k.id && e.personId === p.id && e.status !== 'recusada')) throw new Invalid('Este atleta já está inscrito ou com pedido aberto.')
  if (!p.gender) throw new Invalid('Falta o sexo (categoria de competição) no cadastro.')
  const age = ageCategory(p.birth, Number(k.start.slice(0, 4)))
  if (!weightOptions(p.gender, weightGroup(age)).includes(a.weightCategory)) throw new Invalid('Categoria de peso inválida para a idade.')
  const e: Entry = { id: c.uid('in'), competitionId: k.id, personId: p.id, institutionId: v.institutionId, requestedBy: c.userId, at: c.now, weightCategory: a.weightCategory, ageCategory: age, status: can ? 'inscrita' : 'solicitada' }
  db.entries = [...db.entries, e]
  audit(db, c, can ? 'Inscreveu atleta em competição' : 'Pediu inscrição em competição', p.name, k.name)
  if (can) confirmed(db, c, e, k)
  else notify(db, c, repsOf(db, v.institutionId), { kind: 'competicao', title: 'Pedido de inscrição', body: `${p.name} · ${k.name}`, route: { name: 'competicao', id: k.id } })
}

export function answerEntry(db: Db, c: ActionCtx, a: { id: string; ok: boolean }) {
  const e = must(db.entries.find((x) => x.id === a.id), 'Inscrição')
  const k = comp(db, e.competitionId)
  need(P.canEnter(pctx(db, c), e.personId, k.level), 'Quem confirma a inscrição é a entidade.')
  if (e.result) throw new Invalid('Já há resultado lançado.')
  db.entries = db.entries.map((x) => (x.id === e.id ? { ...x, status: a.ok ? 'inscrita' : 'recusada', called: a.ok ? x.called : undefined } : x))
  audit(db, c, a.ok ? 'Confirmou inscrição' : 'Cancelou inscrição', nameOf(db, e.personId), k.name)
  if (a.ok) confirmed(db, c, e, k)
  else notify(db, c, [e.personId, ...guardiansOf(db, e.personId)], { kind: 'competicao', title: 'Inscrição não confirmada', body: k.name, route: { name: 'competicao', id: k.id } })
}

/** Inscrição confirmada: avisa o atleta e, se era iniciante, passa a Atleta. */
function confirmed(db: Db, c: ActionCtx, e: Entry, k: Competition) {
  notify(db, c, [e.personId, ...guardiansOf(db, e.personId)], { kind: 'competicao', title: 'Inscrição confirmada', body: `${k.name} · ${e.weightCategory}`, route: { name: 'competicao', id: k.id } })
  const g = db.grants.find((x) => x.personId === e.personId && x.profile === 3 && x.status === 'ativo')
  if (!g) return
  const reason = `Inscrição em ${k.name}`
  const at4 = db.grants.some((x) => x.personId === e.personId && x.profile === 4 && x.status === 'ativo')
  db.grants = [
    ...db.grants.map((x) => (x.id === g.id ? { ...x, status: 'inativo' as const, end: today(c), history: [...x.history, { at: c.now, by: c.userId, from: x.status, to: 'inativo' as const, reason }] } : x)),
    ...(at4 ? [] : [{ id: c.uid('g'), personId: e.personId, profile: 4 as const, institutionId: g.institutionId, data: g.data, status: 'ativo' as const, start: today(c), history: [{ at: c.now, by: c.userId, to: 'ativo' as const, reason }] }]),
  ]
  db.vinculos = db.vinculos.map((v) => (v.personId === e.personId && v.kind === 'iniciante' && v.status === 'ativo' ? { ...v, kind: 'atleta', history: [...v.history, { at: c.now, by: c.userId, from: v.status, to: v.status, reason: `Passou de Iniciante a Atleta: ${reason}` }] } : v))
  if (!db.documents.some((d) => d.ownerId === e.personId && d.type === DOC.doping)) db.documents = [...db.documents, { id: c.uid('doc'), ownerKind: 'pessoa', ownerId: e.personId, type: DOC.doping, status: 'pendente', required: true, versions: [] }]
  audit(db, c, 'Passou de Iniciante a Atleta', nameOf(db, e.personId), reason)
  notify(db, c, [e.personId, ...guardiansOf(db, e.personId)], { kind: 'cadastro', title: 'Agora o perfil é Atleta', body: 'Envie o certificado do curso antidopagem.', route: { name: 'documentos' } })
}

/** Convocação para integrar a delegação. */
export function callAthlete(db: Db, c: ActionCtx, a: { id: string; called: boolean }) {
  const ctx = pctx(db, c)
  need(P.canManageCompetitions(ctx) || P.inSector(ctx, P.SETOR.tecnico), 'Convocação é dos setores Técnico e Operacional.')
  const e = must(db.entries.find((x) => x.id === a.id && x.status === 'inscrita'), 'Inscrição')
  const k = comp(db, e.competitionId)
  db.entries = db.entries.map((x) => (x.id === e.id ? { ...x, called: a.called || undefined } : x))
  audit(db, c, a.called ? 'Convocou atleta' : 'Cancelou convocação', nameOf(db, e.personId), k.name)
  if (a.called) notify(db, c, [e.personId, ...guardiansOf(db, e.personId)], { kind: 'competicao', title: 'Você foi convocado', body: k.name, route: { name: 'competicao', id: k.id } })
}

/** Resultado e pesagem oficial: atualizam o peso e a categoria do atleta. */
export function recordResult(db: Db, c: ActionCtx, a: { id: string; bodyweight: number; snatch: number; cleanJerk: number; place?: number }) {
  need(P.canManageCompetitions(pctx(db, c)), 'Resultados são do setor Operacional.')
  const e = must(db.entries.find((x) => x.id === a.id && x.status === 'inscrita'), 'Inscrição')
  const k = comp(db, e.competitionId)
  const p = must(db.people.find((x) => x.id === e.personId), 'Atleta')
  const bodyweight = Math.round(Number(a.bodyweight) * 100) / 100
  const snatch = Math.round(Number(a.snatch)), cleanJerk = Math.round(Number(a.cleanJerk))
  if (!(bodyweight >= 20 && bodyweight <= 250)) throw new Invalid('Informe o peso da pesagem oficial.')
  if (!(snatch >= 0 && snatch <= 300 && cleanJerk >= 0 && cleanJerk <= 350)) throw new Invalid('Marcas inválidas.')
  if (k.start > today(c)) throw new Invalid('A competição ainda não começou.')
  const weightCategory = p.gender ? weightCategoryFor(bodyweight, p.gender, weightGroup(e.ageCategory as never)) : e.weightCategory
  // Sem arranco ou sem arremesso válido não há total.
  const total = snatch && cleanJerk ? snatch + cleanJerk : 0
  db.entries = db.entries.map((x) => (x.id === e.id ? { ...x, weightCategory, result: { bodyweight, snatch, cleanJerk, total, place: a.place ? Math.max(1, Math.round(a.place)) : undefined, at: c.now, by: c.userId } } : x))
  // Vale a última competição oficial: um resultado antigo lançado depois não muda o peso atual.
  const later = db.entries.some((x) => x.personId === p.id && x.id !== e.id && x.result && (db.competitions.find((y) => y.id === x.competitionId)?.start ?? '') > k.start)
  if (!later) db.people = db.people.map((x) => (x.id === p.id ? { ...x, bodyweightCategory: weightCategory, weight: { kg: bodyweight, at: `${k.start}T12:00:00.000Z`, by: c.userId, source: 'oficial' } } : x))
  audit(db, c, 'Lançou resultado', p.name, `${k.name} · ${weightCategory} · ${snatch} + ${cleanJerk} = ${total}`)
  notify(db, c, [p.id, ...guardiansOf(db, p.id)], { kind: 'competicao', title: 'Resultado publicado', body: `${k.name}: total ${total} kg`, route: { name: 'competicao', id: k.id } })
}

export function setReferee(db: Db, c: ActionCtx, a: { competitionId: string; personId: string; role: string }) {
  need(P.canManageCompetitions(pctx(db, c)), 'A escala é do setor Operacional.')
  const k = comp(db, a.competitionId)
  need(db.grants.some((g) => g.personId === a.personId && g.profile === 6 && g.status === 'ativo'), 'Escale um árbitro com registro ativo.')
  const role = clean(a.role, 60)
  const rest = k.referees.filter((r) => r.personId !== a.personId)
  db.competitions = db.competitions.map((x) => (x.id === k.id ? { ...x, referees: role ? [...rest, { ...k.referees.find((r) => r.personId === a.personId), personId: a.personId, role }] : rest } : x))
  audit(db, c, role ? 'Escalou árbitro' : 'Retirou árbitro da escala', nameOf(db, a.personId), k.name)
  if (role) notify(db, c, [a.personId], { kind: 'competicao', title: 'Você está na escala', body: `${k.name} · ${role}`, route: { name: 'competicao', id: k.id } })
}

/** O próprio árbitro registra a atuação depois do evento. */
export function registerActing(db: Db, c: ActionCtx, a: { competitionId: string; note?: string }) {
  const k = comp(db, a.competitionId)
  need(P.has(pctx(db, c), 6) && k.referees.some((r) => r.personId === c.userId), 'Você não está na escala desta competição.')
  if (k.start > today(c)) throw new Invalid('Registre a atuação a partir do início da competição.')
  db.competitions = db.competitions.map((x) => (x.id === k.id ? { ...x, referees: x.referees.map((r) => (r.personId === c.userId ? { ...r, actedAt: c.now, note: a.note ? clean(a.note, 500) : r.note } : r)) } : x))
  audit(db, c, 'Registrou atuação de arbitragem', k.name)
}

/** Categorias de peso que o atleta pode escolher numa competição e a sugerida. */
export function entryOptions(p: Db['people'][number], k: Competition) {
  const age = ageCategory(p.birth, Number(k.start.slice(0, 4)))
  const options = p.gender ? weightOptions(p.gender, weightGroup(age)) : []
  const cat = weightCategoryOf(p)
  return { age, options, suggested: options.includes(cat) ? cat : p.weight && p.gender ? weightCategoryFor(p.weight.kg, p.gender, weightGroup(age)) : options[0] ?? '' }
}
