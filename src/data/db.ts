import * as S from './seedCadastro'
import type {
  AccessEntry, Announcement, Attendance, AuditEntry, Competition, Consent, Entry, Message, Certificate, Course, Demand, DemandType, DocumentRec, Enrollment, Execution, Exercise, Guardianship,
  ImportReport, Institution, Notification, Person, Plan, Representation, RoleGrant, Sector, Session, Vinculo,
} from './types'

/** Banco completo do app: uma coleção por entidade. */
export interface Db {
  people: Person[]
  grants: RoleGrant[]
  institutions: Institution[]
  representations: Representation[]
  vinculos: Vinculo[]
  guardianships: Guardianship[]
  documents: DocumentRec[]
  sectors: Sector[]
  demandTypes: DemandType[]
  demands: Demand[]
  notifications: Notification[]
  announcements: Announcement[]
  exercises: Exercise[]
  plans: Plan[]
  sessions: Session[]
  executions: Execution[]
  courses: Course[]
  enrollments: Enrollment[]
  certificates: Certificate[]
  audit: AuditEntry[]
  imports: ImportReport[]
  /** Aceites LGPD: não podem ser editados nem apagados. */
  consents: Consent[]
  /** Registro de acesso a documentos: só recebe inclusões. */
  accessLog: AccessEntry[]
  competitions: Competition[]
  entries: Entry[]
  messages: Message[]
  attendances: Attendance[]
}

export const COLLECTIONS: (keyof Db)[] = ['people', 'grants', 'institutions', 'representations', 'vinculos', 'guardianships', 'documents', 'sectors', 'demandTypes', 'demands', 'notifications', 'announcements', 'exercises', 'plans', 'sessions', 'executions', 'courses', 'enrollments', 'certificates', 'audit', 'imports', 'consents', 'accessLog', 'competitions', 'entries', 'messages', 'attendances']

export const emptyDb = (): Db => Object.fromEntries(COLLECTIONS.map((k) => [k, []])) as unknown as Db

/** Dados fictícios de demonstração. */
export const seedDb = (): Db => JSON.parse(JSON.stringify({
  people: S.seedPeople, grants: S.seedGrants, institutions: S.seedInstitutions, representations: S.seedRepresentations,
  vinculos: S.seedVinculos, guardianships: S.seedGuardianships, documents: S.seedDocuments, sectors: S.seedSectors,
  demandTypes: S.seedDemandTypes, demands: S.seedDemands, notifications: S.seedNotifications, announcements: S.seedAnnouncements,
  exercises: S.seedExercises, plans: S.seedPlans, sessions: S.seedSessions, executions: S.seedExecutions, courses: S.seedCourses,
  enrollments: S.seedEnrollments, certificates: S.seedCertificates, audit: S.seedAudit, imports: S.seedImports,
  consents: S.seedConsents, accessLog: S.seedAccessLog, competitions: S.seedCompetitions, entries: S.seedEntries, messages: S.seedMessages, attendances: S.seedAttendances,
}))

/** Dados salvos por uma versão anterior da demonstração: acrescenta os assuntos de demanda criados depois, na ordem atual. */
export const completarAssuntos = (db: Db): Db => {
  const salvos = db.demandTypes ?? []
  if (S.seedDemandTypes.every((t) => salvos.some((x) => x.id === t.id))) return db
  return { ...db, demandTypes: [...S.seedDemandTypes.map((t) => salvos.find((x) => x.id === t.id) ?? { ...t }), ...salvos.filter((x) => !S.seedDemandTypes.some((t) => t.id === x.id))] }
}

/** Dados de referência para um banco de produção novo: estrutura institucional, setores, tipos de demanda e biblioteca. */
export const productionBaseDb = (): Db => {
  const s = seedDb()
  return { ...emptyDb(), sectors: s.sectors, demandTypes: s.demandTypes, exercises: s.exercises, institutions: s.institutions.filter((i) => i.type === 'confederacao') }
}
