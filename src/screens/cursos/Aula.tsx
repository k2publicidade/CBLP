import { cx } from '../../data/util'
import { useDesktop } from '../../ui/useDesktop'
import { useEffect, useRef, useState } from 'react'
import { Play, Pause, FileText, Download, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Lock, ClipboardCheck } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useNav } from '../../nav'
import { Screen, Section, List, Row, Card, Button, Empty, Progress, Pill } from '../../ui'
import { KIND, allLessons, courseProgress, myEnrollment } from './shared'
import { weekday, relDate } from '../../data/util'

export function Aula({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  return <AulaInner key={lessonId} courseId={courseId} lessonId={lessonId} />
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function AulaInner({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const c = useCtx()
  const pc = useDesktop()
  const replace = useNav((s) => s.replace)
  const openLesson = useApp((s) => s.openLesson)
  const completeLesson = useApp((s) => s.completeLesson)
  const toast = useApp((s) => s.toast)
  const co = c.db.courses.find((x) => x.id === courseId)
  const en = co ? myEnrollment(c.db, co.id, c.userId) : undefined
  const ls = co ? allLessons(co) : []
  const idx = ls.findIndex((l) => l.id === lessonId)
  const lesson = ls[idx]
  const mod = co?.modules.find((m) => m.lessons.some((l) => l.id === lessonId))
  const active = !!en && (en.status === 'ativa' || en.status === 'concluida')

  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const timer = useRef<number>()
  const total = (lesson?.minutes ?? 1) * 60

  useEffect(() => { if (en && active) openLesson(en.id, lessonId) }, [lessonId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return
    // Reprodução simulada: percorre a duração em ~8 s.
    timer.current = window.setInterval(() => setPos((p) => Math.min(total, p + total / 40)), 200)
    return () => window.clearInterval(timer.current)
  }, [playing, total])

  const isDone = !!en?.completedLessonIds.includes(lessonId)
  useEffect(() => {
    if (pos >= total && playing) {
      setPlaying(false)
      if (en && !isDone) { completeLesson(en.id, lessonId); toast('Aula concluída') }
    }
  }, [pos]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!co || !lesson || !mod) return <Screen title="Aula" back><Empty icon={<FileText />} title="Aula não encontrada" /></Screen>
  if (!active) return <Screen title={lesson.title} back><Empty icon={<Lock />} title="Matrícula necessária" text="Matricule-se no curso (ou aguarde a liberação) para acessar as aulas." /></Screen>

  const prev = ls[idx - 1]
  const next = ls[idx + 1]
  const K = KIND[lesson.kind]
  const pr = courseProgress(co, en)
  const allDone = ls.every((l) => l.id === lessonId ? true : en!.completedLessonIds.includes(l.id))
  const mIdx = co.modules.indexOf(mod)

  const markDone = () => { completeLesson(en!.id, lessonId); toast('Aula concluída') }

  // No computador, a lista de aulas acompanha o vídeo na coluna da direita.
  const aulas = co.modules.map((m, i) => (
    <Section key={m.id} title={`Módulo ${i + 1} · ${m.title}`}>
      <List>{m.lessons.map((l) => {
        const feita = en!.completedLessonIds.includes(l.id)
        return <Row key={l.id} title={<span className={cx(l.id === lessonId && 'font-semibold text-primary')}>{l.title}</span>} subtitle={`${KIND[l.kind].label} · ${l.minutes} min`} chevron={false}
          onClick={l.id === lessonId ? undefined : () => replace({ name: 'aula', courseId, lessonId: l.id })}
          trailing={feita ? <CheckCircle2 size={18} className="shrink-0 text-ok" aria-label="Concluída" /> : undefined} />
      })}</List>
    </Section>
  ))

  return (
    <Screen title={lesson.title} back aside={pc ? aulas : undefined} eyebrow={`Módulo ${mIdx + 1} · ${mod.title}`}
      subtitle={<span className="flex items-center gap-2"><K.Icon size={15} />{K.label} · {lesson.minutes} min · aula {idx + 1} de {ls.length}</span>}
      footer={
        <div className="flex items-center gap-2">
          <Button variant="secondary" aria-label="Aula anterior" disabled={!prev} onClick={() => prev && replace({ name: 'aula', courseId, lessonId: prev.id })}><ChevronLeft size={20} /></Button>
          {!isDone ? (
            <Button full icon={<CheckCircle2 size={18} />} onClick={markDone}>Marcar como concluída</Button>
          ) : next ? (
            <Button full onClick={() => replace({ name: 'aula', courseId, lessonId: next.id })}>Próxima aula <ChevronRight size={18} /></Button>
          ) : co.quiz.questions.length && allDone ? (
            <Button full icon={<ClipboardCheck size={18} />} onClick={() => replace({ name: 'avaliacao', courseId })}>Ir para a avaliação</Button>
          ) : (
            <Button full variant="secondary" onClick={() => replace({ name: 'curso', id: courseId })}>Voltar ao curso</Button>
          )}
          <Button variant="secondary" aria-label="Próxima aula" disabled={!next} onClick={() => next && replace({ name: 'aula', courseId, lessonId: next.id })}><ChevronRight size={20} /></Button>
        </div>
      }>
      <div className="flex items-center gap-3">
        <Progress value={pr} className="flex-1" />
        <span className="text-[12.5px] font-semibold text-muted tnum">{pr}% do curso</span>
        {isDone && <Pill tone="ok" dot>Concluída</Pill>}
      </div>

      {lesson.kind === 'video' && (
        <div className="overflow-hidden rounded-2xl bg-[#0B1E3A] text-white">
          <button onClick={() => { if (pos >= total) setPos(0); setPlaying((p) => !p) }} className="relative grid aspect-video w-full max-w-full place-items-center" aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}>
            <svg className="absolute inset-0 h-full w-full opacity-30" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <rect width="160" height="90" fill="#0B1E3A" />
              <rect x="20" y="52" width="120" height="3" fill="#F4F6FA" />
              <rect x="34" y="40" width="8" height="28" rx="2" fill="#E8B23A" /><rect x="118" y="40" width="8" height="28" rx="2" fill="#E8B23A" />
              <rect x="26" y="44" width="6" height="20" rx="2" fill="#F4F6FA" /><rect x="128" y="44" width="6" height="20" rx="2" fill="#F4F6FA" />
            </svg>
            <span className="relative grid size-16 place-items-center rounded-full bg-white/95 text-[#0B1E3A] shadow-xl">{playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}</span>
            {!playing && pos === 0 && <span className="absolute bottom-3 left-3 rounded-md bg-black/50 px-2 py-0.5 text-[12px] font-semibold">{mmss(total)}</span>}
          </button>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="text-[12px] tnum opacity-80">{mmss(pos)}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#E8B23A] transition-[width]" style={{ width: `${(pos / total) * 100}%` }} /></div>
            <span className="text-[12px] tnum opacity-80">{mmss(total)}</span>
          </div>
        </div>
      )}

      {lesson.kind === 'material' && (
        <Card>
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><FileText size={22} /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{lesson.title}.pdf</div>
              <div className="text-[13px] text-muted">Material de apoio · leitura de {lesson.minutes} min</div>
            </div>
            <Button size="sm" variant="soft" icon={<Download size={16} />} onClick={() => toast('Material disponível offline neste aparelho', 'info')}>Salvar</Button>
          </div>
        </Card>
      )}

      {lesson.kind === 'ao_vivo' && (
        <Card>
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gold-soft text-warn"><CalendarClock size={22} /></span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-muted">Próximo encontro</div>
              <div className="mt-0.5 font-display text-[20px] font-semibold capitalize">{weekday(relDate(7))} · 19h</div>
              <div className="text-[13px] text-muted">{lesson.minutes} min · o link de acesso aparece aqui 15 minutos antes.</div>
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => toast('Lembrete criado: avisaremos 1 hora antes')}>Lembrar-me</Button>
            </div>
          </div>
        </Card>
      )}

      <article className="max-w-[65ch] text-[15.5px] leading-relaxed">
        {lesson.body.split('\n').map((p, i) => <p key={i} className="mb-3">{p}</p>)}
      </article>
    </Screen>
  )
}
