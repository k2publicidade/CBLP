import { useMemo, useState } from 'react'
import { Plus, Inbox, Send, Users, Briefcase, PauseCircle, Building2, ChevronRight } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { SETOR, canViewDemand, demandSector, inSector, isGestor, isStaff, myDemands, sectorOf } from '../../data/permissions'
import type { Demand, DemandStatus } from '../../data/types'
import { Screen, Section, Button, Chips, Segmented, Search, Empty, Banner, Pill, Progress, Card, Grid, Select, Table } from '../../ui'
import { useDesktop } from '../../ui/useDesktop'
import { DemandPill, PriorityPill, instName, personName } from '../../ui/domain'
import { ago, cx, dueLabel, normalize } from '../../data/util'

const OPEN: DemandStatus[] = ['aberta', 'triagem', 'atendimento', 'aguardando_complemento', 'aguardando_decisao']
const isOpen = (d: Demand) => OPEN.includes(d.status)

export function DemandCard({ d, showPerson }: { d: Demand; showPerson?: boolean }) {
  const go = useGo()
  const sectors = useApp((s) => s.db.sectors)
  const due = dueLabel(d.dueAt)
  const overdue = isOpen(d) && due.tone === 'danger'
  const who = d.flow === 'gestao' && d.recipientId ? `Para ${personName(d.recipientId)}` : d.actingInstitutionId ? `${instName(d.actingInstitutionId)} · ${personName(d.authorId)}` : personName(d.authorId)
  return (
    <button onClick={() => go({ name: 'demanda', id: d.id })}
      className={cx('flex w-full flex-col gap-2 rounded-2xl border bg-surface p-4 text-left transition active:scale-[.99] hover:border-primary/40', overdue ? 'border-danger/50' : 'border-line')}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] text-muted">{d.protocol}</span>
        <span className="text-[12px] text-muted">{ago(d.updatedAt)}</span>
      </div>
      <div className="text-[15.5px] font-semibold leading-snug">{d.subject}</div>
      {showPerson && <div className="text-[13px] text-muted">{who}{d.sectorId ? ` · ${sectors.find((s) => s.id === d.sectorId)?.name}` : ''}{d.assigneeId ? ` · resp. ${personName(d.assigneeId).split(' ')[0]}` : ''}</div>}
      <div className="flex flex-wrap items-center gap-1.5">
        <DemandPill s={d.status} />
        <PriorityPill p={d.priority} />
        {d.flow === 'interno' && <Pill tone="neutral">Interna</Pill>}
        {isOpen(d) && (d.slaPaused
          ? <Pill tone="neutral"><PauseCircle size={12} />Prazo suspenso</Pill>
          : <Pill tone={due.tone === 'neutral' ? 'neutral' : due.tone}>{due.text}</Pill>)}
      </div>
    </button>
  )
}

/** Pedido a vários destinatários: um cartão agrupado com progresso individual. */
function GroupCard({ parent, children }: { parent: Demand; children: Demand[] }) {
  const go = useGo()
  const done = children.filter((c) => c.status === 'concluida').length
  return (
    <Card pad={false} className="overflow-hidden">
      <button onClick={() => go({ name: 'demanda', id: parent.id })} className="flex w-full flex-col gap-2 p-4 text-left hover:bg-surface-2/50">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[12px] text-muted">{parent.protocol}</span>
          <Pill tone="primary"><Users size={12} />{children.length} destinatários</Pill>
        </div>
        <div className="text-[15.5px] font-semibold leading-snug">{parent.subject}</div>
        <div className="flex items-center gap-3">
          <Progress value={(done / Math.max(1, children.length)) * 100} tone="ok" className="flex-1" />
          <span className="shrink-0 text-[12.5px] font-semibold tnum text-muted">{done}/{children.length} concluídos</span>
        </div>
      </button>
      <div className="divide-y divide-line border-t border-line">
        {children.map((c) => (
          <button key={c.id} onClick={() => go({ name: 'demanda', id: c.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2/50">
            <span className="min-w-0 flex-1 truncate text-[14px]">{personName(c.recipientId)}</span>
            <DemandPill s={c.status} />
            <ChevronRight size={16} className="text-muted" />
          </button>
        ))}
      </div>
    </Card>
  )
}

type StaffTab = 'fila' | 'comigo' | 'setor' | 'todas'
type UserTab = 'minhas' | 'pedidos'
type StatusFilter = 'abertas' | 'complemento' | 'encerradas' | 'todas'

export function Demandas({ tab }: { tab?: string }) {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  const staff = isStaff(c)
  const [q, setQ] = useState('')
  const [staffTab, setStaffTab] = useState<StaffTab>((tab as StaffTab) ?? 'fila')
  const [userTab, setUserTab] = useState<UserTab>(tab === 'pedidos' ? 'pedidos' : 'minhas')
  const [status, setStatus] = useState<StatusFilter>('abertas')
  const mySector = sectorOf(c)
  const [setor, setSetor] = useState('')
  const national = isGestor(c) || inSector(c, SETOR.presidencia)
  const sectorName = c.db.sectors.find((s) => s.id === mySector)?.name

  const search = (list: Demand[]) => {
    const n = normalize(q.trim())
    return n ? list.filter((d) => normalize(`${d.protocol} ${d.subject}`).includes(n)) : list
  }

  const staffLists = useMemo(() => {
    const all = c.db.demands.filter((d) => !d.parentId && canViewDemand(c, d))
    return {
      fila: all.filter((d) => (d.status === 'aberta' || d.status === 'triagem') && !d.assigneeId && d.flow !== 'gestao'),
      comigo: all.filter((d) => d.assigneeId === c.userId && isOpen(d)),
      setor: all.filter((d) => !!mySector && d.sectorId === mySector && isOpen(d)),
      todas: all,
    }
  }, [c, mySector])

  const userLists = useMemo(() => {
    const mine = myDemands(c)
    return {
      minhas: mine.filter((d) => d.flow === 'atendimento'),
      pedidos: mine.filter((d) => d.flow === 'gestao' && d.recipientId),
    }
  }, [c])

  const filterStatus = (list: Demand[]) => list.filter((d) =>
    status === 'todas' ? true : status === 'abertas' ? isOpen(d) : status === 'complemento' ? d.status === 'aguardando_complemento' : !isOpen(d))

  const byUrgency = (a: Demand, b: Demand) => {
    const ao = isOpen(a) ? 0 : 1, bo = isOpen(b) ? 0 : 1
    if (ao !== bo) return ao - bo
    return ao === 0 ? a.dueAt.localeCompare(b.dueAt) : b.updatedAt.localeCompare(a.updatedAt)
  }

  const childrenOf = (id: string) => c.db.demands.filter((d) => d.parentId === id)

  const newBtn = (
    <Button size={desktop ? 'md' : 'sm'} icon={<Plus size={16} />} onClick={() => go({ name: 'nova-demanda', flow: 'atendimento' })}>{desktop ? 'Nova solicitação' : 'Nova'}</Button>
  )

  if (staff) {
    const list = search(staffLists[staffTab]).filter((d) => !setor || demandSector(d) === setor).sort(byUrgency)
    const overdue = staffLists.todas.filter((d) => isOpen(d) && !d.slaPaused && dueLabel(d.dueAt).tone === 'danger').length
    return (
      <Screen title="Demandas" subtitle={sectorName ? `${sectorName}${national ? ' · todos os setores' : ''}` : 'Gestão · todos os setores'} actions={desktop ? <>
        <Button variant="secondary" icon={<Briefcase size={17} />} onClick={() => go({ name: 'nova-demanda', flow: 'interno' })}>Atividade interna</Button>
        <Button variant="secondary" icon={<Send size={17} />} onClick={() => go({ name: 'nova-demanda', flow: 'gestao' })}>Pedir a usuários</Button>
        <Button icon={<Plus size={18} />} onClick={() => go({ name: 'nova-demanda', flow: 'atendimento' })}>Nova solicitação</Button>
      </> : undefined}>
        {!desktop && <div className="grid grid-cols-3 gap-2">
          <button onClick={() => go({ name: 'nova-demanda', flow: 'atendimento' })} className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-3 text-left text-[13px] font-semibold hover:border-primary/40"><Inbox size={18} className="text-primary" />Nova solicitação</button>
          <button onClick={() => go({ name: 'nova-demanda', flow: 'gestao' })} className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-3 text-left text-[13px] font-semibold hover:border-primary/40"><Send size={18} className="text-primary" />Pedir a usuários</button>
          <button onClick={() => go({ name: 'nova-demanda', flow: 'interno' })} className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-3 text-left text-[13px] font-semibold hover:border-primary/40"><Briefcase size={18} className="text-primary" />Atividade interna</button>
        </div>}
        {overdue > 0 && <Banner tone="danger" title={`${overdue} ${overdue === 1 ? 'demanda vencida' : 'demandas vencidas'}`}>Ordenadas pelo prazo: as vencidas aparecem primeiro.</Banner>}
        <Chips value={staffTab} onChange={setStaffTab} options={[
          { value: 'fila', label: 'Fila', count: staffLists.fila.length },
          { value: 'comigo', label: 'Comigo', count: staffLists.comigo.length },
          ...(mySector ? [{ value: 'setor' as const, label: 'Meu setor', count: staffLists.setor.length }] : []),
          { value: 'todas', label: 'Todas', count: staffLists.todas.length },
        ]} />
        <div className="flex flex-col gap-3 lg:flex-row [&>*]:lg:w-[340px]">
        <Search value={q} onChange={setQ} placeholder="Buscar por protocolo ou assunto" />
        {national && <Select aria-label="Setor" value={setor} onChange={(e) => setSetor(e.target.value)}><option value="">Todos os setores</option>{c.db.sectors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}
        </div>
        {desktop && list.length > 0 ? <Table label="Demandas" rows={list} rowKey={(d) => d.id} onRow={(d) => go({ name: 'demanda', id: d.id })} columns={[
          { head: 'Assunto', className: 'w-[32%] min-w-[240px]', cell: (d) => <><div className="font-semibold leading-snug">{d.subject}</div><div className="font-mono text-[12px] text-muted">{d.protocol}{d.flow === 'interno' ? ' · interna' : ''}</div></> },
          { head: 'Quem', cell: (d) => { const kids = d.flow === 'gestao' ? childrenOf(d.id) : []; return kids.length ? <span className="flex items-center gap-1.5 whitespace-nowrap"><Users size={15} className="text-muted" />{kids.length} pessoas · {kids.filter((x) => x.status === 'concluida').length} concluídas</span> : <><div>{personName(d.recipientId ?? d.authorId)}</div>{d.actingInstitutionId && <div className="text-[12.5px] text-muted">{instName(d.actingInstitutionId)}</div>}</> } },
          { head: 'Setor e responsável', cell: (d) => <><div>{c.db.sectors.find((x) => x.id === d.sectorId)?.name ?? <span className="text-muted">Aguardando triagem</span>}</div>{d.assigneeId && <div className="text-[12.5px] text-muted">{personName(d.assigneeId)}</div>}</> },
          { head: 'Prioridade', cell: (d) => (d.priority === 'normal' ? <span className="text-[13px] text-muted">Normal</span> : <PriorityPill p={d.priority} />) },
          { head: 'Situação', cell: (d) => <DemandPill s={d.status} /> },
          { head: 'Prazo', cell: (d) => { const due = dueLabel(d.dueAt); return !isOpen(d) ? <span className="text-muted">—</span> : d.slaPaused ? <span className="text-muted">Suspenso</span> : <span className={cx('whitespace-nowrap font-semibold', due.tone === 'danger' ? 'text-danger' : due.tone === 'warn' ? 'text-warn' : 'text-muted')}>{due.text}</span> } },
          { head: 'Atualizada', className: 'max-xl:hidden', cell: (d) => <span className="whitespace-nowrap text-[13px] text-muted">{ago(d.updatedAt)}</span> },
        ]} /> : <div className="flex flex-col gap-3">
          {list.length === 0 ? (
            <Empty icon={<Inbox size={22} />} title={staffTab === 'fila' ? 'Fila vazia' : 'Nada por aqui'} text={staffTab === 'fila' ? 'Nenhuma solicitação aguardando triagem.' : 'Nenhuma demanda corresponde a este filtro.'} />
          ) : list.map((d) => {
            const kids = d.flow === 'gestao' ? childrenOf(d.id) : []
            return kids.length > 0 ? <GroupCard key={d.id} parent={d} children={kids} /> : <DemandCard key={d.id} d={d} showPerson />
          })}
        </div>}
      </Screen>
    )
  }

  const acting = c.actingInstitutionId ? c.db.institutions.find((i) => i.id === c.actingInstitutionId) : undefined
  const base = userLists[userTab]
  const list = search(filterStatus(base)).sort(byUrgency)
  const pendingForMe = userLists.pedidos.filter((d) => d.status === 'aguardando_complemento').length
  const needComplement = userLists.minhas.filter((d) => d.status === 'aguardando_complemento').length
  const count = (f: StatusFilter) => base.filter((d) => f === 'todas' ? true : f === 'abertas' ? isOpen(d) : f === 'complemento' ? d.status === 'aguardando_complemento' : !isOpen(d)).length
  const hasWard = c.db.guardianships.some((g) => g.holderId === c.userId && g.kind === 'responsavel' && g.status === 'ativo')

  return (
    <Screen title="Demandas" subtitle={acting ? undefined : 'Suas solicitações e os pedidos da CBLP para você'} actions={newBtn}>
      {acting && (
        <Banner tone="info" icon={<Building2 size={19} />} title={`Atuando em nome de ${acting.shortName}`}>
          Você vê e abre solicitações da instituição. Cada ação fica registrada com seu nome.
        </Banner>
      )}
      {hasWard && !acting && <Banner tone="info" title="Inclui as demandas de quem você representa">Pedidos para o menor sob sua responsabilidade aparecem aqui também.</Banner>}
      <Segmented value={userTab} onChange={(v) => { setUserTab(v); setStatus('abertas') }} options={[
        { value: 'minhas', label: <span>Minhas solicitações{needComplement ? <span className="ml-1 text-danger">•</span> : null}</span> },
        { value: 'pedidos', label: <span>Pedidos para mim{pendingForMe ? <span className="ml-1 tnum text-danger">{pendingForMe}</span> : null}</span> },
      ]} />
      {userTab === 'pedidos' && pendingForMe > 0 && <Banner tone="warn" title={`${pendingForMe} ${pendingForMe === 1 ? 'pedido aguarda' : 'pedidos aguardam'} sua resposta`}>Responda pelo app até o prazo indicado.</Banner>}
      <Chips value={status} onChange={setStatus} options={[
        { value: 'abertas', label: 'Em andamento', count: count('abertas') },
        { value: 'complemento', label: 'Aguardando você', count: count('complemento') },
        { value: 'encerradas', label: 'Encerradas', count: count('encerradas') },
        { value: 'todas', label: 'Todas', count: count('todas') },
      ]} />
      <div className="lg:w-[420px]"><Search value={q} onChange={setQ} placeholder="Buscar por protocolo ou assunto" /></div>
      <Section>
        <div>
          {list.length === 0 ? (
            userTab === 'minhas'
              ? <Empty icon={<Inbox size={22} />} title="Nenhuma solicitação aqui" text="Peça declarações, transferências, inscrições ou tire dúvidas com a equipe da CBLP." action={<Button icon={<Plus size={16} />} onClick={() => go({ name: 'nova-demanda', flow: 'atendimento' })}>Nova solicitação</Button>} />
              : <Empty icon={<Send size={22} />} title="Nenhum pedido para você" text="Quando a CBLP ou sua federação pedir um documento ou informação, ele aparece aqui." />
          ) : <Grid>{list.map((d) => <DemandCard key={d.id} d={d} showPerson={!!acting || hasWard} />)}</Grid>}
        </div>
      </Section>
    </Screen>
  )
}

