import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import type {
  Announcement, Certificate, Course, DemandEvent, DemandFlow, DemandStatus, DocumentRec, Execution, Plan, PlanItem,
  Priority, Route, Session, Situacao, VideoUpload,
} from './types'
import { uid } from './util'
import { type Db, seedDb, emptyDb, completarAssuntos } from './db'
import { apply, expireRegistrations, Forbidden, Invalid, type ActionName, type ActionArgs, type ActionResult, type SignupArgs } from '../domain/actions'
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

  /** Executa uma regra do domínio. Devolve false se foi recusada (a mensagem já aparece na tela). */
  act: <N extends ActionName>(name: N, args: ActionArgs<N>) => Exclude<ActionResult<N>, void> | true | false
  /** Como `act`, mas espera o servidor: para ações que dependem de dados que o aparelho não tem. */
  actServer: <N extends ActionName>(name: N, args: ActionArgs<N>) => Promise<boolean>

  // Fase 1
  signup: (p: SignupArgs) => string
  createInstitution: (a: Omit<ActionArgs<'createInstitution'>, 'id'>) => string
  invitePerson: (a: Omit<ActionArgs<'invitePerson'>, 'id'>) => string
  requestVinculo: (v: ActionArgs<'requestVinculo'>) => boolean
  setVinculoStatus: (id: string, to: Situacao, reason?: string) => boolean
  setGrantStatus: (grantId: string, to: Situacao, reason?: string) => boolean
  upsertDocument: (d: Omit<ActionArgs<'upsertDocument'>, 'id'>) => string
  reviewDocument: (docId: string, to: DocumentRec['status'], note?: string) => boolean
  importBatch: (r: ActionArgs<'importBatch'>['report'], newPeople: ActionArgs<'importBatch'>['people']) => void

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
const SERVER_ONLY: ActionName[] = ['submitQuiz', 'signup', 'proposeLink']

export const useApp = create<AppState>()(persist((set, get) => {
  const ctx = () => ({ userId: get().userId ?? '', actingInstitutionId: get().actingInstitutionId, online: get().online, now: new Date().toISOString(), uid })

  const fail = (e: unknown) => {
    if (e instanceof Forbidden || e instanceof Invalid || e instanceof ApiError) get().toast(e.message, 'danger')
    else { console.error(e); get().toast('Algo deu errado. Tente de novo.', 'danger') }
  }

  async function send(name: ActionName, args: unknown, actingInstitutionId?: string) {
    const r = await api.action(name, args, { actingInstitutionId, online: true })
    set({ db: r.db, lastSyncAt: r.serverTime, ...(r.userId === null ? { userId: null, actingInstitutionId: undefined } : {}) })
    return r.result
  }

  /** Executa uma ação: aplica no aparelho (resposta imediata) e, em modo servidor, confirma na API. */
  let refused = false
  function run<N extends ActionName>(name: N, args: ActionArgs<N>): ActionResult<N> | undefined {
    let result: ActionResult<N> | undefined
    refused = false
    try {
      const r = apply(get().db, ctx(), name, args)
      set({ db: r.db })
      result = r.result
    } catch (e) { refused = true; fail(e); return undefined }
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

  const act = <N extends ActionName>(name: N, args: ActionArgs<N>) => {
    const r = run(name, args)
    return (refused ? false : r === undefined || r === null ? true : r) as Exclude<ActionResult<N>, void> | true | false
  }

  /** Demonstração: o "sistema" marca como vencidos os registros com validade no passado (no servidor isso roda a cada consulta). */
  const expire = () => {
    if (get().mode !== 'demo') return
    const db = { ...get().db }
    expireRegistrations(db, ctx())
    if ((Object.keys(db) as (keyof Db)[]).some((k) => db[k] !== get().db[k])) set({ db })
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

    act,
    actServer: async (name, args) => {
      if (get().mode === 'demo') return act(name, args) !== false
      try { await send(name, args, get().actingInstitutionId); return true } catch (e) { fail(e); return false }
    },

    login: (personId) => {
      expire()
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
        set({ userId: s.userId, db: s.db, lastSyncAt: s.serverTime, booting: false, online: true })
        if (s.userId && get().outbox.length) await flushOutbox()
      } catch (e) {
        set({ booting: false })
        if (e instanceof ApiError && e.status === 0) set({ online: false })
      }
    },
    setActing: (institutionId) => {
      const prev = get().actingInstitutionId
      set({ actingInstitutionId: institutionId })
      if (act('setActing', { institutionId }) === false) set({ actingInstitutionId: prev })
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
      const r = act('signup', { ...p, id })
      if (typeof r !== 'string') return ''
      set({ userId: r, actingInstitutionId: undefined, seenOnboarding: true })
      return r
    },
    createInstitution: (a) => run('createInstitution', { ...a, id: uid('i') }) ?? '',
    invitePerson: (a) => run('invitePerson', { ...a, id: uid('p') }) ?? '',
    requestVinculo: (v) => act('requestVinculo', v) !== false,
    setVinculoStatus: (id, to, reason) => act('setVinculoStatus', { id, to, reason }) !== false,
    setGrantStatus: (grantId, to, reason) => act('setGrantStatus', { grantId, to, reason }) !== false,
    upsertDocument: (d) => run('upsertDocument', { ...d, id: d.docId ? undefined : uid('doc') }) ?? '',
    reviewDocument: (docId, to, note) => act('reviewDocument', { docId, to, note }) !== false,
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
  name: SERVER_MODE ? 'cblp-app-server-v2' : 'cblp-app-v2',
  storage: createJSONStorage(() => safeStorage),
  merge: (salvo, atual) => {
    const s = { ...atual, ...(salvo as Partial<AppState> | undefined) }
    return SERVER_MODE || !s.db ? s : { ...s, db: completarAssuntos(s.db) }
  },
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
