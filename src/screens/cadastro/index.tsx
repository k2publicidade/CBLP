import { useMemo, useState } from 'react'
import { FileText, Inbox, Dumbbell, GraduationCap, CalendarClock, Trophy, UserPlus } from 'lucide-react'
import { useCtx, useGo } from '../../nav'
import { myDemands, scopeInstitutionIds, wardsOf } from '../../data/permissions'
import { DEMAND_STATUS } from '../../data/labels'
import type { ProfileId } from '../../data/types'
import { Empty, List, Row, Screen, Segmented } from '../../ui'
import { DocPill, DemandPill, personName } from '../../ui/domain'
import { date, daysUntil, cx, dueLabel, relDate } from '../../data/util'
import { useLinkRequests } from './Vinculos'

export { Carteirinha, Verificar } from './Carteirinha'
export { MeuCadastro } from './MeuCadastro'
export { KIND_LABEL, VinculoCard, Vinculos, NovoVinculo } from './Vinculos'
export { DocRow, DocSheet, Documentos } from './Documentos'
export { MinhaInstituicao, Representacao, POWER } from './Instituicao'
export { Termo } from './Termos'
export { Aceites } from './Aceites'

// ---------------- Minhas atividades ----------------

type Activity = { id: string; icon: React.ReactNode; title: string; sub: string; due?: string; state: 'pendente' | 'andamento' | 'concluida'; go: () => void; pill?: React.ReactNode }

export function useActivities(): Activity[] {
  const c = useCtx()
  const go = useGo()
  const requests = useLinkRequests()
  return useMemo(() => {
    const out: Activity[] = []
    const people = [c.userId, ...wardsOf(c)]
    myDemands(c).forEach((d) => {
      const needsMe = d.status === 'aguardando_complemento' && (d.recipientId === c.userId || d.authorId === c.userId || people.includes(d.recipientId ?? '') || people.includes(d.authorId))
      out.push({ id: d.id, icon: <Inbox size={18} />, title: d.subject, sub: `${d.protocol} · ${DEMAND_STATUS[d.status].label}`, due: d.status === 'concluida' || d.status === 'cancelada' ? undefined : d.dueAt, state: needsMe ? 'pendente' : d.status === 'concluida' || d.status === 'cancelada' ? 'concluida' : 'andamento', go: () => go({ name: 'demanda', id: d.id }), pill: <DemandPill s={d.status} /> })
    })
    c.db.documents.filter((d) => d.ownerKind === 'pessoa' && people.includes(d.ownerId)).forEach((d) => {
      const expiring = d.validUntil && daysUntil(d.validUntil) <= 30
      if (d.status === 'pendente' || d.status === 'rejeitado' || d.status === 'vencido' || expiring) out.push({ id: d.id, icon: <FileText size={18} />, title: d.status === 'pendente' ? `Enviar: ${d.type}` : d.status === 'vencido' || (d.validUntil && daysUntil(d.validUntil) < 0) ? `Renovar: ${d.type}` : d.status === 'rejeitado' ? `Reenviar: ${d.type}` : `Renovar em breve: ${d.type}`, sub: d.ownerId === c.userId ? 'Seu documento' : `Documento de ${personName(d.ownerId)}`, due: d.validUntil, state: 'pendente', go: () => go({ name: 'documentos' }), pill: <DocPill s={d.status} /> })
      else if (d.status === 'em_analise') out.push({ id: d.id, icon: <FileText size={18} />, title: d.type, sub: 'Em análise pela CBLP', state: 'andamento', go: () => go({ name: 'documentos' }), pill: <DocPill s={d.status} /> })
    })
    requests.forEach((r) => out.push({ id: r.id, icon: <UserPlus size={18} />, title: `Responder a ${personName(r.from)}`, sub: `${r.as} pediu para acompanhar ${r.subject === c.userId ? 'você' : personName(r.subject)}`, state: 'pendente', go: () => go({ name: 'vinculos' }) }))
    const today = new Date().toISOString().slice(0, 10)
    c.db.plans.filter((p) => p.status === 'publicado' && p.athleteIds.includes(c.userId)).forEach((plan) => {
      c.db.sessions.filter((s) => s.planId === plan.id && s.date >= relDate(-3) && s.date <= relDate(3)).forEach((s) => {
        const ex = c.db.executions.find((e) => e.sessionId === s.id && e.athleteId === c.userId)
        out.push({ id: s.id, icon: <Dumbbell size={18} />, title: s.title, sub: `Treino · ${date(s.date)}`, due: s.date, state: ex ? 'concluida' : s.date <= today ? 'pendente' : 'andamento', go: () => go({ name: 'sessao', id: s.id }) })
      })
    })
    c.db.enrollments.filter((e) => people.includes(e.personId)).forEach((e) => {
      const course = c.db.courses.find((k) => k.id === e.courseId)
      if (!course) return
      out.push({ id: e.id, icon: <GraduationCap size={18} />, title: course.title, sub: e.status === 'solicitada' ? 'Matrícula aguardando liberação' : e.status === 'concluida' ? 'Curso concluído' : `${e.completedLessonIds.length} aula(s) concluída(s)`, state: e.status === 'concluida' ? 'concluida' : 'andamento', go: () => go({ name: 'curso', id: e.courseId }) })
    })
    c.db.competitions.filter((k) => k.status === 'aberta').forEach((k) => {
      const mine = c.db.entries.filter((e) => e.competitionId === k.id && people.includes(e.personId) && e.status !== 'recusada')
      mine.forEach((e) => out.push({ id: e.id, icon: <Trophy size={18} />, title: k.name, sub: `${e.status === 'inscrita' ? (e.called ? 'Convocação confirmada' : 'Inscrição confirmada') : 'Inscrição aguarda a entidade'} · ${date(k.start)}`, state: 'andamento', go: () => go({ name: 'competicao', id: k.id }) }))
      if (k.referees.some((r) => r.personId === c.userId)) out.push({ id: `ref-${k.id}`, icon: <Trophy size={18} />, title: `Arbitragem: ${k.name}`, sub: `Você está na escala · ${date(k.start)}`, state: 'andamento', go: () => go({ name: 'competicao', id: k.id }) })
    })
    return out.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  }, [c.db, c.userId, c.actingInstitutionId])
}

export function MinhasAtividades() {
  const acts = useActivities()
  const [tab, setTab] = useState<Activity['state']>('pendente')
  const list = acts.filter((a) => a.state === tab)
  return (
    <Screen title="Minhas atividades" back layout="narrow" subtitle="Solicitações, documentos, treinos e cursos em um só lugar.">
      <Segmented value={tab} onChange={setTab} options={[{ value: 'pendente', label: `Pendentes ${acts.filter((a) => a.state === 'pendente').length}` }, { value: 'andamento', label: 'Em andamento' }, { value: 'concluida', label: 'Concluídas' }]} />
      {list.length ? (
        <List>{list.map((a) => {
          const due = a.due && a.state !== 'concluida' ? dueLabel(a.due) : null
          return <Row key={a.id} icon={a.icon} title={a.title} subtitle={a.sub} onClick={a.go} meta={<>{a.pill}{due && <span className={cx('text-[12px] font-semibold', due.tone === 'danger' ? 'text-danger' : due.tone === 'warn' ? 'text-warn' : 'text-muted')}>{due.text}</span>}</>} />
        })}</List>
      ) : <Empty icon={<CalendarClock />} title={tab === 'pendente' ? 'Nada pendente' : 'Nada por aqui'} text={tab === 'pendente' ? 'Quando algo depender de você, aparece aqui com o prazo.' : undefined} />}
    </Screen>
  )
}

export type { ProfileId }
export { scopeInstitutionIds }
