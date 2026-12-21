import { useEffect } from 'react'
import { Home, Inbox, Dumbbell, GraduationCap, LayoutGrid, UserRound, WifiOff, CloudUpload } from 'lucide-react'
import { useApp } from './data/store'
import { tabsFor } from './data/permissions'
import { useCtx, useNav, useRoute } from './nav'
import { renderRoute } from './routes'
import { Toaster } from './ui'
import { Login } from './screens/auth'
import { PortaoTermos, usePendingTerms } from './screens/cadastro/Aceites'
import { cx, ago } from './data/util'
import type { Route } from './data/types'

const TAB_ICON: Record<string, typeof Home> = { home: Home, demandas: Inbox, treinos: Dumbbell, cursos: GraduationCap, gestao: LayoutGrid, conta: UserRound }

/** Telas que pertencem a cada aba (para destacar a aba ativa). */
const TAB_OF: Partial<Record<Route['name'], string>> = {
  demandas: 'demandas', demanda: 'demandas', 'nova-demanda': 'demandas',
  treinos: 'treinos', sessao: 'treinos', 'registrar-execucao': 'treinos', execucao: 'treinos', 'atleta-treino': 'treinos', plano: 'treinos', 'novo-plano': 'treinos', exercicios: 'treinos',
  cursos: 'cursos', curso: 'cursos', aula: 'cursos', avaliacao: 'cursos', certificado: 'cursos',
  gestao: 'gestao', cadastros: 'gestao', pessoa: 'gestao', instituicoes: 'gestao', instituicao: 'gestao', importacao: 'gestao', comunicados: 'gestao', 'novo-comunicado': 'gestao', auditoria: 'gestao', indicadores: 'gestao', 'gestao-cursos': 'gestao', 'editar-curso': 'gestao', equipe: 'gestao', acessos: 'gestao',
  conta: 'conta', contexto: 'conta', privacidade: 'conta', mais: 'conta', aceites: 'conta', termo: 'conta',
}

function useThemeAttr() {
  const theme = useApp((s) => s.theme)
  useEffect(() => {
    const el = document.documentElement
    if (theme === 'system') el.removeAttribute('data-theme')
    else el.setAttribute('data-theme', theme)
  }, [theme])
}

function OfflineBar() {
  const online = useApp((s) => s.online)
  const lastSyncAt = useApp((s) => s.lastSyncAt)
  const pending = useApp((s) => s.db.executions.filter((e) => e.athleteId === s.userId && (e.pendingSync || e.videos.some((v) => v.status === 'aguardando_conexao'))).length)
  const setOnline = useApp((s) => s.setOnline)
  if (online) return null
  return (
    <div className="pad-x flex shrink-0 items-center gap-2 bg-ink py-2 text-[12.5px] text-bg" style={{ paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))' }} role="status">
      <WifiOff size={15} className="shrink-0" />
      <span className="min-w-0 flex-1 leading-tight">Sem conexão · dados de {ago(lastSyncAt)}{pending ? ` · ${pending} aguardando envio` : ''}</span>
      <button onClick={() => setOnline(true)} className="flex shrink-0 items-center gap-1 rounded-full bg-bg/15 px-2.5 py-1 font-semibold"><CloudUpload size={14} />Reconectar</button>
    </div>
  )
}

function TabBar() {
  const c = useCtx()
  const route = useRoute()
  const reset = useNav((s) => s.reset)
  const tabs = tabsFor(c)
  const active = TAB_OF[route.name] ?? 'home'
  const unread = c.db.demands.filter((d) => (d.recipientId === c.userId && d.status === 'aguardando_complemento') || (d.authorId === c.userId && d.status === 'aguardando_complemento' && d.flow === 'atendimento')).length
  return (
    <nav className="pad-x shrink-0 border-t border-line bg-surface/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} aria-label="Navegação principal">
      <ul className="flex">
        {tabs.map((t) => {
          const Icon = TAB_ICON[t.key]
          const on = active === t.key
          return (
            <li key={t.key} className="flex-1">
              <button onClick={() => reset({ name: t.route } as Route)} aria-current={on ? 'page' : undefined}
                className={cx('relative flex h-[60px] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition', on ? 'text-primary' : 'text-muted')}>
                <span className={cx('grid h-7 w-12 place-items-center rounded-full transition', on && 'bg-primary-soft')}>
                  <Icon size={21} strokeWidth={on ? 2.4 : 1.9} />
                </span>
                {t.label}
                {t.key === 'demandas' && unread > 0 && <span className="absolute right-[calc(50%-20px)] top-2 size-2 rounded-full bg-danger" />}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default function App() {
  useThemeAttr()
  const userId = useApp((s) => s.userId)
  const exists = useApp((s) => s.db.people.some((p) => p.id === s.userId))
  const route = useRoute()
  const gate = usePendingTerms()
  const tick = useApp((s) => s.tickVideos)
  const stackLen = useNav((s) => s.stack.length)

  useEffect(() => {
    const t = setInterval(tick, 600)
    return () => clearInterval(t)
  }, [tick])

  const mode = useApp((s) => s.mode)
  const booting = useApp((s) => s.booting)
  useEffect(() => {
    // Modo servidor: confirma a sessão e busca os dados atualizados; acompanha a conexão do aparelho.
    const st = useApp.getState()
    if (st.mode !== 'server') return
    st.refresh()
    const on = () => useApp.getState().setOnline(true)
    const off = () => useApp.getState().setOnline(false)
    const vis = () => { if (document.visibilityState === 'visible' && navigator.onLine) useApp.getState().refresh() }
    window.addEventListener('online', on); window.addEventListener('offline', off); document.addEventListener('visibilitychange', vis)
    if (!navigator.onLine) off()
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); document.removeEventListener('visibilitychange', vis) }
  }, [])

  useEffect(() => {
    // Atalhos do ícone instalado (manifest): ?ir=carteirinha, ?ir=nova-demanda
    const ir = new URLSearchParams(location.search).get('ir')
    if (userId && (ir === 'carteirinha' || ir === 'nova-demanda')) { useNav.getState().reset({ name: 'home' }); useNav.getState().push({ name: ir } as Route); history.replaceState(null, '', location.pathname) }
  }, [userId])

  useEffect(() => {
    // Atalho de conferência pública: #verificar abre a verificação sem login.
    if (location.hash === '#verificar' && userId) useNav.getState().reset({ name: 'verificar' })
  }, [userId])

  return (
    <div className="flex h-full w-full justify-center bg-bg sm:bg-surface-2 sm:py-6">
      <div className="relative flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-bg sm:rounded-[28px] sm:border sm:border-line sm:shadow-card">
        {mode === 'server' && booting ? (
          <div className="grid h-full place-items-center bg-brand text-brand-ink" role="status" aria-label="Carregando">
            <svg viewBox="0 0 120 48" className="h-10 w-24 animate-pulse" aria-hidden><rect x="6" y="21" width="108" height="6" rx="2" fill="var(--gold)" /><rect x="18" y="6" width="10" height="36" rx="3" fill="currentColor" /><rect x="92" y="6" width="10" height="36" rx="3" fill="currentColor" /></svg>
          </div>
        ) : !userId || !exists ? (
          <Login />
        ) : gate && route.name !== 'termo' ? (
          <main className="relative min-h-0 flex-1"><PortaoTermos personId={gate.personId} kinds={gate.kinds} /></main>
        ) : (
          <>
            <OfflineBar />
            <main key={`${route.name}-${stackLen}`} className="relative min-h-0 flex-1">{renderRoute(route)}</main>
            <TabBar />
          </>
        )}
        <Toaster />
      </div>
    </div>
  )
}
