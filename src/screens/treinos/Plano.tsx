import { useDesktop } from '../../ui/useDesktop'
import { useState } from 'react'
import { Plus, Trash2, Users, CalendarRange, Target, Send, Pencil } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { athletesOfCoach, canViewTraining, has } from '../../data/permissions'
import { Banner, Button, Card, Checkbox, ConfirmSheet, Empty, Field, Input, KV, List, Pill, Row, Screen, Section, Textarea } from '../../ui'
import { PersonAvatar } from '../../ui/domain'
import { cx, date, dateShort, relDate, uid, weekday } from '../../data/util'
import type { Plan, PlanItem, Session } from '../../data/types'
import { Denied, ItemsEditor, STATE_DOT, execOf, sessionState } from './shared'

export function PlanoView({ id }: { id: string }) {
  const c = useCtx()
  const pc = useDesktop()
  const go = useGo()
  const db = c.db
  const plan = db.plans.find((p) => p.id === id)
  const publish = useApp((s) => s.publishPlan)
  const toast = useApp((s) => s.toast)
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  if (!plan) return <Denied text="Plano não encontrado." />
  const isCoach = plan.coachId === c.userId && has(c, 5)
  if (!isCoach && (plan.status === 'rascunho' || !plan.athleteIds.some((a) => canViewTraining(c, a)))) return <Denied />
  const sessions = db.sessions.filter((s) => s.planId === plan.id).sort((a, b) => a.date.localeCompare(b.date))
  const visibleAthletes = isCoach ? plan.athleteIds : plan.athleteIds.filter((a) => canViewTraining(c, a))

  if (editing) return <PlanEditor initial={{ plan, sessions }} onDone={() => setEditing(false)} />

  const info = (<>
      <KV items={[
        ['Objetivo', plan.goal],
        ['Período', `${date(plan.start)} a ${date(plan.end)}`],
        ['Treinador', db.people.find((p) => p.id === plan.coachId)?.name ?? '—'],
        ['Sessões', String(sessions.length)],
      ]} />
      {isCoach && plan.status === 'publicado' && <p className="px-1 text-[12.5px] text-muted">Para alterar uma sessão publicada, abra a sessão e use “Editar”: uma nova versão é criada e os resultados anteriores ficam preservados.</p>}
  </>)
  return (
    <Screen title={plan.title} back aside={pc ? info : undefined} eyebrow={plan.athleteIds.length > 1 ? 'Plano em grupo' : 'Plano individual'}
      subtitle={<Pill tone={plan.status === 'publicado' ? 'ok' : 'neutral'} dot>{plan.status === 'publicado' ? `Publicado em ${date(plan.publishedAt)}` : 'Rascunho · visível só para você'}</Pill>}
      footer={isCoach && plan.status === 'rascunho' ? (
        <div className="flex gap-2">
          <Button variant="secondary" full icon={<Pencil size={16} />} onClick={() => setEditing(true)}>Editar</Button>
          <Button full icon={<Send size={16} />} disabled={!sessions.length} onClick={() => setConfirm(true)}>Publicar</Button>
        </div>
      ) : undefined}>
      {!pc && info}
      <Section title="Praticantes" hint={plan.athleteIds.length > 1 ? 'Cada praticante registra a própria execução; alterações e resultados são individuais.' : undefined}>
        <List>
          {visibleAthletes.map((a) => {
            const done = sessions.filter((s) => { const e = execOf(db, s.id, a); return e && e.status !== 'nao_realizado' }).length
            const past = sessions.filter((s) => s.date <= relDate(0)).length
            return <Row key={a} leading={<PersonAvatar id={a} size={36} />} title={db.people.find((p) => p.id === a)?.name} subtitle={`${done} de ${past} sessões até hoje`} onClick={() => go({ name: 'atleta-treino', personId: a })} />
          })}
        </List>
      </Section>

      <Section title="Sessões">
        {sessions.length ? (
          <List>
            {sessions.map((s) => (
              <Row key={s.id} title={s.title} subtitle={`${weekday(s.date)} · ${s.items.length} exercícios${s.version > 1 ? ` · v${s.version}` : ''}`}
                meta={plan.status === 'publicado' ? <span className="flex items-center gap-1.5">{visibleAthletes.map((a) => <span key={a} title={db.people.find((p) => p.id === a)?.name} className={cx('size-2 rounded-full', STATE_DOT[sessionState(db, s, a)])} />)}</span> : undefined}
                onClick={() => go({ name: 'sessao', id: s.id })} />
            ))}
          </List>
        ) : <Empty icon={<CalendarRange size={22} />} title="Nenhuma sessão" text="Edite o plano para adicionar sessões." />}
      </Section>

      <ConfirmSheet open={confirm} onClose={() => setConfirm(false)} title="Publicar plano?" description={`${plan.athleteIds.length} praticante(s) serão avisados e poderão consultar e registrar as ${sessions.length} sessões.`}
        confirmLabel="Publicar" onConfirm={() => { publish(plan.id); toast('Plano publicado e praticantes avisados') }} />
    </Screen>
  )
}

export function NovoPlano({ athleteId }: { athleteId?: string }) {
  const c = useCtx()
  if (!has(c, 5)) return <Denied text="Somente treinadores podem criar planos de treino." />
  if (athleteId && !athletesOfCoach(c).includes(athleteId)) return <Denied />
  return <PlanEditor presetAthleteId={athleteId} />
}

type SessionDraft = { id: string; date: string; title: string; guidance: string; items: PlanItem[] }

function PlanEditor({ initial, presetAthleteId, onDone }: { initial?: { plan: Plan; sessions: Session[] }; presetAthleteId?: string; onDone?: () => void }) {
  const c = useCtx()
  const db = c.db
  const replace = useNav((s) => s.replace)
  const savePlan = useApp((s) => s.savePlan)
  const publishPlan = useApp((s) => s.publishPlan)
  const toast = useApp((s) => s.toast)
  const athletes = athletesOfCoach(c)
  const [title, setTitle] = useState(initial?.plan.title ?? '')
  const [goal, setGoal] = useState(initial?.plan.goal ?? '')
  const [start, setStart] = useState(initial?.plan.start ?? relDate(1))
  const [end, setEnd] = useState(initial?.plan.end ?? relDate(28))
  const [ids, setIds] = useState<string[]>(initial?.plan.athleteIds ?? (presetAthleteId ? [presetAthleteId] : []))
  const [sessions, setSessions] = useState<SessionDraft[]>(initial ? initial.sessions.map((s) => ({ id: s.id, date: s.date, title: s.title, guidance: s.guidance ?? '', items: s.items })) : [{ id: uid('ss'), date: relDate(1), title: 'Sessão 1', guidance: '', items: [] }])
  const [confirm, setConfirm] = useState(false)
  const [tried, setTried] = useState(false)

  const errors = {
    title: !title.trim() ? 'Dê um nome ao plano.' : undefined,
    athletes: !ids.length ? 'Escolha ao menos um praticante.' : undefined,
    period: end < start ? 'O fim deve ser depois do início.' : undefined,
    sessions: !sessions.length || sessions.some((s) => !s.items.length || !s.title.trim()) ? 'Cada sessão precisa de título e ao menos um exercício.' : undefined,
  }
  const valid = !Object.values(errors).some(Boolean)
  const upd = (id: string, patch: Partial<SessionDraft>) => setSessions((x) => x.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const addSession = () => {
    const last = sessions[sessions.length - 1]
    const d = last ? new Date(last.date + 'T12:00:00') : new Date(start + 'T12:00:00')
    if (last) d.setDate(d.getDate() + 2)
    setSessions((x) => [...x, { id: uid('ss'), date: d.toISOString().slice(0, 10), title: `Sessão ${x.length + 1}`, guidance: '', items: [] }])
  }

  const save = (publish: boolean) => {
    setTried(true)
    if (!valid) { toast('Revise os campos destacados', 'danger'); return }
    const planId = initial?.plan.id ?? uid('pl')
    const plan: Plan = { id: planId, coachId: c.userId, athleteIds: ids, title: title.trim(), goal: goal.trim(), start, end, status: initial?.plan.status ?? 'rascunho', createdAt: initial?.plan.createdAt ?? new Date().toISOString(), publishedAt: initial?.plan.publishedAt }
    const prev = new Map(initial?.sessions.map((s) => [s.id, s]) ?? [])
    savePlan(plan, sessions.map((s) => ({ id: s.id, planId, date: s.date, title: s.title.trim(), guidance: s.guidance.trim() || undefined, items: s.items, version: prev.get(s.id)?.version ?? 1, versions: prev.get(s.id)?.versions ?? [] })))
    if (publish) publishPlan(planId)
    toast(publish ? 'Plano publicado e praticantes avisados' : 'Rascunho salvo')
    if (onDone) onDone()
    else replace({ name: 'plano', id: planId })
  }

  return (
    <Screen title={initial ? 'Editar plano' : 'Novo plano'} back={!onDone} layout="narrow"
      actions={onDone ? <Button size="sm" variant="ghost" onClick={onDone}>Cancelar</Button> : undefined}
      footer={<div className="flex gap-2"><Button variant="secondary" full onClick={() => save(false)}>Salvar rascunho</Button><Button full icon={<Send size={16} />} onClick={() => { setTried(true); valid ? setConfirm(true) : toast('Revise os campos destacados', 'danger') }}>Publicar</Button></div>}>
      <Field label="Nome do plano" htmlFor="pl-title" error={tried ? errors.title : undefined}><Input id="pl-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Ciclo de força — dezembro" /></Field>
      <Field label="Objetivo" htmlFor="pl-goal" optional><Textarea id="pl-goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex.: elevar o total em 5 kg mantendo a técnica do arranco" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Início" htmlFor="pl-start" error={tried ? errors.period : undefined}><Input id="pl-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Fim" htmlFor="pl-end"><Input id="pl-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
      </div>

      <Section title="Praticantes" hint="Com dois ou mais, vira plano em grupo; cada um registra a própria execução.">
        {athletes.length ? (
          <Card className="flex flex-col gap-3.5">
            {athletes.map((a) => {
              const p = db.people.find((x) => x.id === a)
              const v = db.vinculos.find((x) => x.personId === a && x.status === 'ativo' && x.coachId === c.userId)
              return <Checkbox key={a} id={`ath-${a}`} checked={ids.includes(a)} onChange={(on) => setIds((x) => (on ? [...x, a] : x.filter((y) => y !== a)))}
                label={<span className="flex items-center gap-2"><PersonAvatar id={a} size={28} /><span>{p?.name}</span></span>} description={v?.category} />
            })}
          </Card>
        ) : <Banner tone="warn">Você não tem praticantes com vínculo ativo.</Banner>}
        {tried && errors.athletes && <p className="text-[12.5px] text-danger">{errors.athletes}</p>}
        {ids.length > 1 && <Pill tone="info" className="self-start"><Users size={12} />Plano em grupo · {ids.length} praticantes</Pill>}
      </Section>

      <Section title="Sessões" hint={tried && errors.sessions ? undefined : 'Monte cada sessão com exercícios da biblioteca.'}>
        {tried && errors.sessions && <p className="text-[12.5px] text-danger">{errors.sessions}</p>}
        {sessions.map((s, idx) => (
          <Card key={s.id} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-[17px] font-semibold">Sessão {idx + 1}</span>
              <span className="text-[12.5px] text-muted">{s.date ? weekday(s.date) : ''}</span>
              <span className="flex-1" />
              {sessions.length > 1 && <button aria-label="Remover sessão" onClick={() => setSessions((x) => x.filter((y) => y.id !== s.id))} className="grid size-8 place-items-center rounded-lg text-danger hover:bg-danger-soft"><Trash2 size={16} /></button>}
            </div>
            <div className="grid grid-cols-[1fr_1.3fr] gap-2">
              <Input id={`s-date-${s.id}`} aria-label="Data" type="date" value={s.date} onChange={(e) => upd(s.id, { date: e.target.value })} />
              <Input id={`s-title-${s.id}`} aria-label="Título" value={s.title} onChange={(e) => upd(s.id, { title: e.target.value })} placeholder="Título" />
            </div>
            <Textarea id={`s-guid-${s.id}`} aria-label="Orientações" value={s.guidance} onChange={(e) => upd(s.id, { guidance: e.target.value })} placeholder="Orientações (opcional)" className="!min-h-16" />
            <ItemsEditor db={db} items={s.items} onChange={(items) => upd(s.id, { items })} idPrefix={s.id} />
          </Card>
        ))}
        <Button variant="secondary" icon={<Plus size={16} />} onClick={addSession}>Adicionar sessão</Button>
      </Section>

      <div className="flex items-start gap-2 px-1 text-[12.5px] text-muted"><Target size={15} className="mt-px shrink-0" />Período {dateShort(start)}–{dateShort(end)} · {sessions.length} sessões · {sessions.reduce((a, s) => a + s.items.length, 0)} exercícios</div>

      <ConfirmSheet open={confirm} onClose={() => setConfirm(false)} title="Publicar plano?" description={`${ids.length} praticante(s) serão avisados e poderão registrar as ${sessions.length} sessões. Depois de publicado, alterações em sessões geram nova versão.`}
        confirmLabel="Publicar" onConfirm={() => save(true)} />
    </Screen>
  )
}
