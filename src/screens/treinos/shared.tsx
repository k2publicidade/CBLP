import { useMemo, useState } from 'react'
import { Play, ArrowUp, ArrowDown, Trash2, Plus, Lock } from 'lucide-react'
import type { Db } from '../../data/store'
import type { Execution, Exercise, PlanItem, Session } from '../../data/types'
import { Button, Chips, Empty, Field, Input, Pill, Screen, Search, Sheet } from '../../ui'
import { cx, normalize, relDate, uid } from '../../data/util'
import type { Tone } from '../../data/labels'

export const today = () => relDate(0)

export const EXEC_STATUS: Record<Execution['status'], { label: string; tone: Tone }> = {
  realizado: { label: 'Realizado', tone: 'ok' },
  parcial: { label: 'Parcial', tone: 'warn' },
  nao_realizado: { label: 'Não realizado', tone: 'danger' },
}

export const RESULT_LABEL: Record<'sim' | 'parcial' | 'nao', { label: string; tone: Tone }> = {
  sim: { label: 'Feito', tone: 'ok' },
  parcial: { label: 'Parcial', tone: 'warn' },
  nao: { label: 'Não feito', tone: 'danger' },
}

export const PSE_LABEL: Record<number, string> = {
  1: 'Muito leve', 2: 'Leve', 3: 'Leve', 4: 'Moderado', 5: 'Moderado', 6: 'Um pouco difícil', 7: 'Difícil', 8: 'Muito difícil', 9: 'Quase máximo', 10: 'Máximo',
}

export const ExecPill = ({ s }: { s: Execution['status'] }) => <Pill tone={EXEC_STATUS[s].tone} dot>{EXEC_STATUS[s].label}</Pill>

export const itemLine = (i: PlanItem) => `${i.sets} × ${i.reps}${i.load && i.load !== '—' ? ` @ ${i.load}` : ''}`

export const exName = (db: Db, id: string) => db.exercises.find((e) => e.id === id)?.name ?? 'Exercício'

/** Sessões de planos publicados em que o praticante está incluído. */
export function sessionsOf(db: Db, athleteId: string): Session[] {
  const plans = db.plans.filter((p) => p.status === 'publicado' && p.athleteIds.includes(athleteId)).map((p) => p.id)
  return db.sessions.filter((s) => plans.includes(s.planId)).sort((a, b) => a.date.localeCompare(b.date))
}

export const execOf = (db: Db, sessionId: string, athleteId: string) => db.executions.find((e) => e.sessionId === sessionId && e.athleteId === athleteId)

export type DayState = 'feito' | 'parcial' | 'perdido' | 'previsto' | 'hoje'
export function sessionState(db: Db, s: Session, athleteId: string): DayState {
  const ex = execOf(db, s.id, athleteId)
  if (ex) return ex.status === 'realizado' ? 'feito' : ex.status === 'parcial' ? 'parcial' : 'perdido'
  const t = today()
  if (s.date < t) return 'perdido'
  return s.date === t ? 'hoje' : 'previsto'
}
export const STATE_DOT: Record<DayState, string> = { feito: 'bg-ok', parcial: 'bg-warn', perdido: 'bg-danger', previsto: 'bg-line', hoje: 'bg-primary' }

/** Frequência e PSE nos últimos N dias. */
export function adherence(db: Db, athleteId: string, days = 14) {
  const t = today()
  const from = relDate(-(days - 1))
  const ss = sessionsOf(db, athleteId).filter((s) => s.date >= from && s.date <= t)
  const execs = ss.map((s) => execOf(db, s.id, athleteId)).filter(Boolean) as Execution[]
  const done = execs.filter((e) => e.status !== 'nao_realizado').length
  const pses = execs.map((e) => e.rpe).filter((x): x is number => !!x)
  return {
    total: ss.length,
    done,
    pct: ss.length ? Math.round((done / ss.length) * 100) : 0,
    pse: pses.length ? (pses.reduce((a, b) => a + b, 0) / pses.length).toFixed(1).replace('.', ',') : '—',
  }
}

export function VideoPlaceholder({ title, minutes }: { title: string; minutes: number }) {
  return (
    <div className="relative grid aspect-video w-full max-w-full place-items-center overflow-hidden rounded-xl bg-brand text-brand-ink">
      <div className="absolute inset-0 opacity-25" style={{ background: 'repeating-linear-gradient(90deg, transparent 0 22px, rgb(255 255 255 / .08) 22px 24px)' }} />
      <div className="absolute inset-x-6 bottom-[34%] h-1.5 rounded-full bg-gold/80" aria-hidden />
      <span className="relative grid size-12 place-items-center rounded-full bg-white/15 backdrop-blur"><Play size={22} fill="currentColor" /></span>
      <span className="absolute bottom-2 left-3 text-[12px] font-medium opacity-90">Vídeo demonstrativo · {title}</span>
      <span className="absolute bottom-2 right-3 rounded bg-black/40 px-1.5 text-[11.5px] tnum">{minutes}:00</span>
    </div>
  )
}

export function Denied({ text }: { text?: string }) {
  return (
    <Screen title="Treinos" back>
      <Empty icon={<Lock size={22} />} title="Sem acesso a estes treinos" text={text ?? 'Sem vínculo ativo com este praticante. Treinos ficam visíveis apenas ao praticante, ao treinador vinculado, à comissão técnica autorizada e ao responsável.'} />
    </Screen>
  )
}

/** Biblioteca de exercícios em folha de seleção. */
export function ExercisePicker({ open, onClose, exercises, onPick }: { open: boolean; onClose: () => void; exercises: Exercise[]; onPick: (e: Exercise) => void }) {
  const [q, setQ] = useState('')
  const [g, setG] = useState<string>('todos')
  const groups = useMemo(() => [...new Set(exercises.map((e) => e.group))], [exercises])
  const list = exercises.filter((e) => (g === 'todos' || e.group === g) && normalize(e.name).includes(normalize(q)))
  return (
    <Sheet open={open} onClose={onClose} title="Adicionar exercício" description="Biblioteca técnica da CBLP">
      <Search value={q} onChange={setQ} placeholder="Buscar exercício" />
      <Chips value={g} onChange={setG} options={[{ value: 'todos', label: 'Todos' }, ...groups.map((x) => ({ value: x, label: x }))]} />
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {list.map((e) => (
          <button key={e.id} onClick={() => { onPick(e); onClose() }} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{e.name}</span>
              <span className="block text-[12.5px] text-muted">{e.group} · vídeo {e.videoMinutes} min</span>
            </span>
            <Plus size={18} className="text-primary" />
          </button>
        ))}
        {!list.length && <p className="p-4 text-[13.5px] text-muted">Nenhum exercício encontrado.</p>}
      </div>
    </Sheet>
  )
}

/** Editor de itens de uma sessão (séries, repetições, carga, descanso). */
export function ItemsEditor({ db, items, onChange, idPrefix }: { db: Db; items: PlanItem[]; onChange: (i: PlanItem[]) => void; idPrefix: string }) {
  const [picker, setPicker] = useState(false)
  const upd = (id: string, patch: Partial<PlanItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const move = (idx: number, dir: -1 | 1) => {
    const n = [...items]
    const j = idx + dir
    if (j < 0 || j >= n.length) return
    ;[n[idx], n[j]] = [n[j], n[idx]]
    onChange(n)
  }
  return (
    <div className="flex flex-col gap-2.5">
      {items.map((it, idx) => (
        <div key={it.id} className="rounded-xl border border-line bg-bg p-3">
          <div className="flex items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary-soft font-display text-[13px] font-semibold text-primary tnum">{idx + 1}</span>
            <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">{exName(db, it.exerciseId)}</span>
            <button aria-label="Mover para cima" disabled={idx === 0} onClick={() => move(idx, -1)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30"><ArrowUp size={16} /></button>
            <button aria-label="Mover para baixo" disabled={idx === items.length - 1} onClick={() => move(idx, 1)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30"><ArrowDown size={16} /></button>
            <button aria-label="Remover exercício" onClick={() => onChange(items.filter((x) => x.id !== it.id))} className="grid size-8 place-items-center rounded-lg text-danger hover:bg-danger-soft"><Trash2 size={16} /></button>
          </div>
          <div className="mt-2.5 grid grid-cols-4 gap-2">
            {([['sets', 'Séries'], ['reps', 'Reps'], ['load', 'Carga'], ['rest', 'Descanso']] as const).map(([k, l]) => (
              <label key={k} className="flex min-w-0 flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{l}</span>
                <input id={`${idPrefix}-${it.id}-${k}`} inputMode={k === 'sets' ? 'numeric' : 'text'} value={String(it[k])}
                  onChange={(e) => upd(it.id, { [k]: k === 'sets' ? Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) : e.target.value } as Partial<PlanItem>)}
                  className="h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2 text-[14px] tnum focus:border-primary focus:outline-none" />
              </label>
            ))}
          </div>
          <input id={`${idPrefix}-${it.id}-notes`} value={it.notes ?? ''} onChange={(e) => upd(it.id, { notes: e.target.value || undefined })} placeholder="Observação (opcional)"
            className="mt-2 h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-[14px] focus:border-primary focus:outline-none" />
        </div>
      ))}
      <Button variant="soft" size="sm" icon={<Plus size={16} />} onClick={() => setPicker(true)}>Adicionar exercício</Button>
      <ExercisePicker open={picker} onClose={() => setPicker(false)} exercises={db.exercises}
        onPick={(e) => onChange([...items, { id: uid('i'), exerciseId: e.id, sets: 3, reps: '3', load: e.group === 'Mobilidade' ? '—' : '70%', rest: e.group === 'Mobilidade' ? '—' : '2 min' }])} />
    </div>
  )
}

export function Stepper({ value, onChange, min = 0, max = 20, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <button aria-label={`Diminuir ${label}`} onClick={() => onChange(Math.max(min, value - 1))} className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-[18px] font-semibold">−</button>
      <span className="w-8 text-center font-display text-[18px] font-semibold tnum">{value}</span>
      <button aria-label={`Aumentar ${label}`} onClick={() => onChange(Math.min(max, value + 1))} className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-[18px] font-semibold">+</button>
    </div>
  )
}

/** Planejado x executado (barras) e PSE (linha), últimas sessões. */
export function AdherenceChart({ data }: { data: { label: string; planned: number; done: number; pse?: number }[] }) {
  if (!data.length) return <p className="text-[13.5px] text-muted">Ainda não há sessões passadas para comparar.</p>
  const W = 340, H = 190, L = 26, R = 28, T = 12, B = 28
  const iw = W - L - R, ih = H - T - B
  const max = Math.max(1, ...data.map((d) => d.planned))
  const bw = iw / data.length
  const y = (v: number) => T + ih - (v / max) * ih
  const yp = (v: number) => T + ih - (v / 10) * ih
  const ticks = [...new Set([0, Math.round(max / 2), max])]
  const pts = data.map((d, i) => (d.pse ? [L + bw * i + bw / 2, yp(d.pse)] : null)).filter(Boolean) as number[][]
  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-full" role="img" aria-label="Exercícios planejados e concluídos por sessão, com percepção de esforço">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t ? '3 3' : undefined} />
            <text x={L - 6} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">{t}</text>
          </g>
        ))}
        {[0, 5, 10].map((t) => <text key={t} x={W - R + 6} y={yp(t) + 3.5} fontSize="10" fill="var(--gold)">{t}</text>)}
        <text x={W - 2} y={T - 2} textAnchor="end" fontSize="9.5" fill="var(--muted)">PSE</text>
        {data.map((d, i) => {
          const x = L + bw * i
          const w = Math.min(26, bw * 0.62)
          const cxm = x + bw / 2
          return (
            <g key={i}>
              <rect x={cxm - w / 2} y={y(d.planned)} width={w} height={T + ih - y(d.planned)} rx="4" fill="var(--surface-2)" stroke="var(--line)" />
              {d.done > 0 && <rect x={cxm - w / 2 + 3} y={y(d.done)} width={w - 6} height={T + ih - y(d.done)} rx="3" fill="var(--primary)" />}
              <text x={cxm} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--muted)">{d.label}</text>
            </g>
          )
        })}
        {pts.length > 1 && <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--gold)" strokeWidth="2" strokeLinejoin="round" />}
        {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 4 : 3} fill="var(--gold)" stroke="var(--surface)" strokeWidth="1.5" />)}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-line bg-surface-2" />Exercícios planejados</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" />Concluídos</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded bg-gold" />PSE (0–10)</span>
      </div>
    </div>
  )
}

export function chartData(db: Db, athleteId: string) {
  const t = today()
  return sessionsOf(db, athleteId).filter((s) => s.date <= t).slice(-8).map((s) => {
    const ex = execOf(db, s.id, athleteId)
    const done = ex ? ex.results.reduce((a, r) => a + (r.done === 'sim' ? 1 : r.done === 'parcial' ? 0.5 : 0), 0) : 0
    return { label: s.date.slice(8, 10) + '/' + s.date.slice(5, 7), planned: s.items.length, done, pse: ex?.rpe }
  })
}

export function TextField({ id, label, value, onChange, placeholder, type = 'text', hint }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; hint?: string }) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </Field>
  )
}

export { cx }
