import { useState } from 'react'
import { Lock, Plus, Trash2, ChevronUp, ChevronDown, Send, Globe, Save } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useNav } from '../../nav'
import { canManageCourses } from '../../data/permissions'
import { PROFILES } from '../../data/labels'
import { Screen, Section, Card, Button, Empty, Field, Input, Textarea, Select, Segmented, Checkbox, Pill, Banner } from '../../ui'
import { Cover, COURSE_STATUS, KIND } from './shared'
import { uid, cx } from '../../data/util'
import type { Course, Lesson, ProfileId, QuizQuestion } from '../../data/types'

const blank = (authorId: string): Course => ({
  id: uid('c'), title: '', summary: '', audience: [4], requirements: 'Cadastro ativo.', hours: 4, enrollment: 'livre', availability: 'Disponível o ano todo',
  completionRule: 'Concluir todas as aulas e atingir a nota mínima na avaliação.', modules: [{ id: uid('m'), title: 'Módulo 1', lessons: [] }],
  quiz: { questions: [], passPercent: 70, maxAttempts: 3 }, status: 'rascunho', authorId, instructorIds: [], coverHue: Math.floor(Math.random() * 360), delivery: 'app',
})

export function EditarCurso({ id }: { id?: string }) {
  const c = useCtx()
  const back = useNav((s) => s.back)
  const save = useApp((s) => s.saveCourse)
  const toast = useApp((s) => s.toast)
  const existing = id ? c.db.courses.find((x) => x.id === id) : undefined
  const [co, setCo] = useState<Course>(() => (existing ? JSON.parse(JSON.stringify(existing)) : blank(c.userId)))
  const [tried, setTried] = useState(false)

  if (!canManageCourses(c)) return <Screen title="Editar curso" back><Empty icon={<Lock />} title="Acesso restrito" text="Somente perfis Gestor e Interno administram cursos." /></Screen>

  const up = (patch: Partial<Course>) => setCo((x) => ({ ...x, ...patch }))
  const upMod = (mi: number, fn: (m: Course['modules'][number]) => Course['modules'][number]) => up({ modules: co.modules.map((m, i) => (i === mi ? fn(m) : m)) })
  const upLesson = (mi: number, li: number, patch: Partial<Lesson>) => upMod(mi, (m) => ({ ...m, lessons: m.lessons.map((l, j) => (j === li ? { ...l, ...patch } : l)) }))
  const upQ = (qi: number, patch: Partial<QuizQuestion>) => up({ quiz: { ...co.quiz, questions: co.quiz.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) } })
  const move = <T,>(arr: T[], i: number, d: number) => { const a = [...arr]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a }

  const lessonsCount = co.modules.reduce((n, m) => n + m.lessons.length, 0)
  const errors: string[] = []
  if (co.title.trim().length < 4) errors.push('Informe um título com pelo menos 4 caracteres.')
  if (!co.audience.length) errors.push('Selecione ao menos um público.')
  if (co.delivery === 'externa' && !/^https?:\/\//.test(co.externalUrl ?? '')) errors.push('Informe o endereço (https://) da plataforma externa.')
  if (co.delivery !== 'externa' && lessonsCount === 0) errors.push('Adicione ao menos uma aula.')
  if (co.modules.some((m) => m.lessons.some((l) => !l.title.trim()))) errors.push('Todas as aulas precisam de título.')
  if (co.quiz.questions.some((q) => !q.text.trim() || q.options.some((o) => !o.trim()))) errors.push('Preencha o enunciado e as quatro alternativas de cada questão.')

  const commit = (status: Course['status']) => {
    setTried(true)
    if (status !== 'rascunho' && errors.length) { toast('Corrija os itens indicados antes de continuar', 'danger'); return }
    if (status === 'rascunho' && co.title.trim().length < 2) { toast('Dê um título ao rascunho', 'danger'); return }
    save({ ...co, status })
    toast(status === 'publicado' ? 'Curso publicado no catálogo' : status === 'em_revisao' ? 'Curso enviado para revisão' : 'Rascunho salvo')
    back()
  }

  return (
    <Screen title={existing ? 'Editar curso' : 'Novo curso'} back layout="narrow" footerAt="bottom" eyebrow="Gestão de cursos"
      subtitle={<span className="flex items-center gap-2">Situação atual <Pill tone={COURSE_STATUS[co.status].tone} dot>{COURSE_STATUS[co.status].label}</Pill></span>}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" icon={<Save size={15} />} onClick={() => commit('rascunho')}>Rascunho</Button>
          <Button variant="soft" size="sm" full icon={<Send size={15} />} onClick={() => commit('em_revisao')}>Enviar para revisão</Button>
          <Button size="sm" full icon={<Globe size={15} />} onClick={() => commit('publicado')}>Publicar</Button>
        </div>
      }>
      {tried && errors.length > 0 && (
        <Banner tone="danger" title="Antes de publicar">
          <ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </Banner>
      )}

      <Cover hue={co.coverHue} title={co.title || 'Título do curso'} className="h-28 rounded-2xl" />
      <Field label="Cor da capa" htmlFor="ec-hue">
        <input id="ec-hue" type="range" min={0} max={359} value={co.coverHue} onChange={(e) => up({ coverHue: +e.target.value })} className="w-full accent-[var(--primary)]" />
      </Field>

      <Section title="Informações">
        <Field label="Título" htmlFor="ec-title"><Input id="ec-title" value={co.title} onChange={(e) => up({ title: e.target.value })} placeholder="Ex.: Técnica do arremesso para iniciantes" /></Field>
        <Field label="Descrição" htmlFor="ec-sum"><Textarea id="ec-sum" value={co.summary} onChange={(e) => up({ summary: e.target.value })} placeholder="O que a pessoa aprende e para quem é o curso" /></Field>
        <Field label="Público" hint="Somente estes perfis poderão se matricular.">
          <div className="grid grid-cols-2 gap-2.5">
            {([1, 2, 3, 4, 5, 6, 7, 8, 9] as ProfileId[]).map((p) => (
              <Checkbox key={p} id={`ec-aud-${p}`} checked={co.audience.includes(p)} label={`${p} · ${PROFILES[p].short}`}
                onChange={(v) => up({ audience: v ? [...co.audience, p].sort() : co.audience.filter((x) => x !== p) })} />
            ))}
          </div>
        </Field>
        <Field label="Requisitos" htmlFor="ec-req"><Input id="ec-req" value={co.requirements} onChange={(e) => up({ requirements: e.target.value })} /></Field>
        <Field label="Pré-requisito" htmlFor="ec-pre" optional>
          <Select id="ec-pre" value={co.prerequisiteCourseId ?? ''} onChange={(e) => up({ prerequisiteCourseId: e.target.value || undefined })}>
            <option value="">Nenhum</option>
            {c.db.courses.filter((x) => x.id !== co.id).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Carga horária (h)" htmlFor="ec-hours"><Input id="ec-hours" type="number" inputMode="numeric" min={1} value={co.hours} onChange={(e) => up({ hours: Math.max(1, +e.target.value || 1) })} /></Field>
          <Field label="Turma" htmlFor="ec-turma" optional><Input id="ec-turma" value={co.turma ?? ''} onChange={(e) => up({ turma: e.target.value || undefined })} placeholder="2027.1" /></Field>
        </div>
        <Field label="Disponibilidade" htmlFor="ec-av"><Input id="ec-av" value={co.availability} onChange={(e) => up({ availability: e.target.value })} /></Field>
        <Field label="Regra de conclusão" htmlFor="ec-rule"><Textarea id="ec-rule" className="min-h-16" value={co.completionRule} onChange={(e) => up({ completionRule: e.target.value })} /></Field>
        <Field label="Matrícula">
          <Segmented value={co.enrollment} onChange={(v) => up({ enrollment: v })} options={[{ value: 'livre', label: 'Livre' }, { value: 'liberacao', label: 'Com liberação' }]} />
        </Field>
      </Section>

      <Section title="Onde o curso acontece">
        <Segmented value={co.delivery} onChange={(v) => up({ delivery: v })} options={[{ value: 'app', label: 'No app' }, { value: 'integrada', label: 'Integrada' }, { value: 'externa', label: 'Externa' }]} />
        <p className="text-[13px] text-muted">
          {co.delivery === 'app' && 'Experiência preferencial: catálogo, aulas, avaliação e certificado dentro do app.'}
          {co.delivery === 'integrada' && 'Entrada unificada e sincronização de matrícula, progresso, avaliações e certificados com a plataforma escolhida. O app continua sendo o registro oficial.'}
          {co.delivery === 'externa' && 'O participante continua em outro site. O redirecionamento simples não garante entrada unificada nem retorno automático de resultados.'}
        </p>
        {co.delivery !== 'app' && (
          <Field label="Endereço da plataforma" htmlFor="ec-url"><Input id="ec-url" type="url" value={co.externalUrl ?? ''} onChange={(e) => up({ externalUrl: e.target.value })} placeholder="https://" /></Field>
        )}
      </Section>

      {co.delivery !== 'externa' && (
        <Section title="Módulos e aulas" hint={`${co.modules.length} módulos · ${lessonsCount} aulas`}
          action={<Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => up({ modules: [...co.modules, { id: uid('m'), title: `Módulo ${co.modules.length + 1}`, lessons: [] }] })}>Módulo</Button>}>
          {co.modules.map((m, mi) => (
            <Card key={m.id} className="flex flex-col gap-3">
              <div className="flex items-center gap-1">
                <Input aria-label={`Título do módulo ${mi + 1}`} id={`ec-m-${m.id}`} value={m.title} onChange={(e) => upMod(mi, (x) => ({ ...x, title: e.target.value }))} className="h-10 font-semibold" />
                <button aria-label="Subir módulo" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2" onClick={() => up({ modules: move(co.modules, mi, -1) })}><ChevronUp size={18} /></button>
                <button aria-label="Descer módulo" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2" onClick={() => up({ modules: move(co.modules, mi, 1) })}><ChevronDown size={18} /></button>
                <button aria-label="Remover módulo" className="grid size-9 place-items-center rounded-lg text-danger hover:bg-danger-soft" onClick={() => up({ modules: co.modules.filter((_, i) => i !== mi) })}><Trash2 size={17} /></button>
              </div>
              {m.lessons.map((l, li) => (
                <div key={l.id} className="flex flex-col gap-2 rounded-xl bg-surface-2 p-3">
                  <div className="flex items-center gap-1">
                    <span className="w-6 font-display font-semibold text-muted tnum">{li + 1}</span>
                    <Input aria-label="Título da aula" id={`ec-l-${l.id}`} value={l.title} onChange={(e) => upLesson(mi, li, { title: e.target.value })} placeholder="Título da aula" className={cx('h-10', tried && !l.title.trim() && 'border-danger')} />
                    <button aria-label="Remover aula" className="grid size-9 shrink-0 place-items-center rounded-lg text-danger hover:bg-danger-soft" onClick={() => upMod(mi, (x) => ({ ...x, lessons: x.lessons.filter((_, j) => j !== li) }))}><Trash2 size={16} /></button>
                  </div>
                  <div className="grid grid-cols-[1fr_96px] gap-2">
                    <Select aria-label="Tipo de aula" id={`ec-lk-${l.id}`} value={l.kind} onChange={(e) => upLesson(mi, li, { kind: e.target.value as Lesson['kind'] })} className="h-10 text-[14px]">
                      {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </Select>
                    <Input aria-label="Duração em minutos" id={`ec-lm-${l.id}`} type="number" inputMode="numeric" min={1} value={l.minutes} onChange={(e) => upLesson(mi, li, { minutes: Math.max(1, +e.target.value || 1) })} className="h-10 text-[14px]" />
                  </div>
                  <Textarea aria-label="Conteúdo da aula" id={`ec-lb-${l.id}`} value={l.body} onChange={(e) => upLesson(mi, li, { body: e.target.value })} placeholder="Texto da aula, roteiro do vídeo ou descrição do material" className="min-h-16 text-[14px]" />
                </div>
              ))}
              <Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => upMod(mi, (x) => ({ ...x, lessons: [...x.lessons, { id: uid('l'), title: '', kind: 'video', minutes: 10, body: '' }] }))}>Adicionar aula</Button>
            </Card>
          ))}
        </Section>
      )}

      {co.delivery !== 'externa' && (
        <Section title="Avaliação" hint="Deixe sem questões se o curso não tiver prova."
          action={<Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => up({ quiz: { ...co.quiz, questions: [...co.quiz.questions, { id: uid('q'), text: '', options: ['', '', '', ''], correct: 0 }] } })}>Questão</Button>}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nota mínima (%)" htmlFor="ec-pass"><Input id="ec-pass" type="number" inputMode="numeric" min={0} max={100} value={co.quiz.passPercent} onChange={(e) => up({ quiz: { ...co.quiz, passPercent: Math.min(100, Math.max(0, +e.target.value || 0)) } })} /></Field>
            <Field label="Tentativas" htmlFor="ec-att"><Input id="ec-att" type="number" inputMode="numeric" min={1} max={10} value={co.quiz.maxAttempts} onChange={(e) => up({ quiz: { ...co.quiz, maxAttempts: Math.min(10, Math.max(1, +e.target.value || 1)) } })} /></Field>
          </div>
          {co.quiz.questions.map((q, qi) => (
            <Card key={q.id} className="flex flex-col gap-2.5">
              <div className="flex items-start gap-2">
                <span className="pt-2.5 font-display font-semibold text-muted tnum">{qi + 1}</span>
                <Textarea aria-label={`Enunciado da questão ${qi + 1}`} id={`ec-q-${q.id}`} value={q.text} onChange={(e) => upQ(qi, { text: e.target.value })} placeholder="Enunciado" className="min-h-14 text-[14.5px]" />
                <button aria-label="Remover questão" className="mt-1.5 grid size-9 shrink-0 place-items-center rounded-lg text-danger hover:bg-danger-soft" onClick={() => up({ quiz: { ...co.quiz, questions: co.quiz.questions.filter((_, i) => i !== qi) } })}><Trash2 size={16} /></button>
              </div>
              <div role="radiogroup" aria-label="Alternativa correta" className="flex flex-col gap-2">
                {q.options.map((o, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <button role="radio" aria-checked={q.correct === oi} aria-label={`Marcar alternativa ${oi + 1} como correta`} onClick={() => upQ(qi, { correct: oi })}
                      className={cx('grid size-7 shrink-0 place-items-center rounded-full border-2 text-[12px] font-bold', q.correct === oi ? 'border-ok bg-ok text-white' : 'border-line text-muted')}>
                      {String.fromCharCode(65 + oi)}
                    </button>
                    <Input aria-label={`Alternativa ${String.fromCharCode(65 + oi)}`} id={`ec-o-${q.id}-${oi}`} value={o} onChange={(e) => upQ(qi, { options: q.options.map((x, k) => (k === oi ? e.target.value : x)) })} className="h-10 text-[14px]" />
                  </div>
                ))}
              </div>
              <p className="text-[12px] text-muted">Toque na letra para marcar a alternativa correta.</p>
            </Card>
          ))}
        </Section>
      )}
    </Screen>
  )
}
