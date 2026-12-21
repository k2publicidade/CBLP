import { useDesktop } from '../../ui/useDesktop'
import { CheckCircle2, Circle, Clock, ExternalLink, Lock, Award, ClipboardCheck, Pencil, Users } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { canManageCourses, profilesOf, wardsOf } from '../../data/permissions'
import { Screen, Section, Card, List, Row, Pill, Empty, Progress, Button, Banner, KV } from '../../ui'
import { ProfileTag, personName } from '../../ui/domain'
import { Cover, DeliveryPill, KIND, courseProgress, nextLesson, lessonsDone, myEnrollment, bestScore, allLessons } from './shared'
import { firstName } from '../../data/util'

export function CursoDetalhe({ id }: { id: string }) {
  const c = useCtx()
  const pc = useDesktop()
  const go = useGo()
  const enroll = useApp((s) => s.enroll)
  const toast = useApp((s) => s.toast)
  const co = c.db.courses.find((x) => x.id === id)
  const staff = canManageCourses(c)
  if (!co || (co.status !== 'publicado' && !staff)) {
    return <Screen title="Curso" back><Empty icon={<Lock />} title="Curso indisponível" text="Este curso não está publicado ou foi removido do catálogo." /></Screen>
  }
  const mine = profilesOf(c.db, c.userId)
  const eligible = co.audience.some((p) => mine.includes(p))
  const en = myEnrollment(c.db, co.id, c.userId)
  const pre = co.prerequisiteCourseId ? c.db.courses.find((x) => x.id === co.prerequisiteCourseId) : undefined
  const preOk = !pre || c.db.enrollments.some((e) => e.courseId === pre.id && e.personId === c.userId && e.status === 'concluida')
  const pr = courseProgress(co, en)
  const done = lessonsDone(co, en)
  const best = bestScore(en)
  const attempts = en?.attempts.length ?? 0
  const passed = !!en?.attempts.some((a) => a.passed)
  const nl = nextLesson(co, en)
  const canOpen = !!en && (en.status === 'ativa' || en.status === 'concluida')
  const external = co.delivery === 'externa'
  const lessonsTotal = allLessons(co).length
  const wards = wardsOf(c).filter((w) => {
    const ps = profilesOf(c.db, w)
    return co.audience.some((p) => ps.includes(p))
  })

  const doEnroll = () => {
    enroll(co.id, c.userId)
    toast(co.enrollment === 'liberacao' ? 'Matrícula solicitada. Avisaremos quando for liberada.' : 'Matrícula confirmada')
  }

  let footer: React.ReactNode = null
  if (!en) {
    if (!eligible) footer = <Button full size="lg" disabled icon={<Lock size={18} />}>Não disponível para seu perfil</Button>
    else if (!preOk) footer = <Button full size="lg" disabled icon={<Lock size={18} />}>Conclua o pré-requisito para se matricular</Button>
    else footer = <Button full size="lg" onClick={doEnroll}>{co.enrollment === 'liberacao' ? 'Solicitar matrícula' : 'Matricular-se'}</Button>
  } else if (en.status === 'solicitada') {
    footer = <Button full size="lg" variant="secondary" disabled>Aguardando liberação</Button>
  } else if (external) {
    footer = (
      <a href={co.externalUrl} target="_blank" rel="noopener noreferrer" className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-primary text-[16px] font-semibold text-primary-ink">
        Abrir plataforma parceira <ExternalLink size={18} />
      </a>
    )
  } else if (en.certificateId) {
    footer = <Button full size="lg" variant="gold" icon={<Award size={18} />} onClick={() => go({ name: 'certificado', id: en.certificateId! })}>Ver certificado</Button>
  } else if (done && co.quiz.questions.length) {
    footer = <Button full size="lg" icon={<ClipboardCheck size={18} />} onClick={() => go({ name: 'avaliacao', courseId: co.id })}>{attempts ? 'Refazer avaliação' : 'Fazer avaliação'}</Button>
  } else if (nl) {
    footer = <Button full size="lg" onClick={() => go({ name: 'aula', courseId: co.id, lessonId: nl.id })}>{pr > 0 ? 'Continuar curso' : 'Começar curso'}</Button>
  }

  const info = (<>
      <KV items={[
        ['Público', <span className="inline-flex flex-wrap justify-end gap-1">{co.audience.map((p) => <ProfileTag key={p} p={p} muted={!mine.includes(p)} />)}</span>],
        ['Requisitos', co.requirements],
        ['Carga horária', `${co.hours} horas`],
        ['Disponibilidade', co.availability],
        ['Regra de conclusão', co.completionRule],
        ...(co.instructorIds.length ? [['Instrutores', co.instructorIds.map((i) => personName(i)).join(', ')] as [string, React.ReactNode]] : []),
      ]} />
  </>)
  return (
    <Screen title={co.title} back aside={pc ? info : undefined} eyebrow={co.turma ? `Turma ${co.turma}` : 'Curso CBLP'}
      hero={<Cover hue={co.coverHue} className="h-36" />}
      actions={staff ? <Button size="sm" variant="soft" icon={<Pencil size={15} />} onClick={() => go({ name: 'editar-curso', id: co.id })}>Editar</Button> : undefined}
      subtitle={co.summary} footer={footer}>
      <div className="flex flex-wrap items-center gap-1.5">
        <DeliveryPill d={co.delivery} />
        <Pill tone="neutral"><Clock size={12} />{co.hours} h</Pill>
        {co.enrollment === 'liberacao' && <Pill tone="neutral">Matrícula com liberação</Pill>}
        {staff && co.status !== 'publicado' && <Pill tone="warn">{co.status === 'rascunho' ? 'Rascunho' : 'Em revisão'}</Pill>}
      </div>

      {en && en.status !== 'solicitada' && !external && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-semibold text-muted">Seu progresso</div>
              <div className="mt-1 font-display text-[26px] font-bold leading-none tnum">{pr}%</div>
            </div>
            <div className="text-right text-[13px] text-muted">
              {en.completedLessonIds.length} de {lessonsTotal} aulas
              {co.quiz.questions.length > 0 && <div>Avaliação: {attempts}/{co.quiz.maxAttempts} tentativas{best != null ? ` · melhor ${best}%` : ''}</div>}
            </div>
          </div>
          <Progress value={pr} tone={en.status === 'concluida' ? 'ok' : 'primary'} className="mt-3" />
          {done && !passed && co.quiz.questions.length > 0 && <p className="mt-3 text-[13px] text-muted">Todas as aulas concluídas. Falta a avaliação: mínimo de {co.quiz.passPercent}% para aprovação.</p>}
        </Card>
      )}

      {pre && !preOk && (
        <Banner tone="warn" title="Pré-requisito pendente" action={<Button size="sm" variant="secondary" onClick={() => go({ name: 'curso', id: pre.id })}>Ver {pre.title}</Button>}>
          Para se matricular, conclua antes o curso “{pre.title}”.
        </Banner>
      )}

      {!eligible && !staff && (
        <Banner tone="info" title="Fora do público deste curso">
          Este curso é oferecido a: {co.audience.map((p) => <ProfileTag key={p} p={p} />).reduce((a: React.ReactNode[], b, i) => (i ? [...a, ' ', b] : [b]), [])}. Se você acredita que deveria ter acesso, abra uma demanda para a equipe de Educação.
        </Banner>
      )}

      {external && (
        <Banner tone="warn" title="Curso em plataforma parceira">
          Você continua o curso em outro site. O redirecionamento simples não garante entrada unificada nem retorno automático de progresso, notas ou certificado para o app. A conclusão só aparece aqui quando a equipe de Educação conciliar os resultados com a plataforma.
        </Banner>
      )}

      {!pc && info}
      {!external && co.modules.map((m, mi) => {
        const doneCount = m.lessons.filter((l) => en?.completedLessonIds.includes(l.id)).length
        return (
          <Section key={m.id} title={`Módulo ${mi + 1} · ${m.title}`} hint={`${doneCount} de ${m.lessons.length} aulas concluídas`}>
            <List>
              {m.lessons.map((l) => {
                const K = KIND[l.kind]
                const isDone = en?.completedLessonIds.includes(l.id)
                const isLast = en?.lastLessonId === l.id && !isDone
                return (
                  <Row key={l.id} chevron={canOpen} onClick={canOpen ? () => go({ name: 'aula', courseId: co.id, lessonId: l.id }) : undefined}
                    icon={<K.Icon size={18} />}
                    title={l.title}
                    subtitle={`${K.label} · ${l.minutes} min${isLast ? ' · você parou aqui' : ''}`}
                    trailing={isDone ? <CheckCircle2 size={20} className="shrink-0 text-ok" aria-label="Concluída" /> : canOpen ? <Circle size={20} className="shrink-0 text-line" aria-label="Pendente" /> : <Lock size={16} className="shrink-0 text-muted" aria-label="Bloqueada" />}
                  />
                )
              })}
            </List>
          </Section>
        )
      })}

      {!external && co.quiz.questions.length > 0 && (
        <Section title="Avaliação final">
          <Card>
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-warn"><ClipboardCheck size={20} /></span>
              <div className="min-w-0 flex-1 text-[14px]">
                <div className="font-semibold">{co.quiz.questions.length} questões · aprovação com {co.quiz.passPercent}%</div>
                <div className="text-muted">Até {co.quiz.maxAttempts} tentativas. Liberada após concluir todas as aulas.</div>
                {en && en.attempts.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {en.attempts.map((a, i) => <Pill key={i} tone={a.passed ? 'ok' : 'danger'}>{i + 1}ª: {a.score}%</Pill>)}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </Section>
      )}

      {wards.length > 0 && (
        <Section title="Para quem você representa" hint="Como responsável, você pode matricular e acompanhar.">
          <List>
            {wards.map((w) => {
              const wEn = myEnrollment(c.db, co.id, w)
              return (
                <Row key={w} icon={<Users size={18} />} title={personName(w)}
                  subtitle={wEn ? (wEn.status === 'solicitada' ? 'Aguardando liberação' : `${courseProgress(co, wEn)}% concluído`) : 'Não matriculado'}
                  trailing={!wEn ? <Button size="sm" onClick={() => { enroll(co.id, w); toast(`${firstName(personName(w))} foi matriculado`) }}>Matricular</Button> : undefined} />
              )
            })}
          </List>
        </Section>
      )}
    </Screen>
  )
}
