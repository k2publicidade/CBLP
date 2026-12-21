import { useState } from 'react'
import { ClipboardCheck, Lock, Award, CircleCheck, CircleX, RotateCcw, MessageSquare } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { Screen, Button, Empty, Progress, Card, Banner, Pill } from '../../ui'
import { lessonsDone, myEnrollment, bestScore } from './shared'
import { cx } from '../../data/util'

type Phase = 'intro' | 'quiz' | 'review' | 'result'

export function Avaliacao({ courseId }: { courseId: string }) {
  const c = useCtx()
  const go = useGo()
  const replace = useNav((s) => s.replace)
  const submitQuiz = useApp((s) => s.submitQuiz)
  const co = c.db.courses.find((x) => x.id === courseId)
  const en = co ? myEnrollment(c.db, co.id, c.userId) : undefined
  const [phase, setPhase] = useState<Phase>('intro')
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<(number | null)[]>(() => co?.quiz.questions.map(() => null) ?? [])
  const [result, setResult] = useState<{ score: number; passed: boolean; certificateId?: string; correct: number[] } | null>(null)

  if (!co || !co.quiz.questions.length) return <Screen title="Avaliação" back><Empty icon={<ClipboardCheck />} title="Este curso não tem avaliação" /></Screen>
  if (!en || en.status === 'solicitada' || !lessonsDone(co, en)) {
    return <Screen title="Avaliação" back><Empty icon={<Lock />} title="Avaliação ainda bloqueada" text="Conclua todas as aulas do curso para liberar a avaliação final." action={<Button onClick={() => replace({ name: 'curso', id: co.id })}>Voltar ao curso</Button>} /></Screen>
  }

  const qs = co.quiz.questions
  const used = en.attempts.length
  const left = co.quiz.maxAttempts - used
  const passedBefore = en.attempts.some((a) => a.passed)
  const best = bestScore(en)

  if (phase === 'result' && result) {
    const remaining = co.quiz.maxAttempts - en.attempts.length
    return (
      <Screen title="Resultado" back layout="narrow" eyebrow={co.title}
        footer={result.certificateId ? (
          <Button full size="lg" variant="gold" icon={<Award size={18} />} onClick={() => replace({ name: 'certificado', id: result.certificateId! })}>Ver meu certificado</Button>
        ) : !result.passed && remaining > 0 ? (
          <Button full size="lg" icon={<RotateCcw size={18} />} onClick={() => { setAnswers(qs.map(() => null)); setStep(0); setResult(null); setPhase('quiz') }}>Tentar novamente</Button>
        ) : (
          <Button full size="lg" variant="secondary" onClick={() => replace({ name: 'curso', id: co.id })}>Voltar ao curso</Button>
        )}>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <span className={cx('grid size-20 place-items-center rounded-full', result.passed ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger')}>
            {result.passed ? <CircleCheck size={40} /> : <CircleX size={40} />}
          </span>
          <div className="font-display text-[56px] font-bold leading-none tnum">{result.score}%</div>
          <div className="font-display text-[22px] font-semibold">{result.passed ? 'Aprovado' : 'Não aprovado desta vez'}</div>
          <p className="max-w-[34ch] text-[14px] text-muted">
            Critério: {co.quiz.passPercent}% de acertos. {result.passed ? (result.certificateId ? 'Você cumpriu todos os critérios e o certificado foi emitido.' : 'Critérios cumpridos.') : remaining > 0 ? `Você ainda tem ${remaining} ${remaining === 1 ? 'tentativa' : 'tentativas'}.` : 'Você usou todas as tentativas.'}
          </p>
        </div>
        {!result.passed && remaining === 0 && (
          <Banner tone="warn" title="Tentativas esgotadas" action={<Button size="sm" variant="secondary" icon={<MessageSquare size={15} />} onClick={() => go({ name: 'nova-demanda', flow: 'atendimento' })}>Falar com a equipe de Educação</Button>}>
            Abra uma demanda para a equipe de Educação avaliar uma nova tentativa.
          </Banner>
        )}
        <Card>
          <div className="mb-2 text-[13px] font-semibold text-muted">Gabarito</div>
          <ol className="flex flex-col gap-2">
            {qs.map((q, i) => {
              const key = result.correct?.[i] ?? q.correct
              const ok = answers[i] === key
              return (
                <li key={q.id} className="flex items-start gap-2 text-[14px]">
                  {ok ? <CircleCheck size={18} className="mt-0.5 shrink-0 text-ok" /> : <CircleX size={18} className="mt-0.5 shrink-0 text-danger" />}
                  <span className="min-w-0"><span className="font-medium">{q.text}</span>{!ok && <span className="block text-muted">Resposta correta: {q.options[key]}</span>}</span>
                </li>
              )
            })}
          </ol>
        </Card>
      </Screen>
    )
  }

  if (left <= 0 && !passedBefore) {
    return (
      <Screen title="Avaliação" back eyebrow={co.title}>
        <Empty icon={<Lock />} title="Tentativas esgotadas" text={`Você usou as ${co.quiz.maxAttempts} tentativas permitidas. Melhor nota: ${best ?? 0}%. Procure a equipe de Educação para avaliar uma nova oportunidade.`}
          action={<Button icon={<MessageSquare size={16} />} onClick={() => go({ name: 'nova-demanda', flow: 'atendimento' })}>Abrir demanda</Button>} />
      </Screen>
    )
  }

  if (phase === 'intro') {
    return (
      <Screen title="Avaliação final" back layout="narrow" eyebrow={co.title}
        footer={<Button full size="lg" disabled={left <= 0} onClick={() => setPhase('quiz')}>{passedBefore ? 'Refazer para treinar' : 'Começar avaliação'}</Button>}>
        <Card>
          <ul className="flex flex-col gap-2.5 text-[14.5px]">
            <li className="flex justify-between gap-3"><span className="text-muted">Questões</span><span className="font-semibold tnum">{qs.length}</span></li>
            <li className="flex justify-between gap-3"><span className="text-muted">Aprovação</span><span className="font-semibold tnum">{co.quiz.passPercent}% de acertos</span></li>
            <li className="flex justify-between gap-3"><span className="text-muted">Tentativas</span><span className="font-semibold tnum">{used} de {co.quiz.maxAttempts} usadas</span></li>
            {best != null && <li className="flex justify-between gap-3"><span className="text-muted">Melhor nota</span><span className="font-semibold tnum">{best}%</span></li>}
          </ul>
        </Card>
        {passedBefore && <Banner tone="ok" title="Você já foi aprovado">Uma nova tentativa não altera o seu certificado.</Banner>}
        <p className="text-[13.5px] text-muted">Cada tentativa é registrada no seu histórico. Você pode revisar as respostas antes de enviar.</p>
      </Screen>
    )
  }

  if (phase === 'review') {
    const missing = answers.filter((a) => a == null).length
    const submit = async () => {
      // A nota é calculada pelas regras do app (no servidor, em produção): o aparelho envia só as respostas.
      const r = await submitQuiz(en.id, answers.map((a) => (a == null ? -1 : a)))
      if (!r) return
      setResult(r)
      setPhase('result')
    }
    return (
      <Screen title="Revisar respostas" back layout="narrow" eyebrow={co.title}
        footer={<Button full size="lg" disabled={missing > 0} onClick={submit}>{missing ? `Faltam ${missing} ${missing === 1 ? 'resposta' : 'respostas'}` : 'Enviar avaliação'}</Button>}>
        <div className="flex flex-col gap-2">
          {qs.map((q, i) => (
            <Card key={q.id} onClick={() => { setStep(i); setPhase('quiz') }}>
              <div className="flex items-start gap-3">
                <span className="font-display text-[18px] font-bold text-muted tnum">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-medium">{q.text}</div>
                  {answers[i] != null ? <div className="mt-1 text-[13.5px] text-primary">{q.options[answers[i]!]}</div> : <Pill tone="warn" className="mt-1">Sem resposta</Pill>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </Screen>
    )
  }

  const q = qs[step]
  return (
    <Screen title={`Questão ${step + 1} de ${qs.length}`} back layout="narrow" eyebrow={co.title}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Anterior</Button>
          {step < qs.length - 1
            ? <Button full disabled={answers[step] == null} onClick={() => setStep(step + 1)}>Próxima</Button>
            : <Button full disabled={answers[step] == null} onClick={() => setPhase('review')}>Revisar e enviar</Button>}
        </div>
      }>
      <Progress value={((step + 1) / qs.length) * 100} />
      <h2 className="font-display text-[22px] font-semibold leading-snug">{q.text}</h2>
      <div role="radiogroup" className="flex flex-col gap-2.5">
        {q.options.map((o, i) => {
          const on = answers[step] === i
          return (
            <button key={i} role="radio" aria-checked={on} onClick={() => setAnswers(answers.map((a, j) => (j === step ? i : a)))}
              className={cx('flex items-center gap-3 rounded-2xl border-2 p-4 text-left text-[15px] transition', on ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:border-primary/40')}>
              <span className={cx('grid size-6 shrink-0 place-items-center rounded-full border-2', on ? 'border-primary' : 'border-line')}>{on && <span className="size-3 rounded-full bg-primary" />}</span>
              <span className="min-w-0 flex-1 font-medium">{o}</span>
            </button>
          )
        })}
      </div>
    </Screen>
  )
}
