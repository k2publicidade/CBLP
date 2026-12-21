import { useState } from 'react'
import { Award, Clock, GraduationCap, Settings2, Lock, PlayCircle, Hourglass } from 'lucide-react'
import { useCtx, useGo } from '../../nav'
import { canManageCourses, profilesOf, wardsOf } from '../../data/permissions'
import { Screen, Section, Segmented, Card, List, Row, Pill, Empty, Grid, Progress, Ring, Button } from '../../ui'
import { ProfileTag, personName } from '../../ui/domain'
import { Cover, DeliveryPill, courseProgress, nextLesson, allLessons } from './shared'
import { date, firstName } from '../../data/util'
import type { Course } from '../../data/types'

type Tab = 'meus' | 'catalogo' | 'certificados'

export function Cursos({ tab }: { tab?: string }) {
  const c = useCtx()
  const go = useGo()
  const [t, setT] = useState<Tab>(tab === 'catalogo' || tab === 'certificados' ? tab : 'meus')
  const staff = canManageCourses(c)
  const mine = profilesOf(c.db, c.userId)
  const ens = c.db.enrollments.filter((e) => e.personId === c.userId && e.status !== 'cancelada')
  const course = (id: string) => c.db.courses.find((x) => x.id === id)!
  const certs = c.db.certificates.filter((x) => x.personId === c.userId)
  const wards = wardsOf(c)

  const resume = ens
    .filter((e) => e.status === 'ativa' && e.lastLessonId)
    .map((e) => ({ e, co: course(e.courseId) }))
    .find(({ co }) => co.delivery === 'app')

  const catalog = c.db.courses.filter((x) => staff || x.status === 'publicado')
  const eligible = (co: Course) => co.audience.some((p) => mine.includes(p))

  return (
    <Screen title="Cursos" subtitle="Formação, avaliações e certificados no próprio app."
      actions={staff ? <Button size="sm" variant="soft" icon={<Settings2 size={16} />} onClick={() => go({ name: 'gestao-cursos' })}>Gerenciar</Button> : undefined}>
      <Segmented value={t} onChange={setT} options={[{ value: 'meus', label: 'Meus cursos' }, { value: 'catalogo', label: 'Catálogo' }, { value: 'certificados', label: `Certificados${certs.length ? ` · ${certs.length}` : ''}` }]} />

      {t === 'meus' && (
        <>
          {resume && (() => {
            const nl = nextLesson(resume.co, resume.e)
            const pr = courseProgress(resume.co, resume.e)
            return (
              <Card pad={false} className="overflow-hidden lg:flex lg:[&>:first-child]:h-auto lg:[&>:first-child]:w-[320px] lg:[&>:last-child]:flex-1" onClick={() => nl && go({ name: 'aula', courseId: resume.co.id, lessonId: nl.id })}>
                <Cover hue={resume.co.coverHue} className="h-24" />
                <div className="flex items-center gap-3 p-4">
                  <Ring value={pr} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-muted">Continue de onde parou</div>
                    <div className="mt-0.5 font-display text-[18px] font-semibold leading-tight">{resume.co.title}</div>
                    {nl && <div className="mt-0.5 truncate text-[13px] text-muted">Próxima: {nl.title}</div>}
                  </div>
                  <PlayCircle size={34} className="shrink-0 text-primary" />
                </div>
              </Card>
            )
          })()}

          <Section title="Minhas matrículas">
            {ens.length === 0 ? (
              <Empty icon={<GraduationCap />} title="Nenhuma matrícula ainda" text="Veja os cursos disponíveis para o seu perfil e matricule-se em poucos toques." action={<Button onClick={() => setT('catalogo')}>Ver catálogo</Button>} />
            ) : (
              <List>
                {ens.map((e) => {
                  const co = course(e.courseId)
                  const pr = courseProgress(co, e)
                  return (
                    <Row key={e.id} onClick={() => go({ name: 'curso', id: co.id })}
                      leading={<Cover hue={co.coverHue} className="size-12 shrink-0 rounded-xl" />}
                      title={co.title}
                      subtitle={e.status === 'solicitada' ? 'Aguardando liberação da equipe de Educação' : e.status === 'concluida' ? `Concluído${e.certificateId ? ' · certificado emitido' : ''}` : co.delivery === 'externa' ? 'Em andamento na plataforma externa' : `${pr}% concluído · ${allLessons(co).length} aulas`}
                      meta={e.status === 'ativa' && co.delivery !== 'externa' ? <Progress value={pr} className="mt-0.5" /> : e.status === 'solicitada' ? <Pill tone="warn" dot>Aguardando liberação</Pill> : e.status === 'concluida' ? <Pill tone="ok" dot>Concluído</Pill> : undefined}
                    />
                  )
                })}
              </List>
            )}
          </Section>

          {wards.map((w) => {
            const wEns = c.db.enrollments.filter((e) => e.personId === w && e.status !== 'cancelada')
            return (
              <Section key={w} title={`Cursos de ${firstName(personName(w))}`} hint="Você acompanha como responsável. Para matricular, abra um curso no catálogo.">
                {wEns.length === 0 ? <Empty icon={<GraduationCap />} title="Sem matrículas" /> : (
                  <List>
                    {wEns.map((e) => {
                      const co = course(e.courseId)
                      const pr = courseProgress(co, e)
                      return <Row key={e.id} onClick={() => go({ name: 'curso', id: co.id })} leading={<Cover hue={co.coverHue} className="size-12 shrink-0 rounded-xl" />} title={co.title} subtitle={e.status === 'solicitada' ? 'Aguardando liberação' : `${pr}% concluído`} meta={<Progress value={pr} />} />
                    })}
                  </List>
                )}
              </Section>
            )
          })}
        </>
      )}

      {t === 'catalogo' && (
        <Grid cols={3}>
          {catalog.map((co) => {
            const ok = eligible(co) || staff
            const en = ens.find((e) => e.courseId === co.id)
            return (
              <Card key={co.id} pad={false} className={ok ? 'overflow-hidden' : 'overflow-hidden opacity-75'} onClick={() => go({ name: 'curso', id: co.id })}>
                <Cover hue={co.coverHue} title={co.title} className="h-[124px]" />
                <div className="flex flex-col gap-2.5 p-4">
                  <p className="text-[14px] leading-snug text-muted">{co.summary}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {co.audience.map((p) => <ProfileTag key={p} p={p} muted={!mine.includes(p)} />)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-muted">
                    <span className="inline-flex items-center gap-1"><Clock size={14} />{co.hours} h</span>
                    <span>{co.availability}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <DeliveryPill d={co.delivery} />
                    {co.enrollment === 'liberacao' && <Pill tone="neutral">Matrícula com liberação</Pill>}
                    {staff && co.status !== 'publicado' && <Pill tone="warn">{co.status === 'rascunho' ? 'Rascunho' : 'Em revisão'}</Pill>}
                    {en && <Pill tone="primary" dot>{en.status === 'concluida' ? 'Concluído' : en.status === 'solicitada' ? 'Aguardando liberação' : 'Matriculado'}</Pill>}
                    {!ok && <Pill tone="neutral"><Lock size={12} />Não disponível para seu perfil</Pill>}
                  </div>
                </div>
              </Card>
            )
          })}
        </Grid>
      )}

      {t === 'certificados' && (
        certs.length === 0 ? (
          <Empty icon={<Award />} title="Nenhum certificado ainda" text="Ao cumprir os critérios de um curso, o certificado aparece aqui com código verificável." />
        ) : (
          <List>
            {certs.map((ce) => {
              const co = course(ce.courseId)
              return (
                <Row key={ce.id} onClick={() => go({ name: 'certificado', id: ce.id })}
                  icon={<Award size={19} />}
                  title={co.title}
                  subtitle={<>Emitido em {date(ce.issuedAt)} · {ce.hours} h<br /><span className="font-mono text-[12px]">{ce.code}</span></>}
                  meta={<Pill tone={ce.status === 'valido' ? 'ok' : ce.status === 'invalidado' ? 'danger' : 'info'} dot>{ce.status === 'valido' ? 'Válido' : ce.status === 'invalidado' ? 'Invalidado' : 'Corrigido'}</Pill>}
                />
              )
            })}
          </List>
        )
      )}

      {t === 'meus' && ens.some((e) => e.status === 'solicitada') && (
        <p className="flex items-start gap-2 text-[12.5px] text-muted"><Hourglass size={14} className="mt-0.5 shrink-0" />Matrículas com liberação são analisadas pela equipe de Educação. Você recebe uma notificação quando forem liberadas.</p>
      )}
    </Screen>
  )
}
