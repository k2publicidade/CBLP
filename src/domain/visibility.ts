// O que cada pessoa pode receber do servidor. Nada além disso sai do banco para o aparelho:
// a tela pode esconder botões, mas é este filtro que garante que o dado nem chega.
import type { Db } from '../data/db'
import type { Person } from '../data/types'
import * as P from '../data/permissions'

/** Para quem ainda não entrou: só dados de referência públicos (para cadastro e conferência). */
export function publicDb(db: Db): Db {
  return {
    people: [], grants: [], representations: [], vinculos: [], guardianships: [], documents: [], demands: [], notifications: [], announcements: [],
    plans: [], sessions: [], executions: [], enrollments: [], certificates: [], audit: [], imports: [],
    institutions: db.institutions.filter((i) => i.status === 'ativo').map((i) => ({ ...i, email: undefined, phone: undefined, cnpj: undefined })),
    sectors: db.sectors, demandTypes: db.demandTypes, exercises: db.exercises,
    courses: db.courses.filter((x) => x.status === 'publicado').map((x) => ({ ...x, quiz: { ...x.quiz, questions: x.quiz.questions.map((q) => ({ ...q, correct: -1 })) } })),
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

  const vinculos = staff ? db.vinculos : db.vinculos.filter((v) => me.includes(v.personId) || v.coachId === userId || (P.has(c, 8, 9) && inScope(v.institutionId)))
  const guardianships = staff ? db.guardianships : db.guardianships.filter((g) => g.holderId === userId || me.includes(g.subjectId))
  const representations = staff ? db.representations : db.representations.filter((r) => r.personId === userId || inScope(r.institutionId))
  const documents = db.documents.filter((d) => P.canViewDocument(c, d))
  const demands = db.demands
    .filter((d) => (staff ? true : P.canViewDemand(c, d) && !(d.flow === 'gestao' && !d.recipientId)))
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
  db.grants.forEach((g) => { if (g.status === 'ativo' && (g.profile === 1 || g.profile === 2)) ref(g.personId) }) // equipe para encaminhamentos

  const stub = (p: Person, level: 'summary' | 'name'): Person => ({
    id: p.id, name: p.name, avatarHue: p.avatarHue, cblpId: level === 'summary' ? p.cblpId : '',
    status: level === 'summary' ? p.status : 'ativo', statusHistory: [], createdAt: '', birth: level === 'summary' ? p.birth : '',
    email: '', phone: '', city: level === 'summary' ? p.city : '', uf: level === 'summary' ? p.uf : '',
    bodyweightCategory: level === 'summary' ? p.bodyweightCategory : undefined, ageCategory: level === 'summary' ? p.ageCategory : undefined,
    specialty: p.specialty, refereeLevel: level === 'summary' ? p.refereeLevel : undefined,
  })
  const people = db.people.flatMap((p) => full.has(p.id) ? [p] : summary.has(p.id) ? [stub(p, 'summary')] : named.has(p.id) ? [stub(p, 'name')] : [])
  const peopleIds = new Set(people.map((p) => p.id))
  const grants = staff ? db.grants : db.grants.filter((g) => full.has(g.personId) || ((summary.has(g.personId) || named.has(g.personId)) && g.status === 'ativo')).filter((g) => peopleIds.has(g.personId))

  return {
    people, grants, institutions: db.institutions, representations, vinculos, guardianships, documents,
    sectors: db.sectors, demandTypes: db.demandTypes, demands, notifications, announcements, exercises: db.exercises,
    plans, sessions, executions, courses, enrollments, certificates, audit: audit.slice(0, 500), imports,
  }
}
