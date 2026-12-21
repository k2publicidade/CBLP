// O que cada pessoa pode receber do servidor. Nada além disso sai do banco para o aparelho:
// a tela pode esconder botões, mas é este filtro que garante que o dado nem chega.
import type { Db } from '../data/db'
import type { Person } from '../data/types'
import * as P from '../data/permissions'

/** Para quem ainda não entrou: só dados de referência públicos (para cadastro e conferência). */
export function publicDb(db: Db): Db {
  return {
    people: [], grants: [], representations: [], vinculos: [], guardianships: [], documents: [], demands: [], notifications: [], announcements: [],
    plans: [], sessions: [], executions: [], enrollments: [], certificates: [], audit: [], imports: [], consents: [], accessLog: [], competitions: [], entries: [], messages: [], attendances: [],
    institutions: db.institutions.filter((i) => i.status === 'ativo').map((i) => ({ ...i, email: undefined, phone: undefined, cnpj: undefined, address: undefined, zip: undefined, legalRep: undefined, data: undefined, history: undefined, checklist: undefined, linkConfirmed: undefined })),
    sectors: db.sectors, demandTypes: db.demandTypes, exercises: db.exercises,
    courses: db.courses.filter((x) => x.status === 'publicado').map((x) => ({ ...x, quiz: { ...x.quiz, questions: x.quiz.questions.map((q) => ({ ...q, correct: -1 })) } })),
  }
}

/** E-mail confirmado, cadastro em andamento: além do público, o nome dos treinadores de cada entidade para a escolha. */
export function signupDb(db: Db): Db {
  const pub = publicDb(db)
  const open = new Set(pub.institutions.map((i) => i.id))
  const coaches = db.vinculos.filter((v) => v.kind === 'treinador' && v.status === 'ativo' && open.has(v.institutionId) && db.people.some((p) => p.id === v.personId && p.status === 'ativo'))
  const ids = new Set(coaches.map((v) => v.personId))
  return {
    ...pub,
    vinculos: coaches.map((v) => ({ id: v.id, personId: v.personId, kind: v.kind, institutionId: v.institutionId, status: v.status, start: '', history: [] })),
    people: db.people.filter((p) => ids.has(p.id)).map((p) => ({ id: p.id, name: p.name, avatarHue: p.avatarHue, cblpId: '', status: 'ativo', statusHistory: [], createdAt: '', birth: '', email: '', phone: '', city: '', uf: '' })),
  }
}

export function visibleDb(db: Db, userId: string, actingInstitutionId?: string): Db {
  if (!userId) return publicDb(db)
  const c: P.Ctx = { db, userId, actingInstitutionId }
  const staff = P.isStaff(c)
  const scope = P.scopeInstitutionIds(c)
  const inScope = (instId?: string) => !!instId && (scope === 'all' || scope.includes(instId))
  const wards = P.wardsOf(c)
  const me = [userId, ...wards]
  const managesCourses = P.canManageCourses(c)
  const own = new Set(P.ownInstitutions(db, userId).map((i) => i.id))

  const vinculos = staff ? db.vinculos : db.vinculos.filter((v) => me.includes(v.personId) || v.coachId === userId || (P.has(c, 8, 9) && inScope(v.institutionId)))
  const guardianships = staff ? db.guardianships : db.guardianships.filter((g) => g.holderId === userId || me.includes(g.subjectId))
  const representations = staff ? db.representations : db.representations.filter((r) => r.personId === userId || inScope(r.institutionId))
  // Quem não pode abrir o arquivo recebe só o tipo e se foi conferido.
  const documents = db.documents.flatMap((d) => P.canViewDocument(c, d) ? [d] : P.canSeeDocumentStatus(c, d) ? [{ id: d.id, ownerKind: d.ownerKind, ownerId: d.ownerId, type: d.type, status: d.status, validUntil: d.validUntil, required: d.required, versions: [], redacted: true }] : [])
  const demands = db.demands
    .filter((d) => P.canViewDemand(c, d) && (staff || !(d.flow === 'gestao' && !d.recipientId)))
    .map((d) => (P.canSeeInternalNotes(c) ? d : { ...d, events: d.events.filter((e) => e.visibility !== 'interna') }))
  const plans = db.plans.filter((p) => p.coachId === userId || p.athleteIds.some((a) => P.canViewTraining(c, a)))
  const planIds = new Set(plans.map((p) => p.id))
  const sessions = db.sessions.filter((s) => planIds.has(s.planId))
  const executions = db.executions.filter((e) => P.canViewTraining(c, e.athleteId))
  const enrollments = managesCourses ? db.enrollments : db.enrollments.filter((e) => me.includes(e.personId))
  const certificates = managesCourses ? db.certificates : db.certificates.filter((x) => me.includes(x.personId))
  const courses = db.courses
    .filter((x) => managesCourses || x.status === 'publicado' || enrollments.some((e) => e.courseId === x.id))
    // O gabarito nunca vai para o aparelho de quem faz a avaliação.
    .map((x) => (managesCourses ? x : { ...x, quiz: { ...x.quiz, questions: x.quiz.questions.map((q) => ({ ...q, correct: -1 })) } }))
  const notifications = db.notifications.filter((n) => n.personId === userId)
  const announcements = db.announcements.filter((a) => a.recipients.includes(userId) || a.authorId === userId || staff || (P.canSendAnnouncements(c) && inScope(a.institutionId)))
  const myName = db.people.find((p) => p.id === userId)?.name
  const audit = staff ? db.audit : db.audit.filter((a) => a.actorId === userId || (myName && a.target === myName) || (P.has(c, 8, 9) && inScope(a.actingInstitutionId)))
  const imports = staff ? db.imports : P.canImport(c) ? db.imports.filter((r) => inScope(r.institutionId)) : []

  const consents = db.consents.filter((x) => staff || me.includes(x.personId) || x.signer?.personId === userId || (P.representedInstitutions(db, userId).some((i) => i.id === x.institutionId)))
  const accessLog = P.canSeeAccessLog(c) ? db.accessLog : db.accessLog.filter((a) => a.actorId === userId || (a.ownerKind === 'pessoa' && me.includes(a.ownerId)))
  const messages = db.messages.filter((m) => P.canSeeThread(c, m.parties))
  const attendances = db.attendances.filter((a) => a.professionalId === userId || me.includes(a.athleteId))
  // Pedido de inscrição ainda não aceito só aparece para quem participa dele; inscrições e resultados são públicos no app.
  const entries = db.entries.filter((e) => staff || e.status === 'inscrita' || me.includes(e.personId) || P.canEnter(c, e.personId, db.competitions.find((x) => x.id === e.competitionId)?.level ?? 'estadual'))

  // Pessoas: ficha completa para si, quem representa e a equipe interna; ficha resumida para quem o usuário
  // acompanha (vínculos no âmbito, praticantes do treinador); só nome para quem apenas aparece num registro.
  const full = new Set<string>(staff ? db.people.map((p) => p.id) : me)
  const summary = new Set<string>()
  if (!staff) db.people.forEach((p) => { if (!full.has(p.id) && P.canViewPerson(c, p.id)) summary.add(p.id) })
  const named = new Set<string>()
  const ref = (id?: string) => { if (id && !full.has(id) && !summary.has(id)) named.add(id) }
  vinculos.forEach((v) => { ref(v.personId); ref(v.coachId) })
  guardianships.forEach((g) => { ref(g.holderId); ref(g.subjectId) })
  representations.forEach((r) => ref(r.personId))
  demands.forEach((d) => { ref(d.authorId); ref(d.recipientId); ref(d.assigneeId); d.events.forEach((e) => ref(e.by)) })
  plans.forEach((p) => { ref(p.coachId); p.athleteIds.forEach(ref) })
  executions.forEach((e) => { ref(e.athleteId); e.feedback.forEach((f) => ref(f.by)) })
  documents.forEach((d) => d.versions.forEach((v) => ref(v.by)))
  announcements.forEach((a) => ref(a.authorId))
  courses.forEach((x) => { ref(x.authorId); x.instructorIds.forEach(ref) })
  audit.forEach((a) => ref(a.actorId))
  messages.forEach((m) => { ref(m.from); m.parties.forEach((k) => k.startsWith('pessoa:') && ref(k.slice(7))) })
  attendances.forEach((a) => { ref(a.professionalId); ref(a.athleteId) })
  accessLog.forEach((a) => ref(a.actorId))
  // Inscrições, resultados e escalas de arbitragem são públicos dentro do app: só o nome acompanha.
  entries.forEach((e) => ref(e.personId))
  db.competitions.forEach((x) => x.referees.forEach((r) => ref(r.personId)))
  P.sidesOf(c).forEach((side) => { if (!side.startsWith('setor:')) P.contactsFor(c, side).forEach((k) => k.key.startsWith('pessoa:') && ref(k.key.slice(7))) })
  db.grants.forEach((g) => { if (g.status === 'ativo' && (g.profile === 1 || g.profile === 2)) ref(g.personId) }) // equipe para encaminhamentos

  const stub = (p: Person, level: 'summary' | 'name'): Person => ({
    id: p.id, name: p.name, avatarHue: p.avatarHue, cblpId: level === 'summary' ? p.cblpId : '',
    status: level === 'summary' ? p.status : 'ativo', statusHistory: [], createdAt: '', birth: level === 'summary' ? p.birth : '',
    email: '', phone: '', city: level === 'summary' ? p.city : '', uf: level === 'summary' ? p.uf : '',
    bodyweightCategory: level === 'summary' ? p.bodyweightCategory : undefined, gender: level === 'summary' ? p.gender : undefined, weight: level === 'summary' ? p.weight : undefined, photo: level === 'summary' ? p.photo : undefined,
    specialty: p.specialty, refereeLevel: level === 'summary' ? p.refereeLevel : undefined,
  })
  // Dados de identificação dos funcionários da CBLP: só Gestor, Secretaria e Jurídico.
  const hr = P.isGestor(c) || P.inSector(c, P.SETOR.secretaria, P.SETOR.juridico)
  const whole = (p: Person): Person => (hr || p.id === userId || !P.isStaffPerson(db, p.id) ? p : { ...p, cpf: undefined, rg: undefined, rgIssuer: undefined, passport: undefined, parent1: undefined, parent2: undefined, address: undefined, zip: undefined, emergency: undefined })
  const people = db.people.flatMap((p) => full.has(p.id) ? [whole(p)] : summary.has(p.id) ? [stub(p, 'summary')] : named.has(p.id) ? [stub(p, 'name')] : [])
  const peopleIds = new Set(people.map((p) => p.id))
  const grants = staff ? db.grants : db.grants.filter((g) => full.has(g.personId) || ((summary.has(g.personId) || named.has(g.personId)) && g.status === 'ativo')).filter((g) => peopleIds.has(g.personId))

  // CNPJ, representante legal e documentação só para a equipe e para quem representa (ou está acima da) instituição.
  const institutions = staff ? db.institutions : db.institutions.map((i) => (inScope(i.id) || own.has(i.id) ? i : { ...i, cnpj: undefined, legalRep: undefined, data: undefined, history: undefined, checklist: undefined, address: undefined, zip: undefined }))

  return {
    people, grants, institutions, representations, vinculos, guardianships, documents,
    sectors: db.sectors, demandTypes: db.demandTypes, demands, notifications, announcements, exercises: db.exercises,
    plans, sessions, executions, courses, enrollments, certificates, audit: audit.slice(0, 500), imports,
    consents, accessLog: accessLog.slice(0, 500), competitions: db.competitions, entries, messages, attendances,
  }
}
