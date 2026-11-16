import { useState } from 'react'
import { Lock, Plus, UserPlus, Pencil, Eye, Check, X, Info } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { canManageCourses } from '../../data/permissions'
import { Screen, Section, Card, List, Row, Pill, Empty, Button, Stat, Sheet, Search, Banner, Progress } from '../../ui'
import { PersonInline, personName } from '../../ui/domain'
import { Cover, COURSE_STATUS, DeliveryPill } from './shared'
import { ago, normalize } from '../../data/util'
import type { Course } from '../../data/types'

export function GestaoCursos() {
  const c = useCtx()
  const go = useGo()
  const approve = useApp((s) => s.approveEnrollment)
  const enroll = useApp((s) => s.enroll)
  const toast = useApp((s) => s.toast)
  const [sel, setSel] = useState<Course | null>(null)
  const [enrollFor, setEnrollFor] = useState<Course | null>(null)
  const [q, setQ] = useState('')

  if (!canManageCourses(c)) {
    return <Screen title="Gestão de cursos" back><Empty icon={<Lock />} title="Acesso restrito" text="A administração de cursos é uma permissão dos perfis Gestor e Interno. Ser treinador ou árbitro, por si só, não permite publicar conteúdo nem consultar resultados de todos os alunos." /></Screen>
  }

  const ens = c.db.enrollments
  const pending = ens.filter((e) => e.status === 'solicitada')
  const stats = (co: Course) => {
    const list = ens.filter((e) => e.courseId === co.id && e.status !== 'cancelada' && e.status !== 'solicitada')
    const done = list.filter((e) => e.status === 'concluida').length
    const scores = list.flatMap((e) => (e.attempts.length ? [Math.max(...e.attempts.map((a) => a.score))] : []))
    return {
      total: list.length, active: list.filter((e) => e.status === 'ativa').length, done,
      pct: list.length ? Math.round((done / list.length) * 100) : 0,
      avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      pending: ens.filter((e) => e.courseId === co.id && e.status === 'solicitada').length,
      certs: c.db.certificates.filter((x) => x.courseId === co.id && x.status !== 'invalidado').length,
    }
  }
  const people = c.db.people.filter((p) => p.status === 'ativo' && (!q || normalize(p.name).includes(normalize(q)) || p.cblpId.toLowerCase().includes(q.toLowerCase())))

  return (
    <Screen title="Gestão de cursos" back eyebrow="Fase 4 · Cursos"
      actions={<Button size="sm" icon={<Plus size={16} />} onClick={() => go({ name: 'editar-curso' })}>Novo curso</Button>}>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Publicados" value={c.db.courses.filter((x) => x.status === 'publicado').length} sub={`${c.db.courses.length} cursos no total`} />
        <Stat label="Matrículas ativas" value={ens.filter((e) => e.status === 'ativa').length} />
        <Stat label="Aguardando liberação" value={pending.length} tone={pending.length ? 'warn' : undefined} />
        <Stat label="Certificados válidos" value={c.db.certificates.filter((x) => x.status === 'valido').length} tone="ok" />
      </div>

      {pending.length > 0 && (
        <Section title="Matrículas para liberar" hint="Confira público, turma e pré-requisitos antes de liberar.">
          <List>
            {pending.map((e) => {
              const co = c.db.courses.find((x) => x.id === e.courseId)!
              const pre = co.prerequisiteCourseId && !ens.some((x) => x.courseId === co.prerequisiteCourseId && x.personId === e.personId && x.status === 'concluida')
              return (
                <div key={e.id} className="flex flex-col gap-2.5 px-4 py-3">
                  <PersonInline id={e.personId} sub={`${co.title} · ${ago(e.enrolledAt)}`} />
                  {pre && <Pill tone="warn">Pré-requisito não concluído</Pill>}
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" full icon={<X size={15} />} onClick={() => { approve(e.id, false); toast('Matrícula recusada', 'info') }}>Recusar</Button>
                    <Button size="sm" full icon={<Check size={15} />} onClick={() => { approve(e.id, true); toast(`Matrícula de ${personName(e.personId).split(' ')[0]} liberada`) }}>Liberar</Button>
                  </div>
                </div>
              )
            })}
          </List>
        </Section>
      )}

      <Section title="Cursos">
        <div className="flex flex-col gap-2.5">
          {c.db.courses.map((co) => {
            const s = stats(co)
            return (
              <Card key={co.id} onClick={() => setSel(co)}>
                <div className="flex items-start gap-3">
                  <Cover hue={co.coverHue} className="size-14 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold leading-snug">{co.title}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Pill tone={COURSE_STATUS[co.status].tone} dot>{COURSE_STATUS[co.status].label}</Pill>
                      <DeliveryPill d={co.delivery} />
                      {s.pending > 0 && <Pill tone="warn">{s.pending} a liberar</Pill>}
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[12.5px] text-muted tnum">
                      <span>{s.total} matriculados</span><span>{s.pct}% concluíram</span>
                    </div>
                    <Progress value={s.pct} tone="ok" className="mt-1.5" />
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      </Section>

      <Banner tone="info" icon={<Info size={19} />} title="Autoria e permissões">
        Autores e instrutores recebem autorizações específicas por curso. Ser treinador ou árbitro, por si só, não permite publicar conteúdo nem consultar os resultados de todos os alunos.
      </Banner>

      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel?.title ?? ''} description="Relatório de matrícula, progresso e resultados"
        footer={sel && (
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" size="sm" icon={<Eye size={15} />} onClick={() => { const id = sel.id; setSel(null); go({ name: 'curso', id }) }}>Ver</Button>
            <Button variant="secondary" size="sm" icon={<Pencil size={15} />} onClick={() => { const id = sel.id; setSel(null); go({ name: 'editar-curso', id }) }}>Editar</Button>
            <Button size="sm" icon={<UserPlus size={15} />} disabled={sel.status !== 'publicado'} onClick={() => { setEnrollFor(sel); setSel(null); setQ('') }}>Matricular</Button>
          </div>
        )}>
        {sel && (() => {
          const s = stats(sel)
          const list = ens.filter((e) => e.courseId === sel.id && e.status !== 'cancelada')
          return (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <Stat label="Matriculados" value={s.total} />
                <Stat label="Em andamento" value={s.active} />
                <Stat label="Concluídos" value={s.done} tone="ok" />
                <Stat label="Média de nota" value={s.avg != null ? `${s.avg}%` : '—'} sub={`${s.certs} certificados`} />
              </div>
              {list.length > 0 && (
                <List>
                  {list.map((e) => {
                    const lessons = sel.modules.flatMap((m) => m.lessons).length
                    const best = e.attempts.length ? Math.max(...e.attempts.map((a) => a.score)) : null
                    return (
                      <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="min-w-0 flex-1"><PersonInline id={e.personId} sub={e.status === 'solicitada' ? 'Aguardando liberação' : `${lessons ? Math.round((e.completedLessonIds.length / lessons) * 100) : 0}% das aulas${best != null ? ` · nota ${best}%` : ''}`} /></div>
                        <Pill tone={e.status === 'concluida' ? 'ok' : e.status === 'solicitada' ? 'warn' : 'primary'}>{e.status === 'concluida' ? 'Concluiu' : e.status === 'solicitada' ? 'Solicitada' : 'Ativa'}</Pill>
                      </div>
                    )
                  })}
                </List>
              )}
            </>
          )
        })()}
      </Sheet>

      <Sheet open={!!enrollFor} onClose={() => setEnrollFor(null)} title="Matricular usuário" description={enrollFor?.title}>
        <Search value={q} onChange={setQ} placeholder="Buscar por nome ou matrícula CBLP" />
        <List>
          {people.slice(0, 12).map((p) => {
            const already = ens.some((e) => e.courseId === enrollFor?.id && e.personId === p.id && e.status !== 'cancelada')
            return (
              <Row key={p.id} leading={<PersonInline id={p.id} />} title="" chevron={false}
                trailing={already ? <Pill tone="ok">Matriculado</Pill> : <Button size="sm" onClick={() => { enroll(enrollFor!.id, p.id); toast(`${p.name.split(' ')[0]} matriculado`) }}>Matricular</Button>} />
            )
          })}
        </List>
      </Sheet>
    </Screen>
  )
}
