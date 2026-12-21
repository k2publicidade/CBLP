// Modelo de dados do App CBLP. Uma pessoa = um cadastro único, usado por todas as fases.

export type ProfileId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

/** Situação cadastral. `complementacao` aparece na tela como "Com exigência". */
export type Situacao = 'pendente' | 'em_analise' | 'complementacao' | 'ativo' | 'rejeitado' | 'suspenso' | 'vencido' | 'inativo'

export interface StatusChange {
  at: string
  by: string // personId
  from?: Situacao
  to: Situacao
  reason?: string
}

export interface Person {
  id: string
  name: string
  socialName?: string
  birth: string // ISO date
  email: string
  phone: string
  city: string
  uf: string
  cpf?: string
  address?: string
  /** Categoria de competição. */
  gender?: 'F' | 'M'
  /** Estrangeiro sem CPF: identificado pelo passaporte. */
  foreigner?: boolean
  passport?: string
  rg?: string
  rgIssuer?: string
  birthplace?: string
  nationality?: string
  /** Filiação completa: mãe e pai, ou ambos os pais. */
  parent1?: string
  parent2?: string
  zip?: string
  emergency?: { name: string; phone: string; relation: string }
  /** Responsável legal informado no cadastro do menor. */
  guardian?: GuardianData
  /** Miniatura da foto (data URL) usada na carteirinha. */
  photo?: string
  /** Pendências que não impediram a aprovação (ex.: passaporte). */
  pendencies?: string[]
  /** Conferência da Secretaria, item a item. */
  checklist?: Record<string, boolean>
  /** Matrícula nacional CBLP — identificação única. */
  cblpId: string
  status: Situacao
  statusHistory: StatusChange[]
  createdAt: string
  lgpdConsentAt?: string
  avatarHue: number
  /** Perfil 7 */
  specialty?: string
  professionalRegistry?: string
  /** Perfil 6 */
  refereeLevel?: string
  /** Perfil 4: última categoria de peso em que competiu oficialmente (ou a pretendida, antes da estreia). */
  bodyweightCategory?: string
  /** Peso atual: pesagem oficial (atleta) ou informado pelo treinador (iniciante). */
  weight?: { kg: number; at: string; by: string; source: 'oficial' | 'treinador' | 'declarado' }
  /** Contas administrativas exigem verificação adicional (2 fatores). */
  mfaEnabled?: boolean
}

export interface GuardianData { name: string; cpf: string; relation: string; phone: string; email: string; /** Consta na filiação do menor. */ inParents?: boolean }

/** Concessão de perfil para uma pessoa (uma pessoa pode acumular perfis). */
export interface RoleGrant {
  id: string
  personId: string
  profile: ProfileId
  /** Instituição em que o perfil vale (federação, entidade, CBLP). */
  institutionId?: string
  /** Perfil 2: setor de atuação. */
  sectorId?: string
  /** Perfis 1 e 2: cargo (Supervisor, Auxiliar ou outro criado pelo Gestor). */
  cargo?: string
  /** Campos próprios do perfil (ver data/campos.ts). */
  data?: Record<string, string>
  scope?: 'nacional' | 'estadual' | 'institucional'
  status: Situacao
  start: string
  end?: string
  grantedBy?: string
  history: StatusChange[]
}

export type InstitutionType = 'confederacao' | 'federacao' | 'clube' | 'associacao' | 'nucleo'

export interface Institution {
  id: string
  name: string
  shortName: string
  type: InstitutionType
  cnpj?: string
  uf: string
  city: string
  address?: string
  email?: string
  phone?: string
  parentId?: string // entidade -> federação -> CBLP
  status: Situacao
  affiliation?: { status: Situacao; validUntil: string }
  zip?: string
  /** Logo ou foto (data URL reduzida). */
  photo?: string
  /** Campos próprios do perfil 8 ou 9 (ver data/campos.ts). */
  data?: Record<string, string>
  legalRep?: { personId?: string; name: string; cpf: string; address: string; zip: string; email: string; phone: string }
  /** Vínculo confirmado por quem está acima: CBLP para federações, federação para entidades. */
  linkConfirmed?: { at: string; by: string }
  history?: StatusChange[]
  checklist?: Record<string, boolean>
  createdAt?: string
}

/** Representante de instituição (perfis 8 e 9). Sem senha coletiva. */
export interface Representation {
  id: string
  personId: string
  institutionId: string
  role: string // ex.: Presidente, Secretário
  powers: string[]
  start: string
  end?: string
  status: Situacao
}

/** Vínculo esportivo (iniciante/atleta ↔ entidade/federação/treinador). Histórico preservado. */
export interface Vinculo {
  id: string
  personId: string
  kind: 'atleta' | 'iniciante' | 'treinador' | 'arbitro' | 'profissional'
  institutionId: string
  coachId?: string
  /** Vínculo com o treinador: confirmado pelo atleta ou, se menor, pelo responsável. Sem valor = confirmado. */
  coachStatus?: 'pendente' | 'ativo'
  category?: string
  start: string
  end?: string
  status: Situacao
  originVinculoId?: string // transferência: aponta para o vínculo anterior
  history: StatusChange[]
  requestedAt?: string
}

/** Relação de representação de menor ou de comissão técnica. Não é perfil principal. */
export interface Guardianship {
  id: string
  kind: 'responsavel' | 'comissao'
  holderId: string // responsável ou membro da comissão
  subjectId: string // menor ou praticante
  relation: string // Mãe, Nutricionista...
  powers: string[] // ex.: 'ver_treinos', 'ver_saude', 'assinar_documentos'
  start: string
  end?: string
  status: Situacao
}

export type DocStatus = 'em_analise' | 'aprovado' | 'rejeitado' | 'pendente' | 'vencido'

export interface DocVersion {
  v: number
  fileName: string
  size: number
  at: string
  by: string
  note?: string
  /** Arquivo guardado no servidor (modo produção). */
  fileId?: string
}

export interface DocumentRec {
  id: string
  ownerKind: 'pessoa' | 'instituicao' | 'demanda' | 'curso'
  ownerId: string
  type: string // RG, Atestado médico, Comprovante de residência...
  status: DocStatus
  validUntil?: string
  required?: boolean
  restricted?: boolean // dado sensível (saúde)
  /** Quem consulta só pode saber que o documento foi conferido: o arquivo não é enviado. */
  redacted?: boolean
  versions: DocVersion[]
  reviewNote?: string
  reviewedBy?: string
}

export interface Sector {
  id: string
  name: string
  description: string
  /** Cargos do setor. Supervisor e Auxiliar são únicos; o Gestor pode criar outros. */
  cargos?: string[]
}

export type DemandFlow = 'atendimento' | 'interno' | 'gestao'
export type DemandStatus = 'aberta' | 'triagem' | 'atendimento' | 'aguardando_complemento' | 'aguardando_decisao' | 'concluida' | 'cancelada'
export type Priority = 'baixa' | 'normal' | 'alta' | 'urgente'

export interface DemandEvent {
  id: string
  at: string
  by: string
  kind: 'criada' | 'mensagem' | 'nota' | 'status' | 'atribuicao' | 'encaminhamento' | 'anexo' | 'leitura' | 'sistema'
  text?: string
  /** 'publica' = visível ao solicitante; 'interna' = só perfis 1 e 2 autorizados. */
  visibility: 'publica' | 'interna'
  attachment?: { fileName: string; size: number; docId?: string }
  from?: DemandStatus
  to?: DemandStatus
}

export interface Demand {
  id: string
  protocol: string // CBLP-2026-000123
  flow: DemandFlow
  authorId: string
  /** Contexto: nome próprio (undefined) ou em nome de instituição. */
  actingInstitutionId?: string
  /** Destinatário pessoa (fluxo gestão) */
  recipientId?: string
  /** Pedido para vários destinatários: acompanhamentos individuais com mesma origem. */
  parentId?: string
  type: string
  subject: string
  description: string
  sectorId?: string
  assigneeId?: string
  priority: Priority
  dueAt: string
  slaPaused?: boolean
  status: DemandStatus
  createdAt: string
  updatedAt: string
  firstResponseAt?: string
  closedAt?: string
  events: DemandEvent[]
}

export interface DemandType {
  id: string
  name: string
  sectorId: string
  slaDays: number
  description: string
}

export type NotificationKind = 'demanda' | 'documento' | 'treino' | 'curso' | 'cadastro' | 'comunicado' | 'vencimento' | 'mensagem' | 'competicao'

export interface Notification {
  id: string
  personId: string
  kind: NotificationKind
  title: string
  body: string
  at: string
  readAt?: string
  route?: Route
}

export interface Announcement {
  id: string
  title: string
  body: string
  authorId: string
  institutionId?: string
  segment: { profiles?: ProfileId[]; institutionIds?: string[]; ufs?: string[] }
  at: string
  recipients: string[]
  delivered: string[]
  read: string[]
  channels: ('app' | 'email')[]
}

// ---------- Fase 3: Treinamento ----------

export interface Exercise {
  id: string
  name: string
  group: 'Arranco' | 'Arremesso' | 'Agachamento' | 'Puxadas' | 'Acessórios' | 'Mobilidade'
  cues: string[]
  videoMinutes: number
}

export interface PlanItem {
  id: string
  exerciseId: string
  sets: number
  reps: string // "3" ou "2+1"
  load: string // "75%" ou "60 kg"
  rest: string // "2 min"
  notes?: string
}

export interface Session {
  id: string
  planId: string
  date: string
  title: string
  items: PlanItem[]
  guidance?: string
  version: number
  versions: { v: number; at: string; by: string; summary: string }[]
}

export interface Plan {
  id: string
  coachId: string
  athleteIds: string[] // grupo ou individual
  title: string
  goal: string
  start: string
  end: string
  status: 'rascunho' | 'publicado' | 'encerrado'
  createdAt: string
  publishedAt?: string
}

export interface ItemResult {
  itemId: string
  done: 'sim' | 'parcial' | 'nao'
  setsDone: number
  loadUsed: string
  note?: string
}

export interface VideoUpload {
  id: string
  fileName: string
  sizeMb: number
  durationSec: number
  itemId?: string
  status: 'aguardando_conexao' | 'enviando' | 'falhou' | 'enviado'
  progress: number
  failedOnce?: boolean
}

export interface Execution {
  id: string
  sessionId: string
  athleteId: string
  sessionVersion: number
  status: 'realizado' | 'parcial' | 'nao_realizado'
  results: ItemResult[]
  rpe?: number
  notes?: string
  at: string
  /** registrado sem conexão e ainda não sincronizado */
  pendingSync?: boolean
  clientId: string // idempotência na sincronização
  videos: VideoUpload[]
  feedback: { id: string; by: string; at: string; text: string }[]
}

// ---------- Fase 4: Cursos ----------

export interface Lesson {
  id: string
  title: string
  kind: 'video' | 'texto' | 'material' | 'ao_vivo'
  minutes: number
  body: string
}

export interface CourseModule {
  id: string
  title: string
  lessons: Lesson[]
}

export interface QuizQuestion {
  id: string
  text: string
  options: string[]
  correct: number
}

export interface Course {
  id: string
  title: string
  summary: string
  audience: ProfileId[]
  requirements: string
  prerequisiteCourseId?: string
  hours: number
  enrollment: 'livre' | 'liberacao'
  availability: string
  completionRule: string
  modules: CourseModule[]
  quiz: { questions: QuizQuestion[]; passPercent: number; maxAttempts: number }
  status: 'rascunho' | 'em_revisao' | 'publicado'
  authorId: string
  instructorIds: string[]
  turma?: string
  coverHue: number
  delivery: 'app' | 'integrada' | 'externa'
  externalUrl?: string
}

export interface Enrollment {
  id: string
  courseId: string
  personId: string
  status: 'solicitada' | 'ativa' | 'concluida' | 'cancelada'
  enrolledAt: string
  enrolledBy: string
  completedLessonIds: string[]
  lastLessonId?: string
  attempts: { at: string; score: number; passed: boolean }[]
  certificateId?: string
}

export interface Certificate {
  id: string
  code: string // CBLP-CERT-XXXX-XXXX
  courseId: string
  personId: string
  issuedAt: string
  hours: number
  status: 'valido' | 'invalidado' | 'corrigido'
  statusNote?: string
}

// ---------- Auditoria e operação ----------

export interface AuditEntry {
  id: string
  at: string
  actorId: string
  actingInstitutionId?: string
  action: string
  target: string
  detail?: string
}

export interface ImportReport {
  id: string
  at: string
  by: string
  institutionId: string
  fileName: string
  accepted: number
  rejected: number
  review: number
  rows: { line: number; name: string; result: 'aceito' | 'rejeitado' | 'revisao'; reason?: string }[]
}

// ---------- Proteção de dados ----------

export type TermoId = 'privacidade' | 'uso' | 'responsavel' | 'imagem'

/** Registro do aceite. Não pode ser editado: a revogação é a única informação acrescentada depois. */
export interface Consent {
  id: string
  /** Titular dos dados (ou representante legal da instituição). */
  personId: string
  kind: TermoId
  version: string
  at: string
  ip?: string
  profile?: ProfileId
  /** CPF, passaporte ou CNPJ de quem aceitou. */
  document?: string
  institutionId?: string
  /** Responsável legal, se o titular é menor. */
  signer?: { name: string; cpf: string; relation: string; personId?: string }
  years?: number
  revokedAt?: string
  revokeReason?: string
}

/** Todo acesso, download e alteração de documento: quem, quando e qual documento. Só recebe inclusões. */
export interface AccessEntry {
  id: string
  at: string
  actorId: string
  action: 'visualizou' | 'baixou' | 'enviou' | 'conferiu'
  docId: string
  docType: string
  ownerKind: DocumentRec['ownerKind']
  ownerId: string
  ip?: string
}

// ---------- Competições ----------

export type CompetitionLevel = 'estadual' | 'nacional' | 'internacional'

export interface Competition {
  id: string
  name: string
  level: CompetitionLevel
  uf?: string
  city: string
  start: string
  end: string
  entriesUntil: string
  status: 'aberta' | 'encerrada' | 'realizada'
  /** Escala de arbitragem. A atuação é registrada pelo próprio árbitro depois do evento. */
  referees: { personId: string; role: string; actedAt?: string; note?: string }[]
}

export interface Entry {
  id: string
  competitionId: string
  personId: string
  institutionId: string
  requestedBy: string
  at: string
  weightCategory: string
  ageCategory: string
  /** `solicitada`: pedida pelo atleta, aguarda a entidade. */
  status: 'solicitada' | 'inscrita' | 'recusada'
  /** Atleta convocado para integrar a delegação. */
  called?: boolean
  result?: { bodyweight: number; snatch: number; cleanJerk: number; total: number; place?: number; at: string; by: string }
}

// ---------- Mensagens e atendimentos ----------

/** Conversa entre pessoas, setores (`setor:s_sec`) e instituições (`inst:i_x`). */
export interface Message {
  id: string
  /** Participantes em ordem alfabética, ex.: ['pessoa:p_ana', 'setor:s_tec']. */
  parties: [string, string]
  from: string
  /** Lado que enviou: um dos `parties`. */
  side: string
  text: string
  at: string
  readBy: string[]
}

/** Atendimento feito por profissional auxiliar. Dado de saúde: só profissional, atleta e responsável. */
export interface Attendance {
  id: string
  professionalId: string
  athleteId: string
  at: string
  kind: string
  notes: string
}

// ---------- Navegação ----------

export type Route =
  | { name: 'home' }
  | { name: 'carteirinha' }
  | { name: 'verificar'; code?: string }
  | { name: 'meu-cadastro' }
  | { name: 'vinculos' }
  | { name: 'novo-vinculo' }
  | { name: 'documentos' }
  | { name: 'minhas-atividades' }
  | { name: 'minha-instituicao'; id?: string }
  | { name: 'demandas'; tab?: string }
  | { name: 'demanda'; id: string }
  | { name: 'nova-demanda'; flow?: DemandFlow; recipientId?: string }
  | { name: 'treinos' }
  | { name: 'sessao'; id: string }
  | { name: 'registrar-execucao'; sessionId: string }
  | { name: 'execucao'; id: string }
  | { name: 'atleta-treino'; personId: string }
  | { name: 'plano'; id: string }
  | { name: 'novo-plano'; athleteId?: string }
  | { name: 'exercicios' }
  | { name: 'cursos'; tab?: string }
  | { name: 'curso'; id: string }
  | { name: 'aula'; courseId: string; lessonId: string }
  | { name: 'avaliacao'; courseId: string }
  | { name: 'certificado'; id: string }
  | { name: 'gestao-cursos' }
  | { name: 'editar-curso'; id?: string }
  | { name: 'gestao' }
  | { name: 'cadastros' }
  | { name: 'pessoa'; id: string }
  | { name: 'instituicoes' }
  | { name: 'instituicao'; id: string }
  | { name: 'importacao' }
  | { name: 'comunicados' }
  | { name: 'novo-comunicado' }
  | { name: 'auditoria' }
  | { name: 'indicadores' }
  | { name: 'notificacoes' }
  | { name: 'conta' }
  | { name: 'contexto' }
  | { name: 'privacidade' }
  | { name: 'representacao' }
  | { name: 'mais' }
  | { name: 'equipe' }
  | { name: 'acessos' }
  | { name: 'aceites' }
  | { name: 'termo'; id: TermoId }
  | { name: 'competicoes' }
  | { name: 'competicao'; id: string }
  | { name: 'mensagens' }
  | { name: 'conversa'; with: string; as: string }
  | { name: 'atendimentos' }

export type RouteName = Route['name']
