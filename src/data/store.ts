import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import type {
  Announcement, Certificate, Course, DemandEvent, DemandFlow, DemandStatus, DocumentRec, Execution, Person, Plan, PlanItem,
  Priority, ProfileId, Route, Session, Situacao, VideoUpload, Vinculo, ImportReport,
} from './types'
import { uid } from './util'
import { type Db, seedDb, emptyDb } from './db'
import { apply, Forbidden, Invalid, type ActionName, type ActionArgs, type ActionResult } from '../domain/actions'
import { api, ApiError, SERVER_MODE } from './backend'

export type { Db }

export interface Toast { id: string; text: string; tone?: 'ok' | 'danger' | 'info' }

export interface AppState {
  db: Db
  userId: string | null
  /** Contexto de atuação: nome próprio (undefined) ou instituição representada. */
  actingInstitutionId?: string
  online: boolean
  lastSyncAt: string
  theme: 'system' | 'light' | 'dark'
  seenOnboarding: boolean
  toasts: Toast[]
  /** 'demo': tudo no aparelho, com dados fictícios. 'server': dados reais, regras verificadas no servidor. */
  mode: 'demo' | 'server'
  /** Ações feitas sem conexão (modo servidor), enviadas na ordem ao reconectar. */
  outbox: { id: string; name: ActionName; args: unknown; actingInstitutionId?: string }[]
  booting: boolean

  // sessão
  login: (personId: string) => void
  loginWithServer: (userId: string, db: Db) => void
  logout: () => void
  refresh: () => Promise<void>
  setActing: (institutionId?: string) => void
  setOnline: (online: boolean) => void
  setTheme: (t: AppState['theme']) => void
  resetDemo: () => void
  toast: (text: string, tone?: Toast['tone']) => void
  dismissToast: (id: string) => void
  log: (action: string, target: string, detail?: string) => void
  markRead: (id: string) => void
  markAllRead: () => void

  // Fase 1
  signup: (p: { name: string; birth: string; email: string; phone: string; city: string; uf: string; cpf?: string; profile: ProfileId; institutionId: string; coachId?: string; category?: string; guardian?: { name: string; email: string; relation: string } }) => string
  updatePerson: (id: string, patch: Partial<Person>, needsReview: boolean, fieldsLabel: string) => void
  setPersonStatus: (id: string, to: Situacao, reason?: string) => void
  createInstitution: (a: ActionArgs<'createInstitution'>) => string
  setInstitutionStatus: (id: string, to: Situacao, reason?: string, affiliationUntil?: string) => void
  invitePerson: (a: ActionArgs<'invitePerson'>) => string
  requestVinculo: (v: { personId: string; kind: Vinculo['kind']; institutionId: string; coachId?: string; category?: string; transferFromId?: string }) => void
  setVinculoStatus: (id: string, to: Situacao, reason?: string) => void
  grantRole: (personId: string, profile: ProfileId, institutionId: string, sectorId?: string) => void
  setGrantStatus: (grantId: string, to: Situacao, reason?: string) => void
  upsertDocument: (d: { docId?: string; ownerKind: DocumentRec['ownerKind']; ownerId: string; type: string; fileName: string; size: number; fileId?: string; validUntil?: string; restricted?: boolean; note?: string }) => string
  reviewDocument: (docId: string, to: DocumentRec['status'], note?: string) => void
  importBatch: (r: Omit<ImportReport, 'id' | 'at' | 'by'>, newPeople: { name: string; birth: string; email: string; category?: string }[]) => void

  // Fase 2
  createDemand: (d: { flow: DemandFlow; type: string; subject: string; description: string; priority: Priority; recipients?: string[]; assigneeId?: string; sectorId?: string; attachment?: { fileName: string; size: number; fileId?: string } }) => string
  addDemandEvent: (id: string, e: { kind: DemandEvent['kind']; text?: string; visibility: DemandEvent['visibility']; attachment?: DemandEvent['attachment'] }) => void
  changeDemandStatus: (id: string, to: DemandStatus, text: string, visibility?: DemandEvent['visibility']) => void
  assignDemand: (id: string, sectorId: string, assigneeId: string | undefined, priority?: Priority) => void
  forwardDemand: (id: string, toPersonId: string, text: string) => void
  markDemandRead: (id: string) => void
  sendAnnouncement: (a: Omit<Announcement, 'id' | 'at' | 'delivered' | 'read' | 'authorId' | 'institutionId'>) => void
  readAnnouncement: (id: string) => void

  // Fase 3
  savePlan: (plan: Plan, sessions: Session[]) => void
  publishPlan: (planId: string) => void
  updateSession: (sessionId: string, items: PlanItem[], guidance: string | undefined, summary: string) => void
  registerExecution: (e: Omit<Execution, 'id' | 'at' | 'pendingSync' | 'feedback' | 'clientId'> & { clientId?: string }) => string
  addFeedback: (executionId: string, text: string) => void
  addVideo: (executionId: string, v: Omit<VideoUpload, 'id' | 'status' | 'progress'>) => void
  tickVideos: () => void
  retryVideo: (executionId: string, videoId: string) => void

  // Fase 4
  enroll: (courseId: string, personId: string) => void
  approveEnrollment: (enrollmentId: string, approve: boolean) => void
  completeLesson: (enrollmentId: string, lessonId: string) => void
  openLesson: (enrollmentId: string, lessonId: string) => void
  submitQuiz: (enrollmentId: string, answers: number[]) => Promise<{ score: number; passed: boolean; certificateId?: string; correct: number[] } | null>
  setCertificateStatus: (id: string, status: Certificate['status'], note: string) => void
  saveCourse: (c: Course) => void
}

const safeStorage: StateStorage = {
  getItem: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  setItem: (k, v) => { try { localStorage.setItem(k, v) } catch { /* sem armazenamento */ } },
  removeItem: (k) => { try { localStorage.removeItem(k) } catch { /* noop */ } },
}

/** Ações que só fazem sentido com o servidor respondendo (o resultado depende de dados que o aparelho não tem). */
const SERVER_ONLY: ActionName[] = ['submitQuiz', 'signup']

export const useApp = create<AppState>()(persist((set, get) => {
  const ctx = () => ({ userId: get().userId ?? '', actingInstitutionId: get().actingInstitutionId, online: get().online, now: new Date().toISOString(), uid })

  const fail = (e: unknown) => {
    if (e instanceof Forbidden || e instanceof Invalid || e instanceof ApiError) get().toast(e.message, 'danger')
    else { console.error(e); get().toast('Algo deu errado. Tente de novo.', 'danger') }
  }

  async function send(name: ActionName, args: unknown, actingInstitutionId?: string) {
    const r = await api.action(name, args, { actingInstitutionId, online: true })
    set({ db: r.db, lastSyncAt: r.serverTime })
    return r.result
  }

  /** Executa uma ação: aplica no aparelho (resposta imediata) e, em modo servidor, confirma na API. */
  function run<N extends ActionName>(name: N, args: ActionArgs<N>): ActionResult<N> | undefined {
    let result: ActionResult<N> | undefined
    try {
      const r = apply(get().db, ctx(), name, args)
      set({ db: r.db })
      result = r.result
    } catch (e) { fail(e); return undefined }
    if (get().mode === 'server') {
      if (!get().online) {
        set((s) => ({ outbox: [...s.outbox, { id: uid('ob'), name, args, actingInstitutionId: s.actingInstitutionId }] }))
      } else {
        send(name, args, get().actingInstitutionId).catch((e) => {
          if (e instanceof ApiError && e.status === 0) { set((s) => ({ online: false, outbox: [...s.outbox, { id: uid('ob'), name, args, actingInstitutionId: s.actingInstitutionId }] })); return }
          fail(e); get().refresh()
        })
      }
    }
    return result
  }

  async function flushOutbox() {
    const queue = get().outbox
    for (const item of queue) {
      try { await send(item.name, item.args, item.actingInstitutionId) } catch (e) {
        if (e instanceof ApiError && e.status === 0) { set({ online: false }); return }
        fail(e)
      }
      set((s) => ({ outbox: s.outbox.filter((x) => x.id !== item.id) }))
    }
    if (queue.length) get().toast(`${queue.length} ${queue.length === 1 ? 'registro enviado' : 'registros enviados'} sem duplicidade`, 'ok')
  }

  return {
    db: SERVER_MODE ? emptyDb() : seedDb(),
    userId: null,
    actingInstitutionId: undefined,
    online: true,
    lastSyncAt: new Date().toISOString(),
    theme: 'system',
    seenOnboarding: false,
    toasts: [],
    mode: SERVER_MODE ? 'server' : 'demo',
    outbox: [],
    booting: SERVER_MODE,

    login: (personId) => {
      set({ userId: personId, actingInstitutionId: undefined, seenOnboarding: true })
      run('log', { action: 'Entrou no aplicativo', target: get().db.people.find((p) => p.id === personId)?.name ?? '' })
    },
    loginWithServer: (userId, db) => set({ userId, db, actingInstitutionId: undefined, seenOnboarding: true, lastSyncAt: new Date().toISOString(), booting: false }),
    logout: () => {
      // Ao sair, os dados sincronizados deixam o aparelho; o que não foi enviado fica guardado para a próxima conexão.
      if (get().mode === 'server') { api.logout().catch(() => {}); set({ db: emptyDb() }) }
      set({ userId: null, actingInstitutionId: undefined })
    },
    refresh: async () => {
      if (get().mode !== 'server') return
      try {
        const s = await api.state()
        set({ userId: s.userId, db: s.userId ? s.db : emptyDb(), lastSyncAt: s.serverTime, booting: false, online: true })
        if (s.userId && get().outbox.length) await flushOutbox()
      } catch (e) {
        set({ booting: false })
        if (e instanceof ApiError && e.status === 0) set({ online: false })
      }
    },
    setActing: (institutionId) => {
      const prev = get().actingInstitutionId
      set({ actingInstitutionId: institutionId })
      if (run('setActing', { institutionId }) === undefined && institutionId) set({ actingInstitutionId: prev })
    },
    setOnline: (online) => {
      set({ online })
      if (!online) return
      const synced = run('syncOffline', undefined as never) ?? 0
      set({ lastSyncAt: new Date().toISOString() })
      if (get().mode === 'server') flushOutbox()
      else if (synced) get().toast(`${synced} ${synced === 1 ? 'registro sincronizado' : 'registros sincronizados'} sem duplicidade`, 'ok')
    },
    setTheme: (theme) => set({ theme }),
    resetDemo: () => { if (get().mode === 'demo') set({ db: seedDb(), userId: null, actingInstitutionId: undefined, online: true, toasts: [], outbox: [] }) },
    toast: (text, tone = 'ok') => {
      const id = uid('t')
      set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }))
      setTimeout(() => get().dismissToast(id), 3600)
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    log: (action, target, detail) => { run('log', { action, target, detail }) },
    markRead: (id) => { run('markRead', { id }) },
    markAllRead: () => { run('markAllRead', undefined as never) },

    // ---------------- Fase 1 ----------------
    signup: (p) => {
      const id = uid('p')
      if (get().mode === 'server') return id // no modo servidor o cadastro passa pela verificação de e-mail (tela de criar conta)
      const r = run('signup', { ...p, id })
      if (r) set({ userId: r, actingInstitutionId: undefined, seenOnboarding: true })
      return r ?? ''
    },
    updatePerson: (id, patch, _needsReview, fieldsLabel) => { run('updatePerson', { id, patch: patch as Record<string, string>, fieldsLabel }) },
    setPersonStatus: (id, to, reason) => { run('setPersonStatus', { id, to, reason }) },
    createInstitution: (a) => run('createInstitution', { ...a, id: uid('i') }) ?? '',
    setInstitutionStatus: (id, to, reason, affiliationUntil) => { run('setInstitutionStatus', { id, to, reason, affiliationUntil }) },
    invitePerson: (a) => run('invitePerson', { ...a, id: uid('p') }) ?? '',
    requestVinculo: (v) => { run('requestVinculo', v) },
    setVinculoStatus: (id, to, reason) => { run('setVinculoStatus', { id, to, reason }) },
    grantRole: (personId, profile, institutionId, sectorId) => { run('grantRole', { personId, profile, institutionId, sectorId }) },
    setGrantStatus: (grantId, to, reason) => { run('setGrantStatus', { grantId, to, reason }) },
    upsertDocument: (d) => run('upsertDocument', { ...d, id: d.docId ? undefined : uid('doc') }) ?? '',
    reviewDocument: (docId, to, note) => { run('reviewDocument', { docId, to, note }) },
    importBatch: (report, people) => { run('importBatch', { report, people }) },

    // ---------------- Fase 2 ----------------
    createDemand: (d) => run('createDemand', { ...d, id: uid('d') }) ?? '',
    addDemandEvent: (id, e) => { run('addDemandEvent', { id, ...e }) },
    changeDemandStatus: (id, to, text, visibility) => { run('changeDemandStatus', { id, to, text, visibility }) },
    assignDemand: (id, sectorId, assigneeId, priority) => { run('assignDemand', { id, sectorId, assigneeId, priority }) },
    forwardDemand: (id, toPersonId, text) => { run('forwardDemand', { id, toPersonId, text }) },
    markDemandRead: (id) => { run('markDemandRead', { id }) },
    sendAnnouncement: (a) => { run('sendAnnouncement', a) },
    readAnnouncement: (id) => { run('readAnnouncement', { id }) },

    // ---------------- Fase 3 ----------------
    savePlan: (plan, sessions) => { run('savePlan', { plan, sessions }) },
    publishPlan: (planId) => { run('publishPlan', { planId }) },
    updateSession: (sessionId, items, guidance, summary) => { run('updateSession', { sessionId, items, guidance, summary }) },
    registerExecution: (e) => run('registerExecution', { ...e, id: uid('ex'), clientId: e.clientId ?? uid('c') }) ?? '',
    addFeedback: (executionId, text) => { run('addFeedback', { executionId, text }) },
    addVideo: (executionId, video) => { run('addVideo', { executionId, video }) },
    tickVideos: () => {
      // Simulação do progresso de envio no modo demonstração (no servidor o envio é real).
      const s = get()
      if (s.mode !== 'demo' || !s.db.executions.some((e) => e.videos.some((v) => v.status === 'enviando'))) return
      set({ db: { ...s.db, executions: s.db.executions.map((e) => (e.videos.some((v) => v.status === 'enviando') ? { ...e, videos: e.videos.map((v) => {
        if (v.status !== 'enviando') return v
        if (!s.online) return { ...v, status: 'falhou' as const }
        if (v.fileName.includes('falha') && !v.failedOnce && v.progress >= 40) return { ...v, status: 'falhou' as const, failedOnce: true }
        const progress = Math.min(100, v.progress + 7)
        return { ...v, progress, status: progress >= 100 ? ('enviado' as const) : ('enviando' as const) }
      }) } : e)) } })
    },
    retryVideo: (executionId, videoId) => { run('retryVideo', { executionId, videoId }) },

    // ---------------- Fase 4 ----------------
    enroll: (courseId, personId) => { run('enroll', { courseId, personId }) },
    approveEnrollment: (enrollmentId, approve) => { run('approveEnrollment', { enrollmentId, approve }) },
    completeLesson: (enrollmentId, lessonId) => { run('completeLesson', { enrollmentId, lessonId }) },
    openLesson: (enrollmentId, lessonId) => { run('openLesson', { enrollmentId, lessonId }) },
    submitQuiz: async (enrollmentId, answers) => {
      if (get().mode === 'server') {
        try { return await send('submitQuiz', { enrollmentId, answers }, get().actingInstitutionId) as ActionResult<'submitQuiz'> } catch (e) { fail(e); return null }
      }
      return run('submitQuiz', { enrollmentId, answers }) ?? null
    },
    setCertificateStatus: (id, status, note) => { run('setCertificateStatus', { id, status, note }) },
    saveCourse: (course) => { run('saveCourse', { course }) },
  }
}, {
  name: SERVER_MODE ? 'cblp-app-server-v1' : 'cblp-app-v1',
  storage: createJSONStorage(() => safeStorage),
  // Em modo servidor guardamos no aparelho só o necessário para uso sem conexão (dados do próprio usuário, já filtrados pelo servidor).
  partialize: (s) => ({ db: s.db, userId: s.userId, actingInstitutionId: s.actingInstitutionId, online: s.online, theme: s.theme, seenOnboarding: s.seenOnboarding, lastSyncAt: s.lastSyncAt, outbox: s.outbox }),
}))

export const useDb = () => useApp((s) => s.db)
export const useMe = () => {
  const id = useApp((s) => s.userId)
  const db = useApp((s) => s.db)
  return db.people.find((p) => p.id === id)!
}

export { SERVER_ONLY }
export type { Route }
