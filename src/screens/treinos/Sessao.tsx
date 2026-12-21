import { useState } from 'react'
import { ChevronDown, Dumbbell, History, Pencil, Send, Video, RotateCw, WifiOff, CheckCircle2, Info, Plus } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { canViewTraining, isCoachOf, isCommissionFor } from '../../data/permissions'
import { Banner, Button, Card, ConfirmSheet, Empty, Field, FilePick, Input, List, Pill, Progress, Row, Screen, Section, Segmented, Sheet, Textarea } from '../../ui'
import { PersonAvatar, usePerson } from '../../ui/domain'
import { ago, cx, date, dateShort, dateTime, firstName, uid, weekday } from '../../data/util'
import type { ItemResult, PlanItem, VideoUpload } from '../../data/types'
import { Denied, ExecPill, ItemsEditor, PSE_LABEL, RESULT_LABEL, Stepper, VideoPlaceholder, exName, execOf, itemLine, today } from './shared'

// ---------------- Sessão ----------------

export function SessaoView({ id }: { id: string }) {
  const c = useCtx()
  const go = useGo()
  const db = c.db
  const s = db.sessions.find((x) => x.id === id)
  const plan = db.plans.find((p) => p.id === s?.planId)
  const coach = usePerson(plan?.coachId)
  const updateSession = useApp((st) => st.updateSession)
  const toast = useApp((st) => st.toast)
  const [open, setOpen] = useState<string | null>(null)
  const [history, setHistory] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<PlanItem[]>([])
  const [guidance, setGuidance] = useState('')
  const [summary, setSummary] = useState('')
  if (!s || !plan) return <Denied text="Sessão não encontrada." />
  const isPlanCoach = plan.coachId === c.userId
  if (!isPlanCoach && !plan.athleteIds.some((a) => canViewTraining(c, a))) return <Denied />
  const amAthlete = plan.athleteIds.includes(c.userId)
  const myExec = amAthlete ? execOf(db, s.id, c.userId) : undefined
  const published = plan.status === 'publicado'
  const lastV = s.versions[s.versions.length - 1]

  const startEdit = () => { setDraft(s.items.map((i) => ({ ...i }))); setGuidance(s.guidance ?? ''); setSummary(''); setEditing(true) }
  const save = () => {
    updateSession(s.id, draft, guidance.trim() || undefined, summary.trim() || 'Ajustes na sessão')
    toast(published ? `Nova versão v${s.version + 1} publicada. Registros anteriores preservados.` : 'Sessão atualizada')
    setEditing(false)
  }

  if (editing) {
    return (
      <Screen title="Editar sessão" back layout="narrow" subtitle={`${s.title} · ${weekday(s.date)}`}
        footer={<div className="flex gap-2"><Button variant="secondary" full onClick={() => setEditing(false)}>Cancelar</Button><Button full disabled={!draft.length || (published && summary.trim().length < 3)} onClick={save}>{published ? 'Publicar nova versão' : 'Salvar'}</Button></div>}>
        {published && <Banner tone="info" title={`Será criada a versão v${s.version + 1}`}>A versão atual e os resultados já registrados pelos praticantes não são substituídos.</Banner>}
        <Field label="Orientações da sessão" htmlFor="ed-guid" optional><Textarea id="ed-guid" value={guidance} onChange={(e) => setGuidance(e.target.value)} /></Field>
        <Section title="Exercícios"><ItemsEditor db={db} items={draft} onChange={setDraft} idPrefix="ed" /></Section>
        {published && <Field label="O que mudou?" htmlFor="ed-sum" hint="Aparece no histórico de versões e na notificação aos praticantes."><Input id="ed-sum" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Ex.: arranco de 80% para 82%" /></Field>}
      </Screen>
    )
  }

  return (
    <Screen title={s.title} back eyebrow={`${weekday(s.date)} · ${plan.title}`}
      subtitle={<span className="flex flex-wrap items-center gap-2">
        {coach && <span>Prescrito por {coach.name}</span>}
        {s.version > 1 && <button onClick={() => setHistory(true)}><Pill tone="info"><History size={12} />v{s.version} · alterada em {dateShort(lastV?.at)}</Pill></button>}
        {s.version === 1 && s.versions.length > 0 && <button onClick={() => setHistory(true)}><Pill>v1</Pill></button>}
      </span>}
      actions={isPlanCoach ? <Button size="sm" variant="ghost" icon={<Pencil size={15} />} onClick={startEdit}>Editar</Button> : undefined}
      footer={amAthlete ? (myExec ? (
        <Button full variant="secondary" icon={<CheckCircle2 size={18} />} onClick={() => go({ name: 'execucao', id: myExec.id })}>Ver meu registro</Button>
      ) : (
        <Button full size="lg" icon={<Dumbbell size={18} />} onClick={() => go({ name: 'registrar-execucao', sessionId: s.id })}>{s.date > today() ? 'Registrar antecipadamente' : 'Registrar treino'}</Button>
      )) : undefined}>
      {s.guidance && <Banner tone="info" title="Orientação do treinador">{s.guidance}</Banner>}
      {myExec && (
        <Card onClick={() => go({ name: 'execucao', id: myExec.id })}>
          <div className="flex items-center gap-2"><ExecPill s={myExec.status} />{myExec.rpe && <Pill>PSE {myExec.rpe}</Pill>}{myExec.pendingSync && <Pill tone="warn"><WifiOff size={12} />Aguardando envio</Pill>}</div>
          <p className="mt-2 text-[13.5px] text-muted">Registrado {ago(myExec.at)}{myExec.feedback.length ? ` · ${myExec.feedback.length} devolutiva(s)` : ''}</p>
        </Card>
      )}
      <Section title="Exercícios" hint={`${s.items.length} itens · toque para ver a técnica`}>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line">
          {s.items.map((it, idx) => {
            const ex = db.exercises.find((e) => e.id === it.exerciseId)
            const isOpen = open === it.id
            return (
              <div key={it.id}>
                <button onClick={() => setOpen(isOpen ? null : it.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft font-display text-[15px] font-semibold text-primary tnum">{idx + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-snug">{ex?.name}</span>
                    <span className="mt-0.5 block font-display text-[16px] font-semibold tnum">{itemLine(it)}</span>
                    <span className="block text-[12.5px] text-muted">{it.rest && it.rest !== '—' ? `Descanso ${it.rest}` : 'Sem descanso definido'}{it.notes ? ` · ${it.notes}` : ''}</span>
                  </span>
                  <ChevronDown size={18} className={cx('shrink-0 text-muted transition', isOpen && 'rotate-180')} />
                </button>
                {isOpen && ex && (
                  <div className="flex flex-col gap-3 px-4 pb-4">
                    <VideoPlaceholder title={ex.name} minutes={ex.videoMinutes} />
                    <ul className="flex flex-col gap-1.5">{ex.cues.map((cue) => <li key={cue} className="flex gap-2 text-[14px]"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-gold" />{cue}</li>)}</ul>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Section>
      {isPlanCoach && (
        <Section title="Execução dos praticantes" hint={plan.athleteIds.length > 1 ? 'Plano em grupo: cada praticante registra a própria execução.' : undefined}>
          <List>
            {plan.athleteIds.map((a) => {
              const ex = execOf(db, s.id, a)
              const p = db.people.find((x) => x.id === a)
              return <Row key={a} leading={<PersonAvatar id={a} size={34} />} title={p?.name}
                meta={ex ? <><ExecPill s={ex.status} />{ex.rpe && <Pill>PSE {ex.rpe}</Pill>}{!ex.feedback.length && <Pill tone="warn">Sem devolutiva</Pill>}</> : <Pill>{s.date < today() ? 'Sem registro' : 'Aguardando'}</Pill>}
                onClick={ex ? () => go({ name: 'execucao', id: ex.id }) : undefined} />
            })}
          </List>
        </Section>
      )}
      <Sheet open={history} onClose={() => setHistory(false)} title="Histórico de versões" description="Alterações em sessões publicadas guardam versão e autoria. Resultados já registrados continuam ligados à versão executada.">
        <ol className="flex flex-col gap-3">
          {[...s.versions].reverse().map((v) => (
            <li key={v.v} className="flex gap-3 rounded-xl border border-line p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 font-display font-semibold tnum">v{v.v}</span>
              <span className="min-w-0"><span className="block text-[14.5px] font-medium">{v.summary}</span><span className="block text-[12.5px] text-muted">{db.people.find((p) => p.id === v.by)?.name} · {dateTime(v.at)}</span></span>
            </li>
          ))}
        </ol>
      </Sheet>
    </Screen>
  )
}

// ---------------- Registrar execução ----------------

type Draft = Record<string, { done: ItemResult['done']; setsDone: number; loadUsed: string; note: string }>

export function RegistrarExecucao({ sessionId }: { sessionId: string }) {
  const c = useCtx()
  const db = c.db
  const replace = useNav((st) => st.replace)
  const register = useApp((st) => st.registerExecution)
  const toast = useApp((st) => st.toast)
  const online = useApp((st) => st.online)
  const s = db.sessions.find((x) => x.id === sessionId)
  const plan = db.plans.find((p) => p.id === s?.planId)
  const [d, setD] = useState<Draft>(() => Object.fromEntries((s?.items ?? []).map((i) => [i.id, { done: 'sim' as const, setsDone: i.sets, loadUsed: i.load, note: '' }])))
  const [rpe, setRpe] = useState<number | undefined>()
  const [notes, setNotes] = useState('')
  const [videos, setVideos] = useState<VideoUpload[]>([])
  const [pickKey, setPickKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [clientId] = useState(() => uid('c'))
  if (!s || !plan || !plan.athleteIds.includes(c.userId)) return <Denied text="Esta sessão não está no seu plano de treino." />
  const existing = execOf(db, s.id, c.userId)
  if (existing) {
    return (
      <Screen title="Treino já registrado" back layout="narrow">
        <Banner tone="ok" title="Você já registrou esta sessão">Para manter o histórico sem duplicidade, cada sessão tem um registro por praticante.</Banner>
        <Button full onClick={() => replace({ name: 'execucao', id: existing.id })}>Ver meu registro</Button>
      </Screen>
    )
  }
  const vals = Object.values(d)
  const status = vals.every((v) => v.done === 'sim') ? 'realizado' : vals.every((v) => v.done === 'nao') ? 'nao_realizado' : 'parcial'
  const set = (id: string, patch: Partial<Draft[string]>) => setD((x) => ({ ...x, [id]: { ...x[id], ...patch } }))
  const addVideo = (name: string, size: number) => {
    const sizeMb = size < 2_000_000 ? 34 : size / 1048576
    if (sizeMb > 100) { toast('Vídeo acima de 100 MB. Grave um trecho menor.', 'danger'); return }
    setVideos((v) => [...v, { id: uid('vd'), fileName: name, sizeMb: Math.round(sizeMb), durationSec: 18 + Math.round(Math.random() * 30), status: 'enviando', progress: 0 }])
    setPickKey((k) => k + 1)
  }
  const submit = () => {
    if (busy) return
    setBusy(true)
    const id = register({
      sessionId: s.id, athleteId: c.userId, sessionVersion: s.version, status, rpe, notes: notes.trim() || undefined, clientId, videos,
      results: s.items.map((i) => ({ itemId: i.id, done: d[i.id].done, setsDone: d[i.id].done === 'nao' ? 0 : d[i.id].setsDone, loadUsed: d[i.id].loadUsed || '—', note: d[i.id].note.trim() || undefined })),
    })
    toast(online ? 'Treino registrado e enviado ao treinador' : 'Salvo no aparelho. Será enviado ao reconectar.', online ? 'ok' : 'info')
    replace({ name: 'execucao', id })
  }
  return (
    <Screen title="Registrar treino" back layout="narrow" eyebrow={weekday(s.date)} subtitle={s.title}
      footer={<Button full size="lg" disabled={busy} onClick={() => setConfirm(true)} icon={online ? <Send size={18} /> : <WifiOff size={18} />}>{online ? 'Enviar registro' : 'Salvar no aparelho'}</Button>}>
      {!online && <Banner tone="warn" title="Sem conexão">Você pode registrar normalmente. O registro fica salvo no aparelho e é enviado uma vez quando a conexão voltar.</Banner>}
      {s.items.map((it, idx) => {
        const r = d[it.id]
        return (
          <Card key={it.id}>
            <div className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft font-display text-[15px] font-semibold text-primary tnum">{idx + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold leading-snug">{exName(db, it.exerciseId)}</div>
                <div className="text-[13px] text-muted">Planejado: <span className="font-display text-[14.5px] font-semibold text-ink tnum">{itemLine(it)}</span></div>
              </div>
            </div>
            <div className="mt-3">
              <Segmented size="sm" value={r.done} onChange={(v) => set(it.id, { done: v, setsDone: v === 'sim' ? it.sets : v === 'nao' ? 0 : Math.max(1, Math.min(r.setsDone, it.sets - 1)) })}
                options={(['sim', 'parcial', 'nao'] as const).map((k) => ({ value: k, label: RESULT_LABEL[k].label }))} />
            </div>
            {r.done !== 'nao' && (
              <div className="mt-3 flex items-end gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] font-semibold text-muted">Séries feitas</span>
                  <Stepper label="séries" value={r.setsDone} max={it.sets + 3} onChange={(v) => set(it.id, { setsDone: v })} />
                </div>
                <label className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-[12px] font-semibold text-muted">Carga usada</span>
                  <input id={`load-${it.id}`} value={r.loadUsed} onChange={(e) => set(it.id, { loadUsed: e.target.value })} placeholder="ex.: 64 kg"
                    className="h-9 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-[15px] tnum focus:border-primary focus:outline-none" />
                </label>
              </div>
            )}
            <input id={`note-${it.id}`} value={r.note} onChange={(e) => set(it.id, { note: e.target.value })} placeholder="Observação (opcional)"
              className="mt-2.5 h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-[14px] focus:border-primary focus:outline-none" />
          </Card>
        )
      })}

      <Section title="Percepção de esforço (PSE)" hint="Quão difícil foi a sessão inteira?">
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} onClick={() => setRpe(n)} aria-pressed={rpe === n}
              className={cx('h-12 rounded-xl border font-display text-[20px] font-semibold tnum transition', rpe === n ? 'border-primary bg-primary text-primary-ink' : 'border-line bg-surface')}
              style={rpe !== n ? { boxShadow: `inset 0 -3px 0 hsl(${130 - n * 13} 60% 50% / .55)` } : undefined}>{n}</button>
          ))}
        </div>
        <p className="text-[13.5px] font-medium">{rpe ? `${rpe} · ${PSE_LABEL[rpe]}` : 'Toque em um número de 1 (muito leve) a 10 (máximo).'}</p>
      </Section>

      <Field label="Como foi o treino?" htmlFor="ex-notes" optional><Textarea id="ex-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sensações, dores, dificuldades técnicas…" /></Field>

      <Section title="Vídeos" hint="Até 60 s e 100 MB por vídeo. Ficam disponíveis por 180 dias, visíveis ao treinador e à comissão autorizada.">
        {videos.map((v) => (
          <div key={v.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
            <span className="grid size-10 place-items-center rounded-lg bg-brand text-gold"><Video size={18} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{v.fileName}</span><span className="block text-[12.5px] text-muted">{v.sizeMb} MB · {v.durationSec} s · {online ? 'envio após salvar' : 'aguardará conexão'}</span></span>
            <button className="text-[13px] font-semibold text-danger" onClick={() => setVideos((x) => x.filter((y) => y.id !== v.id))}>Remover</button>
          </div>
        ))}
        <FilePick key={pickKey} id={`video-${pickKey}`} accept="video/*" label="Escolher vídeo" sample="arranco-82kg.mp4" onFile={(f) => addVideo(f.name, f.size)} />
        <button className="self-start text-[13px] font-semibold text-primary" onClick={() => addVideo('arremesso-falha.mp4', 1_000_000)}>Usar exemplo com queda de rede (demonstra a retomada)</button>
      </Section>

      <ConfirmSheet open={confirm} onClose={() => setConfirm(false)} title={online ? 'Enviar registro?' : 'Salvar no aparelho?'}
        description={`Situação: ${status === 'realizado' ? 'realizado' : status === 'parcial' ? 'parcial' : 'não realizado'}${rpe ? ` · PSE ${rpe}` : ''}${videos.length ? ` · ${videos.length} vídeo(s)` : ''}. ${online ? 'Seu treinador será avisado.' : 'O envio acontece ao reconectar, sem duplicar o registro.'}`}
        confirmLabel={online ? 'Enviar' : 'Salvar'} onConfirm={submit} />
    </Screen>
  )
}

// ---------------- Execução registrada ----------------

const VIDEO_STATUS: Record<VideoUpload['status'], { label: string; tone: 'ok' | 'warn' | 'danger' | 'info' }> = {
  enviando: { label: 'Enviando', tone: 'info' },
  enviado: { label: 'Enviado', tone: 'ok' },
  falhou: { label: 'Envio interrompido', tone: 'danger' },
  aguardando_conexao: { label: 'Aguardando conexão', tone: 'warn' },
}

export function ExecucaoView({ id }: { id: string }) {
  const c = useCtx()
  const db = c.db
  const ex = db.executions.find((x) => x.id === id)
  const s = db.sessions.find((x) => x.id === ex?.sessionId)
  const plan = db.plans.find((p) => p.id === s?.planId)
  const athlete = usePerson(ex?.athleteId)
  const retry = useApp((st) => st.retryVideo)
  const addFeedback = useApp((st) => st.addFeedback)
  const addVideo = useApp((st) => st.addVideo)
  const toast = useApp((st) => st.toast)
  const online = useApp((st) => st.online)
  const [text, setText] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  if (!ex || !s || !athlete) return <Denied text="Registro não encontrado." />
  if (!canViewTraining(c, ex.athleteId)) return <Denied />
  const mine = ex.athleteId === c.userId
  const coach = isCoachOf(c, ex.athleteId)
  const commission = !coach && !mine && isCommissionFor(c, ex.athleteId)
  const send = () => { if (text.trim().length < 2) return; addFeedback(ex.id, text.trim()); setText(''); toast('Devolutiva enviada ao praticante') }

  return (
    <Screen title={s.title} back eyebrow={mine ? 'Meu registro' : `Registro de ${firstName(athlete.name)}`}
      subtitle={`${weekday(s.date)} · registrado em ${dateTime(ex.at)}`}
      footerAt="bottom" footer={coach ? (
        <div className="pc-wide flex items-end gap-2">
          <Textarea id="fb-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva a devolutiva e os ajustes…" className="!min-h-12 flex-1" rows={1} />
          <Button aria-label="Enviar devolutiva" onClick={send} disabled={text.trim().length < 2} icon={<Send size={18} />}>Enviar</Button>
        </div>
      ) : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <ExecPill s={ex.status} />
        {ex.rpe && <Pill tone="gold">PSE {ex.rpe} · {PSE_LABEL[ex.rpe]}</Pill>}
        {ex.pendingSync && <Pill tone="warn"><WifiOff size={12} />Salvo no aparelho · aguardando sincronização</Pill>}
        <Pill>Sessão v{ex.sessionVersion}</Pill>
      </div>
      {ex.sessionVersion !== s.version && <Banner tone="info" icon={<Info size={19} />}>Registrado sobre a versão v{ex.sessionVersion}. A sessão hoje está na v{s.version}; este resultado continua ligado à versão executada.</Banner>}
      {ex.notes && <Card><div className="mb-1 text-[13px] font-semibold text-muted">Observação do praticante</div><p className="text-[14.5px]">{ex.notes}</p></Card>}

      <Section title="Planejado x executado">
        <div className="overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line">
          {s.items.map((it) => {
            const r = ex.results.find((x) => x.itemId === it.id)
            return (
              <div key={it.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[14.5px] font-medium">{exName(db, it.exerciseId)}</span>
                  {r ? <Pill tone={RESULT_LABEL[r.done].tone}>{RESULT_LABEL[r.done].label}</Pill> : <Pill>Item novo</Pill>}
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2 text-[13px]">
                  <div className="rounded-lg bg-surface-2 px-2.5 py-1.5"><div className="text-[12px] font-semibold text-muted">Planejado</div><div className="font-display text-[15px] font-semibold tnum">{itemLine(it)}</div></div>
                  <div className="rounded-lg bg-primary-soft px-2.5 py-1.5"><div className="text-[12px] font-semibold text-muted">Executado</div><div className="font-display text-[15px] font-semibold tnum">{r ? `${r.setsDone} ${r.setsDone === 1 ? 'série' : 'séries'}${r.loadUsed && r.loadUsed !== '—' ? ` · ${r.loadUsed}` : ''}` : '—'}</div></div>
                </div>
                {r?.note && <p className="mt-1.5 text-[13px] text-muted">“{r.note}”</p>}
              </div>
            )
          })}
        </div>
      </Section>

      <Section title="Vídeos" action={mine ? <Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => setAddOpen(true)}>Adicionar</Button> : undefined}>
        {ex.videos.length ? ex.videos.map((v) => (
          <div key={v.id} className="rounded-xl border border-line bg-surface p-3">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand text-gold"><Video size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{v.fileName}</span>
                <span className="block text-[12.5px] text-muted">{v.sizeMb} MB · {v.durationSec} s{v.itemId ? ` · ${exName(db, s.items.find((i) => i.id === v.itemId)?.exerciseId ?? '')}` : ''}</span>
              </span>
              <Pill tone={VIDEO_STATUS[v.status].tone}>{VIDEO_STATUS[v.status].label}</Pill>
            </div>
            {v.status !== 'enviado' && <Progress className="mt-2.5" value={v.progress} tone={v.status === 'falhou' ? 'warn' : 'primary'} />}
            {v.status === 'falhou' && mine && (
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[12.5px] text-muted">Parou em {v.progress}%. A retomada continua de onde parou.</span>
                <Button size="sm" variant="soft" icon={<RotateCw size={14} />} onClick={() => retry(ex.id, v.id)}>Retomar envio</Button>
              </div>
            )}
            {v.status === 'aguardando_conexao' && <p className="mt-2 text-[12.5px] text-muted">{online ? 'Preparando envio…' : 'Será enviado quando houver conexão adequada.'}</p>}
          </div>
        )) : <p className="text-[13.5px] text-muted">Nenhum vídeo enviado neste registro.</p>}
      </Section>

      <Section title="Devolutiva do treinador">
        {ex.feedback.length ? (
          <div className="flex flex-col gap-3">
            {ex.feedback.map((f) => (
              <div key={f.id} className="flex gap-2.5">
                <PersonAvatar id={f.by} size={34} />
                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5">
                  <div className="text-[12.5px] font-semibold">{db.people.find((p) => p.id === f.by)?.name} <span className="font-normal text-muted">· {ago(f.at)}</span></div>
                  <p className="mt-0.5 text-[14.5px]">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon={<Send size={20} />} title={coach ? 'Envie sua devolutiva' : 'Aguardando devolutiva'} text={coach ? 'Analise o registro e oriente os ajustes no campo abaixo.' : 'Você será avisado quando o treinador comentar.'} />
        )}
        {commission && <Banner tone="info">Você acompanha como comissão técnica: pode visualizar o registro, mas a devolutiva cabe ao treinador vinculado.</Banner>}
        {!coach && !mine && !commission && plan && <p className="text-[12.5px] text-muted">Visualização autorizada como responsável. Prescrição e devolutiva cabem ao treinador vinculado.</p>}
      </Section>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Adicionar vídeo" description="Até 60 s e 100 MB. Visível ao treinador e à comissão autorizada por 180 dias.">
        <FilePick id="add-video" accept="video/*" label="Escolher vídeo" sample="agachamento-frontal.mp4" onFile={(f) => {
          addVideo(ex.id, { fileName: f.name, sizeMb: f.size < 2_000_000 ? 30 : Math.round(f.size / 1048576), durationSec: 25 })
          setAddOpen(false)
          toast(online ? 'Envio iniciado' : 'Vídeo aguardará conexão', online ? 'ok' : 'info')
        }} />
      </Sheet>
    </Screen>
  )
}

