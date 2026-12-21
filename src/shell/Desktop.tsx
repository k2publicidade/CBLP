// Versão de PC: menu lateral, barra de topo com busca geral (Ctrl+K) e conteúdo em largura total.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, Building2, ChevronLeft, ChevronRight, CloudUpload, CornerDownLeft, GraduationCap, Inbox, LogOut, Moon, Search, Sun, Trophy, WifiOff } from 'lucide-react'
import { useApp } from '../data/store'
import { useCtx, useNav, useRoute } from '../nav'
import { canViewDemand, canViewPerson, has, isStaff, profilesOf } from '../data/permissions'
import { DEMAND_STATUS, PROFILES } from '../data/labels'
import type { Route } from '../data/types'
import { ago, cx, normalize } from '../data/util'
import { Avatar, ConfirmSheet, IconButton } from '../ui'
import { PersonAvatar } from '../ui/domain'
import { Lockup } from '../ui/Logo'
import { ContextSwitcher } from '../screens/home'
import { unreadMessages } from '../screens/operacao'
import { PAGE, extraPages, menuFor } from './menu'

/** Em notebooks pequenos (até 1279px) o menu recolhe para ícones e devolve o espaço às tabelas. */
function Sidebar() {
  const c = useCtx()
  const route = useRoute()
  const stack = useNav((s) => s.stack)
  const reset = useNav((s) => s.reset)
  const logout = useApp((s) => s.logout)
  const [leave, setLeave] = useState(false)
  const me = c.db.people.find((p) => p.id === c.userId)!
  const groups = menuFor(c)
  const items = groups.flatMap((g) => g.items)
  const match = (r: Route) => items.find((i) => i.route.name === r.name || i.covers?.includes(r.name))
  // Uma tela aberta a partir de outra área continua marcada na área dela.
  const active = match(route) ?? [...stack].reverse().map(match).find(Boolean)
  const waiting = c.db.demands.filter((d) => d.status === 'aguardando_complemento' && (d.recipientId === c.userId || (d.authorId === c.userId && d.flow === 'atendimento'))).length
  const badge: Partial<Record<Route['name'], number>> = { mensagens: unreadMessages(c), demandas: waiting }
  const profile = profilesOf(c.db, c.userId)[0]
  return (
    <aside className="flex h-full w-[256px] shrink-0 flex-col bg-brand text-brand-ink max-xl:w-[76px]">
      <button onClick={() => reset({ name: 'home' })} aria-label="CBLP, ir para o início" className="px-5 pb-4 pt-5 text-left max-xl:px-[17px]"><Lockup className="max-xl:[&>span]:hidden" /></button>
      <nav aria-label="Navegação principal" className="scroll-area side-scroll min-h-0 flex-1 px-3 pb-4">
        {groups.map((g, k) => (
          <div key={g.title ?? k} className={cx(k > 0 && 'mt-4 max-xl:mt-3 max-xl:border-t max-xl:border-white/10 max-xl:pt-3')}>
            {g.title && <div className="px-3 pb-1.5 text-[12px] font-semibold text-brand-ink/50 max-xl:sr-only">{g.title}</div>}
            <ul className="flex flex-col gap-0.5">
              {g.items.map((i) => {
                const on = i === active, n = badge[i.route.name]
                return (
                  <li key={i.label}>
                    <button onClick={() => reset(i.route)} aria-current={on ? 'page' : undefined} title={i.label}
                      className={cx('relative flex h-9 w-full items-center gap-3 rounded-lg px-3 max-xl:h-10 max-xl:justify-center max-xl:px-0 text-left text-[14px] font-medium transition-colors', on ? 'bg-white/12 text-white' : 'text-brand-ink/75 hover:bg-white/6 hover:text-white')}>
                      <i.icon size={18} strokeWidth={on ? 2.3 : 1.9} className={cx('shrink-0', on && 'text-[color:var(--gold)]')} />
                      <span className="min-w-0 flex-1 truncate max-xl:sr-only">{i.label}</span>
                      {!!n && <span className="grid min-w-5 place-items-center rounded-full bg-gold px-1.5 text-[11.5px] font-bold leading-5 text-gold-ink tnum max-xl:absolute max-xl:right-1 max-xl:top-0.5 max-xl:min-w-4 max-xl:px-1 max-xl:text-[10.5px] max-xl:leading-4">{n}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-1 border-t border-white/10 p-3 max-xl:flex-col">
        <button onClick={() => reset({ name: 'conta' })} title="Minha conta" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-white/6">
          <Avatar name={me.name} hue={me.avatarHue} photo={me.photo} size={36} />
          <span className="min-w-0 max-xl:sr-only"><span className="block truncate text-[14px] font-semibold">{me.name}</span><span className="block truncate text-[12px] text-brand-ink/60">{profile ? PROFILES[profile].name : 'Minha conta'}</span></span>
        </button>
        <button aria-label="Sair" title="Sair" onClick={() => setLeave(true)} className="grid size-9 shrink-0 place-items-center rounded-lg text-brand-ink/70 hover:bg-white/10 hover:text-white"><LogOut size={17} /></button>
      </div>
      <ConfirmSheet open={leave} onClose={() => setLeave(false)} title="Sair da conta?" description="Os dados sincronizados saem deste computador." confirmLabel="Sair" onConfirm={() => { reset({ name: 'home' }); logout() }} />
    </aside>
  )
}

function Topbar({ onSearch }: { onSearch: () => void }) {
  const c = useCtx()
  const { stack, back, backTo, push } = useNav()
  const theme = useApp((s) => s.theme)
  const setTheme = useApp((s) => s.setTheme)
  const online = useApp((s) => s.online)
  const lastSyncAt = useApp((s) => s.lastSyncAt)
  const setOnline = useApp((s) => s.setOnline)
  const unread = c.db.notifications.filter((n) => n.personId === c.userId && !n.readAt).length
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  return (
    <div className="flex h-16 shrink-0 items-center gap-4 border-b border-line bg-surface px-8">
      <nav aria-label="Caminho" className="flex min-w-0 flex-1 items-center gap-1 text-[13.5px]">
        {stack.length > 1 && <button onClick={back} aria-label="Voltar" title="Voltar" className="-ml-2 mr-1 grid size-9 shrink-0 place-items-center rounded-lg hover:bg-surface-2"><ChevronLeft size={20} /></button>}
        {stack.slice(-3).map((r, i, l) => {
          const last = i === l.length - 1
          return (
            <Fragment key={i}>
              {i > 0 && <ChevronRight size={14} className="shrink-0 text-muted" />}
              {last ? <span aria-current="page" className="truncate font-semibold">{PAGE[r.name]}</span> : <button onClick={() => backTo(stack.length - l.length + i + 1)} className="truncate rounded text-muted hover:text-ink">{PAGE[r.name]}</button>}
            </Fragment>
          )
        })}
      </nav>
      {!online && <button onClick={() => setOnline(true)} className="flex h-9 items-center gap-2 rounded-lg bg-warn-soft px-3 text-[13px] font-semibold text-warn"><WifiOff size={16} />Sem conexão · dados de {ago(lastSyncAt)}<CloudUpload size={16} /></button>}
      <button onClick={onSearch} className="flex h-10 w-[280px] items-center gap-2.5 rounded-lg border border-line bg-bg px-3 text-left text-[14px] text-muted transition-colors hover:border-primary/50">
        <Search size={17} /><span className="flex-1 truncate">Buscar no sistema</span><kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-body text-[11.5px] font-medium">{mac ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      <ContextSwitcher />
      <div className="flex items-center gap-0.5">
        <IconButton label={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={19} /> : <Moon size={19} />}</IconButton>
        <IconButton label="Notificações" badge={unread} onClick={() => push({ name: 'notificacoes' })}><Bell size={19} /></IconButton>
      </div>
    </div>
  )
}

interface Hit { key: string; group: string; icon: React.ReactNode; title: string; sub?: string; route: Route }

/** Busca geral: telas, pessoas, instituições, demandas, competições e cursos que o perfil pode ver. */
function Palette({ onClose }: { onClose: () => void }) {
  const c = useCtx()
  const { reset, push } = useNav()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const hits = useMemo<Hit[]>(() => {
    const t = normalize(q.trim())
    const ok = (s: string) => normalize(s).includes(t)
    // Quem começa com o texto digitado ("Ana") vem antes de quem só o contém ("Juliana").
    const first = (s: string) => (` ${normalize(s)}`.includes(` ${t}`) ? 0 : 1)
    const pages = [...menuFor(c).flatMap((g) => g.items), ...extraPages(c)].filter((i) => !t || ok(i.label))
    const out: Hit[] = pages.slice(0, t ? 5 : 9).map((i) => ({ key: `t-${i.label}`, group: 'Telas', icon: <i.icon size={17} />, title: i.label, route: i.route }))
    if (t.length < 2) return out
    const manages = isStaff(c) || has(c, 8, 9)
    if (manages) {
      c.db.people.filter((p) => ok(`${p.name} ${p.cblpId ?? ''} ${p.email}`) && canViewPerson(c, p.id)).sort((a, b) => first(a.name) - first(b.name)).slice(0, 6).forEach((p) => out.push({ key: p.id, group: 'Pessoas', icon: <PersonAvatar id={p.id} size={28} />, title: p.name, sub: [p.cblpId, p.city && `${p.city}/${p.uf}`].filter(Boolean).join(' · '), route: { name: 'pessoa', id: p.id } }))
      c.db.institutions.filter((i) => ok(`${i.shortName} ${i.name}`)).slice(0, 5).forEach((i) => out.push({ key: i.id, group: 'Instituições', icon: <Building2 size={17} />, title: i.shortName, sub: i.name, route: { name: 'instituicao', id: i.id } }))
    }
    c.db.demands.filter((d) => ok(`${d.protocol} ${d.subject}`) && canViewDemand(c, d)).slice(0, 6).forEach((d) => out.push({ key: d.id, group: 'Demandas', icon: <Inbox size={17} />, title: d.subject, sub: `${d.protocol} · ${DEMAND_STATUS[d.status].label}`, route: { name: 'demanda', id: d.id } }))
    c.db.competitions.filter((k) => ok(`${k.name} ${k.city}`)).slice(0, 4).forEach((k) => out.push({ key: k.id, group: 'Competições', icon: <Trophy size={17} />, title: k.name, sub: k.city, route: { name: 'competicao', id: k.id } }))
    c.db.courses.filter((k) => ok(k.title) && k.status === 'publicado').slice(0, 4).forEach((k) => out.push({ key: k.id, group: 'Cursos', icon: <GraduationCap size={17} />, title: k.title, route: { name: 'curso', id: k.id } }))
    return out
  }, [q, c.db, c.userId, c.actingInstitutionId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setAt(0) }, [q])
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [at])
  const open = (h?: Hit) => { if (!h) return; onClose(); if (h.group === 'Telas') reset(h.route); else push(h.route) }
  return (
    <div className="fixed inset-0 z-[70] flex justify-center px-6 pt-[12vh]" role="dialog" aria-modal aria-label="Buscar no sistema">
      <div className="anim-fade absolute inset-0 bg-[rgb(5_12_24/.5)]" onClick={onClose} />
      <div className="anim-sheet relative flex h-fit max-h-[68vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search size={19} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, matrícula, protocolo ou tela" aria-label="Buscar no sistema" role="combobox" aria-expanded aria-controls="busca-lista" aria-activedescendant={hits[at] && `busca-${at}`}
            className="h-14 flex-1 bg-transparent text-[16px] !outline-none placeholder:text-muted"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setAt((n) => Math.min(n + 1, hits.length - 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => Math.max(n - 1, 0)) }
              else if (e.key === 'Enter') { e.preventDefault(); open(hits[at]) }
              else if (e.key === 'Escape') onClose()
            }} />
        </div>
        <div ref={list} id="busca-lista" role="listbox" aria-label="Resultados" className="scroll-area p-2">
          {hits.map((h, i) => (
            <Fragment key={h.key}>
              {h.group !== hits[i - 1]?.group && <div role="presentation" className="px-3 pb-1 pt-3 text-[12px] font-semibold text-muted">{h.group}</div>}
              <button id={`busca-${i}`} role="option" aria-selected={i === at} tabIndex={-1} onMouseMove={() => i !== at && setAt(i)} onClick={() => open(h)} className={cx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', i === at && 'bg-primary-soft')}>
                <span className="grid size-7 shrink-0 place-items-center text-primary">{h.icon}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-medium">{h.title}</span>{h.sub && <span className="block truncate text-[12.5px] text-muted">{h.sub}</span>}</span>
                {i === at && <CornerDownLeft size={15} className="text-muted" />}
              </button>
            </Fragment>
          ))}
          {!hits.length && <p className="px-3 py-8 text-center text-[14px] text-muted">Nada encontrado para “{q}”.</p>}
        </div>
      </div>
    </div>
  )
}

export function DesktopShell({ children }: { children: React.ReactNode }) {
  const [search, setSearch] = useState(false)
  const route = useRoute()
  useEffect(() => { document.title = route.name === 'home' ? 'CBLP' : `${PAGE[route.name]} · CBLP` }, [route.name])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch((s) => !s) } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  return (
    <div className="flex h-full w-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onSearch={() => setSearch(true)} />
        {children}
      </div>
      {search && <Palette onClose={() => setSearch(false)} />}
    </div>
  )
}

