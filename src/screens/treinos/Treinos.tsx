import { Textura } from '../auth/Layout'
import { useState } from 'react'
import { Dumbbell, Plus, BookOpen, MessageSquare, Scale, WifiOff, CloudUpload, Smartphone, ShieldCheck, ChevronRight, Moon } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { athletesOfCoach, canViewTraining, has, isCoachOf } from '../../data/permissions'
import { Banner, Button, Card, Chips, Empty, Field, Grid, Input, List, Pill, Row, Screen, Search, Section, Sheet, Stat, Toggle } from '../../ui'
import { PersonAvatar, usePerson } from '../../ui/domain'
import { ago, cx, date, dateShort, firstName, normalize, relDate, weekday } from '../../data/util'
import { PROFILES } from '../../data/labels'
import { sportCategory } from '../../data/categorias'
import type { Exercise } from '../../data/types'
import { AdherenceChart, Denied, ExecPill, STATE_DOT, VideoPlaceholder, adherence, chartData, execOf, sessionState, sessionsOf, today } from './shared'

export function Treinos() {
  const c = useCtx()
  const go = useGo()
  const isAthlete = has(c, 3, 4)
  const isCoach = has(c, 5)
  const viewables = c.db.guardianships.filter((g) => g.holderId === c.userId && g.status === 'ativo' && g.powers.includes('ver_treinos') && canViewTraining(c, g.subjectId))
  return (
    <Screen title="Treinos" eyebrow={isCoach && !isAthlete ? 'Prescrição e acompanhamento' : undefined}
      actions={isCoach ? <Button size="sm" variant="ghost" icon={<BookOpen size={16} />} onClick={() => go({ name: 'exercicios' })}>Exercícios</Button> : undefined}>
      {isAthlete && <AthleteSection />}
      {isCoach && <CoachSection />}
      {viewables.length > 0 && (
        <Section title={isCoach || isAthlete ? 'Acompanhamento autorizado' : 'Praticantes que você acompanha'} hint="Somente leitura, conforme a autorização registrada.">
          <List>
            {viewables.map((g) => <ViewableRow key={g.id} subjectId={g.subjectId} relation={g.kind === 'responsavel' ? `Responsável · ${g.relation}` : `${g.relation}${g.end ? ' · até ' + date(g.end) : ''}`} />)}
          </List>
        </Section>
      )}
      {!isAthlete && !isCoach && !viewables.length && (
        <Empty icon={<Dumbbell size={22} />} title="Nenhum treino para você" text="Treinos aparecem para iniciantes, atletas, treinadores e acompanhantes autorizados." />
      )}
      <OfflineCard />
    </Screen>
  )
}

function ViewableRow({ subjectId, relation }: { subjectId: string; relation: string }) {
  const go = useGo()
  const p = usePerson(subjectId)
  const db = useApp((s) => s.db)
  const a = adherence(db, subjectId)
  return (
    <Row leading={<PersonAvatar id={subjectId} />} title={p?.name} subtitle={relation}
      meta={<><Pill tone="primary">Frequência {a.pct}%</Pill><Pill>PSE média {a.pse}</Pill></>}
      onClick={() => go({ name: 'atleta-treino', personId: subjectId })} />
  )
}

function AthleteSection() {
  const c = useCtx()
  const go = useGo()
  const db = c.db
  const me = c.userId
  const t = today()
  const sessions = sessionsOf(db, me)
  const todays = sessions.find((s) => s.date === t)
  const next = sessions.find((s) => s.date > t)
  const upcoming = sessions.filter((s) => s.date > t).slice(0, 4)
  const execs = db.executions.filter((e) => e.athleteId === me).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4)
  const a = adherence(db, me)
  const days = Array.from({ length: 7 }, (_, i) => relDate(i - 3))
  const hero = todays ?? next
  const heroPlan = db.plans.find((p) => p.id === hero?.planId)
  const coach = usePerson(heroPlan?.coachId)
  const heroExec = hero ? execOf(db, hero.id, me) : undefined

  // Computador: o dia e os números à esquerda, sessões e registros à direita.
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
    <div className="flex flex-col gap-5 lg:gap-6">
      {hero ? (
        <div className="relative overflow-hidden rounded-[22px] bg-brand p-5 text-brand-ink">
          <Textura className="pointer-events-none absolute -right-16 -top-16 w-[280px] opacity-[.08]" />
          <div className="relative">
            <div className="text-[13px] font-semibold text-gold">{todays ? `Hoje · ${weekday(hero.date)}` : `Hoje é dia de descanso · próximo ${weekday(hero.date)}`}</div>
            <div className="mt-1.5 font-display text-[26px] font-bold leading-[1.05]">{hero.title}</div>
            <div className="mt-1.5 text-[13.5px] opacity-80">{hero.items.length} exercícios · {heroPlan?.title}{coach ? ` · ${firstName(coach.name)}` : ''}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              {heroExec ? (
                <Button variant="gold" onClick={() => go({ name: 'execucao', id: heroExec.id })}>Ver meu registro</Button>
              ) : todays ? (
                <Button variant="gold" icon={<Dumbbell size={18} />} onClick={() => go({ name: 'registrar-execucao', sessionId: hero.id })}>Registrar treino</Button>
              ) : null}
              <Button variant="secondary" className="!border-white/20 !bg-white/10 !text-brand-ink" onClick={() => go({ name: 'sessao', id: hero.id })}>Ver sessão</Button>
            </div>
          </div>
        </div>
      ) : (
        <Empty icon={<Moon size={22} />} title="Nenhuma sessão programada" text="Quando seu treinador publicar um plano, as sessões aparecem aqui." />
      )}

      <div className="grid grid-cols-7 gap-1 rounded-2xl border border-line bg-surface p-2" aria-label="Semana de treinos">
        {days.map((d) => {
          const s = sessions.find((x) => x.date === d)
          const st = s ? sessionState(db, s, me) : null
          const isToday = d === t
          return (
            <button key={d} disabled={!s} onClick={() => s && go({ name: 'sessao', id: s.id })}
              className={cx('flex flex-col items-center gap-1 rounded-xl py-2 text-center', isToday && 'bg-primary-soft', s && 'hover:bg-surface-2')}>
              <span className={cx('text-[12px] font-semibold', isToday ? 'text-primary' : 'text-muted')}>{weekday(d).slice(0, 3)}</span>
              <span className={cx('font-display text-[18px] font-semibold tnum', isToday && 'text-primary')}>{d.slice(8, 10)}</span>
              <span className={cx('size-1.5 rounded-full', st ? STATE_DOT[st] : 'bg-transparent')} />
            </button>
          )
        })}
      </div>
      <div className="-mt-3 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11.5px] text-muted">
        <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-ok" />feito</span>
        <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-warn" />parcial</span>
        <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-danger" />não feito</span>
        <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-line" />previsto</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Frequência · 14 dias" value={`${a.pct}%`} sub={`${a.done} de ${a.total} sessões`} tone={a.pct >= 80 ? 'ok' : a.pct < 50 && a.total ? 'warn' : undefined} />
        <Stat label="PSE média · 14 dias" value={a.pse} sub="escala de 1 a 10" />
      </div>
    </div>
    <div className="flex flex-col gap-5 empty:hidden lg:gap-6">

      {upcoming.length > 0 && (
        <Section title="Próximas sessões">
          <List>
            {upcoming.map((s) => <Row key={s.id} title={s.title} subtitle={`${weekday(s.date)} · ${s.items.length} exercícios`} onClick={() => go({ name: 'sessao', id: s.id })} />)}
          </List>
        </Section>
      )}

      {execs.length > 0 && (
        <Section title="Meus registros">
          <List>
            {execs.map((e) => {
              const s = db.sessions.find((x) => x.id === e.sessionId)
              return (
                <Row key={e.id} title={s?.title} subtitle={`${dateShort(e.at)}${e.rpe ? ` · PSE ${e.rpe}` : ''}`}
                  meta={<><ExecPill s={e.status} />{e.feedback.length > 0 && <Pill tone="primary"><MessageSquare size={12} />Devolutiva</Pill>}{e.pendingSync && <Pill tone="warn">Aguardando envio</Pill>}</>}
                  onClick={() => go({ name: 'execucao', id: e.id })} />
              )
            })}
          </List>
        </Section>
      )}
    </div>
    </div>
  )
}

function CoachSection() {
  const c = useCtx()
  const go = useGo()
  const db = c.db
  const athletes = athletesOfCoach(c)
  const myPlans = db.plans.filter((p) => p.coachId === c.userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const planSessions = db.sessions.filter((s) => myPlans.some((p) => p.id === s.planId)).map((s) => s.id)
  const pendingFb = db.executions.filter((e) => planSessions.includes(e.sessionId) && e.feedback.length === 0 && athletes.includes(e.athleteId))
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Praticantes vinculados" value={athletes.length} />
        <Stat label="Aguardando devolutiva" value={pendingFb.length} tone={pendingFb.length ? 'warn' : 'ok'} onClick={pendingFb[0] ? () => go({ name: 'execucao', id: pendingFb[0].id }) : undefined} />
      </div>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
      <Section title="Meus praticantes" action={<Button size="sm" icon={<Plus size={16} />} onClick={() => go({ name: 'novo-plano' })}>Novo plano</Button>}>
        {athletes.length ? (
          <List>
            {athletes.map((id) => <AthleteRow key={id} id={id} pending={pendingFb.filter((e) => e.athleteId === id).length} />)}
          </List>
        ) : <Empty icon={<Dumbbell size={22} />} title="Nenhum praticante vinculado" text="Quando um vínculo indicar você como treinador e for aprovado, o praticante aparece aqui." />}
        <p className="flex items-start gap-2 px-1 text-[12.5px] text-muted"><ShieldCheck size={15} className="mt-px shrink-0" />Aparecem apenas iniciantes e atletas com vínculo ativo indicando você como treinador. Ao encerrar o vínculo, o acesso é revogado.</p>
      </Section>
      <Section title="Planos de treino">
        <List>
          {myPlans.map((p) => (
            <Row key={p.id} title={p.title} subtitle={`${p.athleteIds.length > 1 ? `Grupo · ${p.athleteIds.length} praticantes` : db.people.find((x) => x.id === p.athleteIds[0])?.name} · ${dateShort(p.start)}–${dateShort(p.end)}`}
              meta={<Pill tone={p.status === 'publicado' ? 'ok' : p.status === 'rascunho' ? 'neutral' : 'info'} dot>{p.status === 'publicado' ? 'Publicado' : p.status === 'rascunho' ? 'Rascunho' : 'Encerrado'}</Pill>}
              onClick={() => go({ name: 'plano', id: p.id })} />
          ))}
          {!myPlans.length && <Row title="Nenhum plano criado" subtitle="Use “Novo plano” para começar." />}
        </List>
      </Section>
      </div>
    </>
  )
}

function AthleteRow({ id, pending }: { id: string; pending: number }) {
  const go = useGo()
  const db = useApp((s) => s.db)
  const p = usePerson(id)
  const last = db.executions.filter((e) => e.athleteId === id).sort((a, b) => b.at.localeCompare(a.at))[0]
  const v = db.vinculos.find((x) => x.personId === id && x.status === 'ativo' && (x.kind === 'atleta' || x.kind === 'iniciante'))
  return (
    <Row leading={<PersonAvatar id={id} />} title={p?.name} subtitle={[v?.kind === 'iniciante' ? 'Iniciante' : 'Atleta', v?.category].filter(Boolean).join(' · ')}
      meta={<>{last ? <><ExecPill s={last.status} /><span className="text-[12px] text-muted">{ago(last.at)}</span></> : <Pill>Sem registros</Pill>}{pending > 0 && <Pill tone="warn"><MessageSquare size={12} />{pending} sem devolutiva</Pill>}</>}
      onClick={() => go({ name: 'atleta-treino', personId: id })} />
  )
}

function OfflineCard() {
  const c = useCtx()
  const online = useApp((s) => s.online)
  const setOnline = useApp((s) => s.setOnline)
  const lastSyncAt = useApp((s) => s.lastSyncAt)
  const pending = c.db.executions.filter((e) => e.athleteId === c.userId && (e.pendingSync || e.videos.some((v) => v.status === 'aguardando_conexao')))
  const saved = sessionsOf(c.db, c.userId).filter((s) => s.date >= today()).length
  if (!has(c, 3, 4, 5)) return null
  return (
    <Section title="Uso sem conexão">
      <Card>
        <Toggle id="modo-offline" checked={!online} onChange={(v) => setOnline(!v)} label="Modo sem conexão" description="Simula a perda de sinal: consulte sessões e registre treinos; o envio acontece ao reconectar." />
      </Card>
      <List>
        <Row icon={<Smartphone size={18} />} title="Salvo no aparelho" subtitle={`${saved} ${saved === 1 ? 'sessão sincronizada' : 'sessões sincronizadas'} · atualizado ${ago(lastSyncAt)}`} />
        <Row icon={online ? <CloudUpload size={18} /> : <WifiOff size={18} />} title="Aguardando sincronização"
          subtitle={pending.length ? pending.map((e) => `${c.db.sessions.find((s) => s.id === e.sessionId)?.title}${e.pendingSync ? '' : ' (vídeo)'}`).join(' · ') : 'Nada pendente. Tudo foi enviado.'}
          trailing={pending.length ? <Pill tone="warn">{pending.length}</Pill> : <Pill tone="ok">Em dia</Pill>} />
      </List>
      {!online && <Banner tone="warn" title="Você está sem conexão">Registros feitos agora ficam salvos no aparelho e são enviados uma única vez ao reconectar, sem duplicidade. Vídeos esperam uma conexão adequada.</Banner>}
    </Section>
  )
}

// ---------------- Ficha de treino do praticante ----------------

export function AtletaTreino({ personId }: { personId: string }) {
  const c = useCtx()
  const go = useGo()
  const p = usePerson(personId)
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [kg, setKg] = useState<string | null>(null)
  if (!p || !canViewTraining(c, personId)) return <Denied />
  const db = c.db
  const v = db.vinculos.find((x) => x.personId === personId && x.status === 'ativo' && (x.kind === 'atleta' || x.kind === 'iniciante'))
  const inst = db.institutions.find((i) => i.id === v?.institutionId)
  const coach = isCoachOf(c, personId)
  const g = db.guardianships.find((x) => x.holderId === c.userId && x.subjectId === personId && x.status === 'ativo')
  const relation = personId === c.userId ? 'Seus treinos' : coach ? 'Você é o treinador vinculado' : g?.kind === 'responsavel' ? `Você é responsável (${g.relation})` : g ? `${g.relation}${g.end ? ' · autorização até ' + date(g.end) : ''}` : ''
  const a = adherence(db, personId)
  const a30 = adherence(db, personId, 30)
  const execs = db.executions.filter((e) => e.athleteId === personId).sort((x, y) => y.at.localeCompare(x.at))
  const plans = db.plans.filter((pl) => pl.athleteIds.includes(personId) && (pl.status !== 'rascunho' || pl.coachId === c.userId))
  return (
    <Screen title={p.name} back
      footer={coach ? <Button full icon={<Plus size={18} />} onClick={() => go({ name: 'novo-plano', athleteId: personId })}>Novo plano para {firstName(p.name)}</Button> : undefined}>
      <div className="-mt-2 flex items-center gap-3">
        <PersonAvatar id={personId} size={56} />
        <div className="min-w-0">
          <div className="text-[14px] font-medium">{v?.kind === 'iniciante' ? PROFILES[3].name : PROFILES[4].name} · {sportCategory(p)}</div>
          <div className="text-[13px] text-muted">{inst?.shortName} · {relation}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat label="Freq. 14 dias" value={`${a.pct}%`} />
        <Stat label="Freq. 30 dias" value={`${a30.pct}%`} />
        <Stat label="PSE média" value={a.pse} />
      </div>
      <List><Row icon={<Scale size={18} />} title={p.weight ? `${String(p.weight.kg).replace('.', ',')} kg` : 'Peso ainda não informado'} subtitle={p.weight ? `${p.weight.source === 'treinador' ? 'Informado pelo treinador' : 'Pesagem oficial'} em ${date(p.weight.at)}` : v?.kind === 'iniciante' ? 'O treinador informa o peso do iniciante' : 'Vem da pesagem oficial da competição'} trailing={coach && v?.kind === 'iniciante' ? <button className="text-[13px] font-semibold text-primary" onClick={() => setKg(p.weight ? String(p.weight.kg).replace('.', ',') : '')}>Atualizar</button> : undefined} /></List>
      <Sheet open={kg != null} onClose={() => setKg(null)} title="Peso do iniciante" description={p.name} footer={<Button full disabled={!Number(kg?.replace(',', '.'))} onClick={() => { if (act('reportWeight', { personId, kg: Number(kg!.replace(',', '.')) }) !== false) { toast('Peso atualizado'); setKg(null) } }}>Salvar</Button>}>
        <Field label="Peso (kg)" htmlFor="tr-kg" hint="Define a categoria de peso."><Input id="tr-kg" inputMode="decimal" value={kg ?? ''} onChange={(e) => setKg(e.target.value)} /></Field>
      </Sheet>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <Section title="Planejado x executado" hint="Últimas sessões até hoje">
        <Card><AdherenceChart data={chartData(db, personId)} /></Card>
      </Section>
      <Section title="Registros de treino">
        {execs.length ? (
          <List>
            {execs.map((e) => {
              const s = db.sessions.find((x) => x.id === e.sessionId)
              return <Row key={e.id} title={s?.title} subtitle={`${dateShort(e.at)}${e.rpe ? ` · PSE ${e.rpe}` : ''}${e.videos.length ? ` · ${e.videos.length} vídeo` : ''}`}
                meta={<><ExecPill s={e.status} />{e.feedback.length ? <Pill tone="primary">Com devolutiva</Pill> : <Pill>Sem devolutiva</Pill>}</>}
                onClick={() => go({ name: 'execucao', id: e.id })} />
            })}
          </List>
        ) : <Empty icon={<Dumbbell size={22} />} title="Nenhum registro ainda" />}
      </Section>
      </div>
      {plans.length > 0 && (
        <Section title="Planos">
          <List>
            {plans.map((pl) => <Row key={pl.id} title={pl.title} subtitle={`${dateShort(pl.start)}–${dateShort(pl.end)}${pl.athleteIds.length > 1 ? ' · em grupo' : ''}`} meta={<Pill tone={pl.status === 'publicado' ? 'ok' : 'neutral'} dot>{pl.status === 'publicado' ? 'Publicado' : 'Rascunho'}</Pill>} onClick={() => go({ name: 'plano', id: pl.id })} />)}
          </List>
        </Section>
      )}
    </Screen>
  )
}

// ---------------- Biblioteca de exercícios ----------------

export function Exercicios() {
  const db = useApp((s) => s.db)
  const [q, setQ] = useState('')
  const [g, setG] = useState('todos')
  const [open, setOpen] = useState<Exercise | null>(null)
  const groups = [...new Set(db.exercises.map((e) => e.group))]
  const list = db.exercises.filter((e) => (g === 'todos' || e.group === g) && normalize(e.name).includes(normalize(q)))
  const shown = groups.filter((gr) => list.some((e) => e.group === gr))
  return (
    <Screen title="Exercícios" back subtitle="Biblioteca técnica com orientações e vídeos demonstrativos do levantamento de pesos.">
      <Search value={q} onChange={setQ} placeholder="Buscar exercício" />
      <Chips value={g} onChange={setG} options={[{ value: 'todos', label: 'Todos', count: db.exercises.length }, ...groups.map((x) => ({ value: x, label: x, count: db.exercises.filter((e) => e.group === x).length }))]} />
      {shown.map((gr) => (
        <Section key={gr} title={gr}>
          <Grid>
            {list.filter((e) => e.group === gr).map((e) => (
              <List key={e.id}><Row icon={<Dumbbell size={18} />} title={e.name} subtitle={`${e.cues.length} orientações · vídeo ${e.videoMinutes} min`} onClick={() => setOpen(e)} /></List>
            ))}
          </Grid>
        </Section>
      ))}
      {!shown.length && <Empty icon={<BookOpen size={22} />} title="Nenhum exercício encontrado" text="Tente outro termo de busca." />}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} description={open?.group}>
        {open && (
          <>
            <VideoPlaceholder title={open.name} minutes={open.videoMinutes} />
            <div>
              <div className="mb-2 text-[13px] font-semibold text-muted">Pontos técnicos</div>
              <ul className="flex flex-col gap-2">
                {open.cues.map((cue) => <li key={cue} className="flex gap-2 text-[14.5px]"><ChevronRight size={16} className="mt-0.5 shrink-0 text-gold" />{cue}</li>)}
              </ul>
            </div>
          </>
        )}
      </Sheet>
    </Screen>
  )
}
