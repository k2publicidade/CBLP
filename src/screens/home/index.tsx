import { useState } from 'react'
import { Bell, ChevronRight, ChevronDown, Inbox, FileText, MessageCircle, QrCode, Plus, Dumbbell, GraduationCap, Building2, Megaphone, Stethoscope, Trophy, Users, AlertTriangle, CheckCheck, BellOff } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { activeGrants, canReviewInstitution, canReviewPerson, canReviewRegistrations, canViewDemand, has, isStaff, ownInstitutions, representedInstitutions, scopeInstitutionIds, sectorOf, wardsOf } from '../../data/permissions'
import { PROFILES, SITUACAO, SITUACAO_HINT } from '../../data/labels'
import { sportCategory } from '../../data/categorias'
import { canConfirmInstitution, canManageVinculo, linkConfirmed } from '../../domain/cadastro'
import type { Notification } from '../../data/types'
import { Avatar, Banner, Button, Card, Chips, Empty, IconButton, List, Pill, Progress, Row, Screen, Section, Sheet, Stat, Table } from '../../ui'
import { useDesktop } from '../../ui/useDesktop'
import { Textura } from '../auth/Layout'
import { DemandPill, personName, instName, PersonAvatar } from '../../ui/domain'
import { useActivities } from '../cadastro'
import { unreadMessages } from '../operacao'
import { ago, cx, date, dateShort, daysUntil, dueLabel, firstName } from '../../data/util'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** Seletor do contexto de atuação (nome próprio ou instituição). */
export function ContextSwitcher({ onBrand }: { onBrand?: boolean }) {
  const c = useCtx()
  const setActing = useApp((s) => s.setActing)
  const toast = useApp((s) => s.toast)
  const [open, setOpen] = useState(false)
  const insts = representedInstitutions(c.db, c.userId)
  if (!insts.length) return null
  const current = c.actingInstitutionId ? instName(c.actingInstitutionId) : 'Nome próprio'
  return (
    <>
      <button onClick={() => setOpen(true)} className={cx('flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold', c.actingInstitutionId ? 'border-gold bg-gold-soft text-ink' : onBrand ? 'border-white/20 bg-white/10' : 'border-line bg-surface')}>
        {c.actingInstitutionId ? <Building2 size={15} /> : <Users size={15} />}<span className={onBrand && !c.actingInstitutionId ? 'text-brand-ink/70' : 'text-muted'}>Atuando como</span>{current}<ChevronDown size={15} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Atuar como" description="Cada ação fica registrada com o contexto escolhido. Não existe senha coletiva da instituição.">
        <List>
          <Row leading={<PersonAvatar id={c.userId} size={36} />} title={`${personName(c.userId)} (nome próprio)`} subtitle="Suas solicitações e dados pessoais" trailing={!c.actingInstitutionId ? <Pill tone="ok">Atual</Pill> : undefined} onClick={() => { setActing(undefined); setOpen(false); toast('Atuando em nome próprio', 'info') }} chevron={false} />
          {insts.map((i) => (
            <Row key={i.id} icon={<Building2 size={18} />} title={i.shortName} subtitle={c.db.representations.find((r) => r.personId === c.userId && r.institutionId === i.id)?.role} trailing={c.actingInstitutionId === i.id ? <Pill tone="ok">Atual</Pill> : undefined} onClick={() => { setActing(i.id); setOpen(false); toast(`Atuando em nome de ${i.shortName}`, 'info') }} chevron={false} />
          ))}
        </List>
      </Sheet>
    </>
  )
}

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function Home() {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  const reset = useNav((s) => s.reset)
  const me = c.db.people.find((p) => p.id === c.userId)!
  const unread = c.db.notifications.filter((n) => n.personId === c.userId && !n.readAt).length
  const grants = activeGrants(c.db, c.userId)
  const pendingAccount = me.status !== 'ativo'
  const blocked = ['suspenso', 'vencido', 'inativo', 'rejeitado'].includes(me.status)
  const acts = useActivities()
  const wards = wardsOf(c)
  const staff = isStaff(c)
  const rep = has(c, 8, 9)
  const today = new Date().toISOString().slice(0, 10)
  const todaySession = c.db.sessions.find((s) => s.date === today && c.db.plans.some((p) => p.id === s.planId && p.status === 'publicado' && p.athleteIds.includes(c.userId)))
  const todayDone = todaySession && c.db.executions.some((e) => e.sessionId === todaySession.id && e.athleteId === c.userId)
  // O treino de hoje já tem o próprio destaque.
  const todo = acts.filter((a) => a.state === 'pendente' && a.title !== todaySession?.title).slice(0, 4)
  const enrollment = c.db.enrollments.find((e) => e.personId === c.userId && e.status === 'ativa')
  const course = enrollment && c.db.courses.find((k) => k.id === enrollment.courseId)
  const lessonsTotal = course?.modules.flatMap((m) => m.lessons).length ?? 0
  const announcements = c.db.announcements.filter((a) => a.recipients.includes(c.userId)).slice(0, 2)
  const readAnn = useApp((s) => s.readAnnouncement)

  // Indicadores de fila para a equipe
  const sector = sectorOf(c)
  const open = c.db.demands.filter((d) => d.status !== 'concluida' && d.status !== 'cancelada' && !(d.flow === 'gestao' && !d.recipientId))
  const queue = open.filter((d) => !d.assigneeId && (d.status === 'aberta' || d.status === 'triagem'))
  const mine = open.filter((d) => d.assigneeId === c.userId)
  const late = open.filter((d) => daysUntil(d.dueAt) < 0 && !d.slaPaused)
  const scope = scopeInstitutionIds(c)
  // Secretaria: prontos para análise. Entidade e federação: vínculos que só elas confirmam.
  const reviewer = canReviewRegistrations(c)
  const toReview = reviewer ? c.db.people.filter((p) => (p.status === 'em_analise' || (p.status === 'pendente' && linkConfirmed(c.db, p.id))) && canReviewPerson(c, p.id)) : []
  const instReview = reviewer ? c.db.institutions.filter((i) => (i.status === 'pendente' || i.status === 'em_analise') && canReviewInstitution(c, i.id)) : []
  const toConfirm = rep && scope !== 'all' ? c.db.vinculos.filter((v) => v.status === 'pendente' && scope.includes(v.institutionId) && canManageVinculo(c, v.institutionId, v.kind)).map((v) => c.db.people.find((p) => p.id === v.personId)!).filter(Boolean) : []
  const instConfirm = rep && !staff ? c.db.institutions.filter((i) => i.status === 'pendente' && !i.linkConfirmed && canConfirmInstitution(c, i.id)) : []

  const primaryGrant = grants[0]
  const quick: { icon: React.ReactNode; label: string; badge?: number; on: () => void }[] = [
    { icon: <Plus size={22} />, label: 'Nova solicitação', on: () => go({ name: 'nova-demanda' }) },
    { icon: <MessageCircle size={21} />, label: 'Mensagens', badge: unreadMessages(c), on: () => go({ name: 'mensagens' }) },
    { icon: <Trophy size={21} />, label: 'Competições', on: () => go({ name: 'competicoes' }) },
    has(c, 7) ? { icon: <Stethoscope size={21} />, label: 'Atendimentos', on: () => go({ name: 'atendimentos' }) } : { icon: <FileText size={21} />, label: 'Documentos', on: () => go({ name: 'documentos' }) },
  ]

  const nextComps = c.db.competitions.filter((k) => k.end >= today).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3)
  const roles = grants.length ? grants.map((g) => `${PROFILES[g.profile].name}${g.institutionId ? ` · ${instName(g.institutionId)}` : ''}`) : wards.length ? ['Responsável legal'] : []

  const alerta = pendingAccount && (
    <Banner tone={blocked ? 'danger' : me.status === 'complementacao' ? 'warn' : 'info'} title={me.status === 'complementacao' ? 'Seu cadastro tem uma exigência' : `Cadastro ${SITUACAO[me.status].label.toLowerCase()}`}
      action={<Button size="sm" onClick={() => go({ name: 'meu-cadastro' })}>{me.status === 'complementacao' ? 'Resolver' : 'Ver andamento'}</Button>}>
      {SITUACAO_HINT[me.status]}{!blocked && ' Carteirinha, treinos e competições são liberados na aprovação.'}
    </Banner>
  )

  const carteirinha = primaryGrant && !pendingAccount && !staff && (
    <button onClick={() => go({ name: 'carteirinha' })} className="relative flex w-full items-center gap-4 overflow-hidden rounded-2xl bg-white/[.08] p-3.5 text-left text-brand-ink transition active:scale-[.99] lg:bg-brand lg:p-5 lg:hover:brightness-110">
      {desktop && <Textura className="pointer-events-none absolute -right-14 -top-16 w-[230px] opacity-[.09]" />}
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white text-[#0B1E3A]"><QrCode size={27} /></span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-[color:var(--gold)]">Carteirinha digital</span>
        <span className="block truncate font-display text-[19px] font-semibold leading-tight">{PROFILES[primaryGrant.profile].name} · {instName(primaryGrant.institutionId)}</span>
        <span className="block font-mono text-[12.5px] text-brand-ink/70">{me.cblpId}</span>
      </span>
      <ChevronRight className="relative shrink-0" size={20} />
    </button>
  )

  const decisoes = has(c, 1) && open.filter((d) => d.status === 'aguardando_decisao' && d.assigneeId === c.userId).map((d) => (
    <Card key={d.id} onClick={() => go({ name: 'demanda', id: d.id })}>
      <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-warn-soft text-warn"><AlertTriangle size={19} /></span><div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-warn">Aguardando sua decisão</div><div className="font-medium leading-snug">{d.subject}</div><div className="font-mono text-[12px] text-muted">{d.protocol}</div></div><ChevronRight size={18} className="text-muted" /></div>
    </Card>
  ))

  const fila = staff && (
    <Section title={sector ? `Fila · ${c.db.sectors.find((s) => s.id === sector)?.name}` : 'Visão nacional'} action={<Button variant="ghost" size="sm" className="-my-1.5 -mr-3" onClick={() => reset({ name: 'demandas' })}>Abrir fila</Button>}>
      <div className="grid grid-cols-3 gap-2 lg:gap-4">
        <Stat label="Na fila" value={queue.length} onClick={() => reset({ name: 'demandas' })} />
        <Stat label="Comigo" value={mine.length} onClick={() => reset({ name: 'demandas', tab: 'comigo' })} />
        <Stat label="Vencidas" value={late.length} tone={late.length ? 'danger' : undefined} onClick={() => reset({ name: 'demandas', tab: 'todas' })} />
      </div>
      {decisoes}
    </Section>
  )

  const pessoas = (list: typeof toReview, one: string, many: string, text: string) => list.length > 0 && (
    <Card onClick={() => go({ name: 'cadastros' })}>
      <div className="flex items-center gap-3">
        <div className="flex -space-x-2">{list.slice(0, 3).map((p) => <Avatar key={p.id} name={p.name} hue={p.avatarHue} photo={p.photo} size={34} ring />)}</div>
        <div className="min-w-0 flex-1"><div className="font-semibold">{list.length} {list.length === 1 ? one : many}</div><div className="text-[13px] text-muted">{text}</div></div>
        <ChevronRight size={18} className="text-muted" />
      </div>
    </Card>
  )
  const pendencias = <>
    {pessoas(toConfirm, 'vínculo para confirmar', 'vínculos para confirmar', 'Confirme quem faz parte. Depois a Secretaria analisa o cadastro.')}
    {pessoas(toReview, 'cadastro para analisar', 'cadastros para analisar', 'Conferir, aprovar ou devolver com exigência')}
    {instReview.length + instConfirm.length > 0 && <List>{[...instReview, ...instConfirm].map((i) => <Row key={i.id} icon={<Building2 size={18} />} title={i.shortName} subtitle={instConfirm.includes(i) ? 'Entidade pediu filiação à sua federação' : 'Cadastro de instituição para analisar'} onClick={() => go({ name: 'instituicao', id: i.id })} />)}</List>}
  </>

  const instituicoes = ownInstitutions(c.db, c.userId).map((i) => {
    const left = i.affiliation ? daysUntil(i.affiliation.validUntil) : null
    const count = c.db.vinculos.filter((v) => v.institutionId === i.id && v.status === 'ativo').length
    return (
      <Card key={i.id} onClick={() => go({ name: 'minha-instituicao', id: i.id })}>
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Building2 size={21} /></span>
          <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-muted">Minha instituição</div><div className="font-display text-[19px] font-semibold leading-tight">{i.shortName}</div><div className="text-[13px] text-muted">{i.status !== 'ativo' ? SITUACAO_HINT[i.status] : `${count} vínculos ativos`}{left != null ? ` · filiação até ${date(i.affiliation!.validUntil)}` : ''}</div></div>
          <ChevronRight size={18} className="text-muted" />
        </div>
        {left != null && left <= 30 && <div className="mt-3 flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-medium text-warn"><AlertTriangle size={15} />Filiação vence em {left} dias</div>}
      </Card>
    )
  })

  const representados = wards.length > 0 && (
    <Section title="Quem você representa">
      {wards.map((w) => {
        const p = c.db.people.find((x) => x.id === w)!
        const docsBad = c.db.documents.filter((d) => d.ownerId === w && (d.status === 'vencido' || d.status === 'pendente')).length
        const nextS = c.db.sessions.filter((s) => s.date >= today && c.db.plans.some((pl) => pl.id === s.planId && pl.status === 'publicado' && pl.athleteIds.includes(w))).sort((a, b) => a.date.localeCompare(b.date))[0]
        return (
          <Card key={w}>
            <div className="flex items-center gap-3"><Avatar name={p.name} hue={p.avatarHue} photo={p.photo} size={44} /><div className="min-w-0 flex-1"><div className="font-semibold">{p.name}</div><div className="text-[13px] text-muted">{[sportCategory(p), p.cblpId].filter(Boolean).join(' · ')}</div></div></div>
            <div className="mt-3 grid gap-2">
              {docsBad > 0 && <button onClick={() => go({ name: 'documentos' })} className="flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-left text-[13px] font-medium text-danger"><AlertTriangle size={15} />{docsBad} documento(s) vencido(s) ou pendente(s)<ChevronRight size={15} className="ml-auto" /></button>}
              {nextS && <button onClick={() => go({ name: 'sessao', id: nextS.id })} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left text-[13px] font-medium"><Dumbbell size={15} className="shrink-0" />Próximo treino: {nextS.title} · {date(nextS.date)}<ChevronRight size={15} className="ml-auto shrink-0 text-muted" /></button>}
            </div>
          </Card>
        )
      })}
    </Section>
  )

  const treino = todaySession && (
    <Card onClick={() => go({ name: todayDone ? 'sessao' : 'registrar-execucao', ...(todayDone ? { id: todaySession.id } : { sessionId: todaySession.id }) } as never)} className="!border-gold/60 !bg-gold-soft">
      <div className="flex items-center gap-3 lg:gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold text-gold-ink lg:size-14"><Dumbbell size={desktop ? 26 : 21} /></span>
        <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-warn">Treino de hoje</div><div className="font-display text-[19px] font-semibold leading-tight lg:text-[24px]">{todaySession.title}</div><div className="text-[13px] text-muted">{todaySession.items.length} exercícios · {todayDone ? 'registrado' : 'falta registrar'}</div></div>
        <ChevronRight size={18} className="text-muted" />
      </div>
    </Card>
  )

  const afazer = (
    <Section title="Para fazer agora" action={<Button variant="ghost" size="sm" className="-my-1.5 -mr-3" onClick={() => go({ name: 'minhas-atividades' })}>Ver tudo</Button>}>
      {todo.length ? (
        <List>{todo.map((a) => {
          const due = a.due ? dueLabel(a.due) : null
          return <Row key={a.id} icon={a.icon} title={a.title} subtitle={a.sub} onClick={a.go} meta={due ? <span className={cx('text-[12px] font-semibold', due.tone === 'danger' ? 'text-danger' : due.tone === 'warn' ? 'text-warn' : 'text-muted')}>{due.text}</span> : undefined} />
        })}</List>
      ) : <Empty icon={<CheckCheck />} title="Tudo em dia" text="Quando algo depender de você, aparece aqui com o prazo." />}
    </Section>
  )

  const curso = course && enrollment && (
    <Card onClick={() => go({ name: 'curso', id: course.id })}>
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><GraduationCap size={21} /></span>
        <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-muted">Continue o curso</div><div className="font-medium leading-snug">{course.title}</div><Progress className="mt-2" value={Math.round((enrollment.completedLessonIds.length / Math.max(1, lessonsTotal)) * 100)} /></div>
      </div>
    </Card>
  )

  const agenda = nextComps.length > 0 && (
    <Section title="Próximas competições" action={<Button variant="ghost" size="sm" className="-my-1.5 -mr-3" onClick={() => (desktop ? reset : go)({ name: 'competicoes' })}>Calendário</Button>}>
      <List>{nextComps.map((k) => (
        <Row key={k.id} leading={<span className="flex h-11 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-surface-2 leading-none"><b className="font-display text-[18px] tnum">{k.start.slice(8, 10)}</b><span className="mt-0.5 text-[11.5px] text-muted">{MES[+k.start.slice(5, 7) - 1]}</span></span>}
          title={k.name} subtitle={`${k.city}${k.status === 'aberta' && k.entriesUntil >= today ? ` · inscrições até ${dateShort(k.entriesUntil)}` : ''}`} onClick={() => go({ name: 'competicao', id: k.id })} />
      ))}</List>
    </Section>
  )

  const comunicados = announcements.length > 0 && (
    <Section title="Comunicados">
      {announcements.map((a) => {
        const read = a.read.includes(c.userId)
        return (
          <Card key={a.id} onClick={() => { readAnn(a.id) }}>
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted"><Megaphone size={19} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><span className="text-[12px] text-muted">{instName(a.institutionId)} · {ago(a.at)}</span>{!read && <span className="size-2 rounded-full bg-primary" aria-label="Não lido" />}</div>
                <div className="font-semibold leading-snug">{a.title}</div>
                <p className="mt-1 text-[13.5px] leading-snug text-muted">{a.body}</p>
                {!read && <span className="mt-2 inline-block text-[13px] font-semibold text-primary">Marcar como lido</span>}
              </div>
            </div>
          </Card>
        )
      })}
    </Section>
  )

  if (desktop) {
    const urgentes = open.filter((d) => canViewDemand(c, d)).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 6)
    return (
      <Screen title={`${greeting()}, ${firstName(me.name)}`} subtitle={roles.join('  ·  ')} actions={<Button icon={<Plus size={18} />} onClick={() => go({ name: 'nova-demanda' })}>Nova solicitação</Button>}
        aside={<>{carteirinha}{staff && pendencias}{staff && afazer}{!staff && curso}{agenda}{staff && curso}</>}>
        {alerta}{fila}
        {staff && (
          <Section title="Prazos mais próximos">
            {urgentes.length ? <Table label="Demandas com prazo mais próximo" rows={urgentes} rowKey={(d) => d.id} onRow={(d) => go({ name: 'demanda', id: d.id })} columns={[
              { head: 'Assunto', cell: (d) => <><div className="font-semibold leading-snug">{d.subject}</div><div className="text-[12.5px] text-muted">{d.protocol} · {personName(d.recipientId ?? d.authorId)}</div></> },
              { head: 'Situação', cell: (d) => <DemandPill s={d.status} /> },
              { head: 'Prazo', cell: (d) => { const due = dueLabel(d.dueAt); return d.slaPaused ? <span className="text-muted">Suspenso</span> : <span className={cx('whitespace-nowrap font-semibold', due.tone === 'danger' ? 'text-danger' : due.tone === 'warn' ? 'text-warn' : 'text-muted')}>{due.text}</span> } },
            ]} /> : <Empty icon={<CheckCheck />} title="Nenhuma demanda em aberto" />}
          </Section>
        )}
        {instituicoes}{!staff && pendencias}{treino}{representados}{!staff && afazer}{comunicados}
      </Screen>
    )
  }

  return (
    <div className="flex h-full flex-col anim-screen">
      <div className="scroll-area min-h-0 flex-1">
        <div className="relative overflow-hidden rounded-b-[26px] bg-brand text-brand-ink" style={{ paddingTop: 'calc(10px + env(safe-area-inset-top, 0px))' }}>
          <Textura className="pointer-events-none absolute -right-24 -top-24 w-[320px] opacity-[.06]" />
          <div className="pad-x relative mx-auto max-w-[760px] pb-5">
            <div className="flex items-center gap-3 py-2">
              <button onClick={() => reset({ name: 'conta' })} aria-label="Minha conta"><Avatar name={me.name} hue={me.avatarHue} photo={me.photo} size={46} /></button>
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-[24px] font-bold leading-tight">{greeting()}, {firstName(me.name)}</div>
                <div className="truncate text-[13px] text-brand-ink/70">{roles.join('  ·  ')}</div>
              </div>
              <IconButton label="Notificações" badge={unread} className="!text-brand-ink hover:!bg-white/10" onClick={() => go({ name: 'notificacoes' })}><Bell size={22} /></IconButton>
            </div>
            <div className="mt-1 empty:hidden"><ContextSwitcher onBrand /></div>
            {carteirinha && <div className="mt-3">{carteirinha}</div>}
            <div className="mt-4 grid grid-cols-4 gap-1">
              {quick.map((q) => (
                <button key={q.label} onClick={q.on} className="flex flex-col items-center gap-1.5 rounded-xl py-1.5 text-center text-[12px] font-medium leading-tight transition active:scale-95">
                  <span className="relative grid size-12 place-items-center rounded-2xl bg-white/10">{q.icon}{!!q.badge && <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-gold px-1 text-[11.5px] font-bold leading-5 text-gold-ink">{q.badge}</span>}</span>{q.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="pad-x mx-auto flex max-w-[760px] flex-col gap-6 pb-8 pt-5">
          {alerta}{fila}{pendencias}{instituicoes}{representados}{treino}{afazer}{curso}{agenda}{comunicados}
        </div>
      </div>
    </div>
  )
}

// ---------------- Notificações ----------------

const KIND_ICON: Record<Notification['kind'], React.ReactNode> = {
  demanda: <Inbox size={18} />, documento: <FileText size={18} />, treino: <Dumbbell size={18} />, curso: <GraduationCap size={18} />, cadastro: <Users size={18} />, comunicado: <Megaphone size={18} />, vencimento: <AlertTriangle size={18} />, mensagem: <MessageCircle size={18} />, competicao: <Trophy size={18} />,
}

export function Notificacoes() {
  const c = useCtx()
  const go = useGo()
  const markRead = useApp((s) => s.markRead)
  const markAll = useApp((s) => s.markAllRead)
  const [kind, setKind] = useState<'todas' | Notification['kind']>('todas')
  const all = c.db.notifications.filter((n) => n.personId === c.userId).sort((a, b) => b.at.localeCompare(a.at))
  const list = all.filter((n) => kind === 'todas' || n.kind === kind)
  const today = list.filter((n) => Date.now() - new Date(n.at).getTime() < 86400000)
  const older = list.filter((n) => !today.includes(n))
  const kinds = [...new Set(all.map((n) => n.kind))]
  const label: Record<Notification['kind'], string> = { demanda: 'Demandas', documento: 'Documentos', treino: 'Treinos', curso: 'Cursos', cadastro: 'Cadastro', comunicado: 'Comunicados', vencimento: 'Vencimentos', mensagem: 'Mensagens', competicao: 'Competições' }
  const group = (title: string, items: Notification[]) => items.length > 0 && (
    <Section title={title}>
      <List>{items.map((n) => (
        <Row key={n.id} icon={KIND_ICON[n.kind]} title={<span className="flex items-center gap-2">{!n.readAt && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" />}<span className={cx(!n.readAt && 'font-semibold')}>{n.title}</span></span>} subtitle={`${n.body} · ${ago(n.at)}`}
          onClick={() => { markRead(n.id); if (n.route) go(n.route) }} chevron={!!n.route} />
      ))}</List>
    </Section>
  )
  return (
    <Screen title="Notificações" back layout="narrow" actions={all.some((n) => !n.readAt) ? <Button variant="ghost" size="sm" icon={<CheckCheck size={16} />} onClick={markAll}>Marcar todas</Button> : undefined}>
      <Chips value={kind} onChange={setKind} options={[{ value: 'todas', label: 'Todas', count: all.filter((n) => !n.readAt).length || undefined }, ...kinds.map((k) => ({ value: k, label: label[k] }))]} />
      {group('Hoje', today)}
      {group('Anteriores', older)}
      {!list.length && <Empty icon={<BellOff />} title="Nenhuma notificação" text="Novas demandas, respostas, vencimentos, treinos e cursos aparecem aqui." />}
      <p className="text-[12.5px] text-muted">No telefone, o aviso abre o item certo depois que você entra. Conteúdo restrito nunca aparece na tela bloqueada.</p>
    </Screen>
  )
}
