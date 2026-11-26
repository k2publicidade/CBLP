import * as S from './seed'
import type {
  Announcement, AuditEntry, Certificate, Course, Demand, DemandType, DocumentRec, Enrollment, Execution, Exercise, Guardianship,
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
}

export const COLLECTIONS: (keyof Db)[] = ['people', 'grants', 'institutions', 'representations', 'vinculos', 'guardianships', 'documents', 'sectors', 'demandTypes', 'demands', 'notifications', 'announcements', 'exercises', 'plans', 'sessions', 'executions', 'courses', 'enrollments', 'certificates', 'audit', 'imports']

export const emptyDb = (): Db => Object.fromEntries(COLLECTIONS.map((k) => [k, []])) as unknown as Db

/** Dados fictícios de demonstração. */
export const seedDb = (): Db => JSON.parse(JSON.stringify({
  people: S.seedPeople, grants: S.seedGrants, institutions: S.seedInstitutions, representations: S.seedRepresentations,
  vinculos: S.seedVinculos, guardianships: S.seedGuardianships, documents: S.seedDocuments, sectors: S.seedSectors,
  demandTypes: S.seedDemandTypes, demands: S.seedDemands, notifications: S.seedNotifications, announcements: S.seedAnnouncements,
  exercises: S.seedExercises, plans: S.seedPlans, sessions: S.seedSessions, executions: S.seedExecutions, courses: S.seedCourses,
  enrollments: S.seedEnrollments, certificates: S.seedCertificates, audit: S.seedAudit, imports: S.seedImports,
}))

/** Dados de referência para um banco de produção novo: estrutura institucional, setores, tipos de demanda e biblioteca. */
export const productionBaseDb = (): Db => {
  const s = seedDb()
  return { ...emptyDb(), sectors: s.sectors, demandTypes: s.demandTypes, exercises: s.exercises, institutions: s.institutions.filter((i) => i.type === 'confederacao') }
}
