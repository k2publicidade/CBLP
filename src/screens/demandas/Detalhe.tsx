import { useDesktop } from '../../ui/useDesktop'
import { useEffect, useMemo, useState } from 'react'
import {
  MoreHorizontal, Paperclip, Send, Lock, PauseCircle, Building2, FileText, ArrowRightLeft, UserCheck, CircleHelp,
  CheckCircle2, XCircle, RotateCcw, Gavel, Eye, MessageSquare, Flag, ShieldAlert, Users, X,
} from 'lucide-react'
import { useApp } from '../../data/store'
import { API_URL } from '../../data/backend'
import { useCtx, useGo } from '../../nav'
import { canSeeInternalNotes, canViewDemand, canWorkDemand, has, isStaff } from '../../data/permissions'
import { DEMAND_FLOW, DEMAND_STATUS } from '../../data/labels'
import type { Demand, DemandEvent, DemandStatus, Priority } from '../../data/types'
import {
  Screen, Section, Button, IconButton, Sheet, ConfirmSheet, Field, Select, Segmented, Textarea, FilePick, Banner, Empty, KV,
  Timeline, Row, List, Pill, Progress, Avatar,
} from '../../ui'
import { DemandPill, PriorityPill, personName, instName } from '../../ui/domain'
import { bytes, cx, dateTime, dueLabel, time, ago, date } from '../../data/util'

const OPEN: DemandStatus[] = ['aberta', 'triagem', 'atendimento', 'aguardando_complemento', 'aguardando_decisao']
const STEPS: DemandStatus[] = ['aberta', 'triagem', 'atendimento', 'concluida']

function StatusTrack({ d }: { d: Demand }) {
  const idx = d.status === 'aguardando_complemento' || d.status === 'aguardando_decisao' ? 2 : d.status === 'cancelada' ? 3 : STEPS.indexOf(d.status)
  const waiting = d.status === 'aguardando_complemento' || d.status === 'aguardando_decisao'
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center">
        {STEPS.map((s, i) => (
          <div key={s} className={cx('flex items-center', i < STEPS.length - 1 && 'flex-1')}>
            <span className={cx('grid size-6 shrink-0 place-items-center rounded-full border-2 text-[11px] font-bold',
              i < idx ? 'border-ok bg-ok text-white' : i === idx ? (d.status === 'cancelada' ? 'border-muted bg-muted text-bg' : waiting ? 'border-warn bg-warn text-white' : 'border-primary bg-primary text-primary-ink') : 'border-line bg-surface text-muted')}>
              {i < idx ? '✓' : i + 1}
            </span>
            {i < STEPS.length - 1 && <span className={cx('mx-1 h-0.5 flex-1 rounded', i < idx ? 'bg-ok' : 'bg-line')} />}
          </div>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-4 text-[11px] font-medium text-muted">
        <span>Aberta</span><span className="text-center">Triagem</span><span className="text-center">Atendimento</span><span className="text-right">{d.status === 'cancelada' ? 'Cancelada' : 'Concluída'}</span>
      </div>
      <div className="mt-3 flex items-start gap-2 border-t border-line pt-3">
        <DemandPill s={d.status} />
        <span className="text-[13px] leading-snug text-muted">{DEMAND_STATUS[d.status].hint}</span>
      </div>
    </div>
  )
}

function Bubble({ e, mine }: { e: DemandEvent; mine: boolean }) {
  const author = useApp((s) => s.db.people.find((p) => p.id === e.by))
  const internal = e.visibility === 'interna'
  return (
    <div className={cx('flex gap-2', mine && 'flex-row-reverse')}>
      <Avatar name={author?.name ?? '?'} hue={author?.avatarHue} photo={author?.photo} size={30} />
      <div className={cx('flex max-w-[82%] flex-col', mine && 'items-end')}>
        <div className="mb-0.5 text-[12px] text-muted">{mine ? 'Você' : author?.name} · {date(e.at) === date(new Date().toISOString()) ? time(e.at) : dateTime(e.at)}</div>
        <div className={cx('rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-snug [overflow-wrap:anywhere]',
          internal ? 'border border-dashed border-warn/60 bg-warn-soft' : mine ? 'rounded-tr-md bg-primary text-primary-ink' : 'rounded-tl-md border border-line bg-surface')}>
          {internal && <div className="mb-1 flex items-center gap-1 text-[12.5px] font-semibold text-warn"><Lock size={12} />Nota interna</div>}
          {e.text && <p className="whitespace-pre-wrap">{e.text}</p>}
          {e.attachment && (
            <div className={cx('mt-1 flex items-center gap-2 rounded-xl px-2.5 py-2', mine && !internal ? 'bg-white/15' : 'bg-surface-2')}>
              <FileText size={18} className="shrink-0" />
              <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium">{e.attachment.fileName}</span><span className={cx('block text-[11.5px]', mine && !internal ? 'opacity-80' : 'text-muted')}>{bytes(e.attachment.size)}</span></span>
              {e.attachment.docId?.startsWith('f_') && <a className="shrink-0 text-[12.5px] font-semibold underline" href={`${API_URL}/api/files/${e.attachment.docId}`} target="_blank" rel="noreferrer">Abrir</a>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const EVENT_LABEL: Record<DemandEvent['kind'], string> = {
  criada: 'Protocolo aberto', mensagem: 'Mensagem', nota: 'Nota interna', status: 'Situação alterada', atribuicao: 'Triagem e atribuição',
  encaminhamento: 'Encaminhamento', anexo: 'Anexo enviado', leitura: 'Leitura confirmada', sistema: 'Sistema',
}
const EVENT_ICON: Partial<Record<DemandEvent['kind'], JSX.Element>> = {
  criada: <Flag size={12} />, mensagem: <MessageSquare size={12} />, nota: <Lock size={12} />, atribuicao: <UserCheck size={12} />,
  encaminhamento: <ArrowRightLeft size={12} />, anexo: <Paperclip size={12} />, leitura: <Eye size={12} />,
}

type Action = null | 'menu' | 'assign' | 'complement' | 'forward' | 'conclude' | 'cancel' | 'reopen' | 'decide' | 'attach'

export function DemandaDetalhe({ id }: { id: string }) {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  const d = c.db.demands.find((x) => x.id === id)
  const s = useApp()
  const staff = isStaff(c)
  const gestor = has(c, 1)
  const notesAllowed = canSeeInternalNotes(c)
  const [tab, setTab] = useState<'mensagens' | 'notas' | 'historico'>('mensagens')
  const [action, setAction] = useState<Action>(null)
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'publica' | 'interna'>('publica')
  const [file, setFile] = useState<{ name: string; size: number; fileId?: string } | null>(null)
  const [pendingFile, setPendingFile] = useState<{ name: string; size: number; fileId?: string } | null>(null)

  // Triagem
  const [sectorId, setSectorId] = useState(d?.sectorId ?? c.db.demandTypes.find((t) => t.id === d?.type)?.sectorId ?? 's_sec')
  const [assigneeId, setAssigneeId] = useState(d?.assigneeId ?? '')
  const [priority, setPriority] = useState<Priority>(d?.priority ?? 'normal')
  // Encaminhamento / decisão
  const gestores = c.db.grants.filter((g) => g.status === 'ativo' && g.profile === 1).map((g) => g.personId)
  const [forwardTo, setForwardTo] = useState(gestores[0] ?? '')
  const [forwardNote, setForwardNote] = useState('')
  const [decision, setDecision] = useState('')

  useEffect(() => {
    if (d && d.recipientId === c.userId) s.markDemandRead(d.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const children = useMemo(() => c.db.demands.filter((x) => x.parentId === id), [c.db.demands, id])

  if (!d || !canViewDemand(c, d)) {
    return (
      <Screen title="Demanda" back>
        <Empty icon={<ShieldAlert size={22} />} title="Sem acesso a esta demanda" text="Ela não existe ou não está no âmbito do seu perfil e vínculo atuais." />
      </Screen>
    )
  }

  const isAuthor = d.authorId === c.userId
  const isRecipient = d.recipientId === c.userId
  const open = OPEN.includes(d.status)
  const due = dueLabel(d.dueAt)
  const type = c.db.demandTypes.find((t) => t.id === d.type)
  const sector = c.db.sectors.find((x) => x.id === d.sectorId)
  const isParent = children.length > 0
  const parent = d.parentId ? c.db.demands.find((x) => x.id === d.parentId) : undefined
  const waitingOnMe = d.status === 'aguardando_complemento' && (isAuthor || isRecipient) && !staff
  // Quem é da equipe mas não executa esta demanda só consulta (Presidência, outros setores).
  const works = canWorkDemand(c, d)

  const visibleEvents = d.events.filter((e) => e.visibility === 'publica' || notesAllowed)
  const messages = visibleEvents.filter((e) => (e.kind === 'mensagem' || (e.kind === 'anexo')) && e.visibility === 'publica')
  const notes = visibleEvents.filter((e) => e.visibility === 'interna' && (e.kind === 'nota' || e.kind === 'mensagem' || e.kind === 'anexo'))
  const lastComplementAsk = [...d.events].reverse().find((e) => e.to === 'aguardando_complemento' && e.visibility === 'publica')

  const send = () => {
    const body = text.trim()
    if (!body && !file) return
    const vis = staff ? mode : 'publica'
    if (file) s.addDemandEvent(d.id, { kind: 'anexo', text: body || undefined, visibility: vis, attachment: { fileName: file.name, size: file.size, docId: file.fileId } })
    else s.addDemandEvent(d.id, { kind: vis === 'interna' ? 'nota' : 'mensagem', text: body, visibility: vis })
    if (waitingOnMe) {
      s.changeDemandStatus(d.id, 'atendimento', isRecipient ? 'Resposta enviada pelo destinatário.' : 'Complemento enviado pelo solicitante.')
      s.toast('Resposta enviada. O prazo voltou a contar.')
    } else s.toast(vis === 'interna' ? 'Nota interna registrada' : 'Mensagem enviada')
    setText(''); setFile(null)
    if (vis === 'interna') setTab('notas')
    else setTab('mensagens')
  }

  const staffActions = [
    open && { key: 'assign', icon: <UserCheck size={18} />, label: d.assigneeId ? 'Reatribuir' : 'Fazer triagem e atribuir', sub: 'Setor, responsável e prioridade' },
    open && d.status !== 'aguardando_complemento' && { key: 'complement', icon: <CircleHelp size={18} />, label: 'Solicitar complemento', sub: 'Suspende o prazo até a resposta' },
    open && d.status !== 'aguardando_decisao' && { key: 'forward', icon: <ArrowRightLeft size={18} />, label: 'Encaminhar ao gestor', sub: 'Para quem tem competência de decidir' },
    open && gestor && d.status === 'aguardando_decisao' && { key: 'decide', icon: <Gavel size={18} />, label: 'Decidir', sub: 'Aprovar ou indeferir com justificativa' },
    open && { key: 'conclude', icon: <CheckCircle2 size={18} />, label: 'Concluir', sub: 'Registrar o resultado' },
    open && { key: 'cancel', icon: <XCircle size={18} />, label: 'Cancelar', sub: 'Exige justificativa', danger: true },
    !open && { key: 'reopen', icon: <RotateCcw size={18} />, label: 'Reabrir', sub: 'Com motivo; o histórico é preservado' },
  ].filter(Boolean) as { key: Action; icon: JSX.Element; label: string; sub: string; danger?: boolean }[]

  const canCancelOwn = !staff && isAuthor && d.flow === 'atendimento' && open

  const footer = staff && !works ? (
    <p className="pc-wide text-center text-[13px] text-muted">Consulta. Quem executa é o setor {sector?.name ?? 'Secretaria'}{d.assigneeId ? `, com ${personName(d.assigneeId)}` : ''}.</p>
  ) : open || staff ? (
    <div className="pc-wide flex flex-col gap-2">
      {waitingOnMe && <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-warn"><CircleHelp size={14} />{isRecipient ? 'Envie sua resposta para concluir o pedido' : 'Envie o que foi pedido para retomar o atendimento'}</div>}
      {staff && open && (
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'publica', label: <span className="inline-flex items-center gap-1"><MessageSquare size={13} />Mensagem ao solicitante</span> }, { value: 'interna', label: <span className="inline-flex items-center gap-1"><Lock size={13} />Nota interna</span> }]} />
      )}
      {file && (
        <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px]">
          <FileText size={16} className="shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate">{file.name}</span>
          <button aria-label="Remover anexo" onClick={() => setFile(null)}><X size={16} className="text-muted" /></button>
        </div>
      )}
      {open ? (
        <div className="flex items-end gap-2">
          <IconButton label="Anexar arquivo" onClick={() => { setPendingFile(null); setAction('attach') }} className="shrink-0 border border-line"><Paperclip size={19} /></IconButton>
          <label htmlFor="dm-composer" className="sr-only">Escrever</label>
          <textarea id="dm-composer" value={text} onChange={(e) => setText(e.target.value)} rows={1}
            placeholder={mode === 'interna' && staff ? 'Nota visível só para a equipe…' : waitingOnMe ? 'Escreva sua resposta…' : 'Escreva uma mensagem…'}
            className={cx('max-h-32 min-h-11 flex-1 resize-none rounded-2xl border px-3.5 py-2.5 text-[15px] focus:outline-none focus:ring-3 focus:ring-primary/15', mode === 'interna' && staff ? 'border-warn/60 bg-warn-soft' : 'border-line bg-surface focus:border-primary')} />
          <button aria-label="Enviar" onClick={send} disabled={!text.trim() && !file} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-ink disabled:opacity-40"><Send size={18} /></button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <span className="flex-1 text-[13.5px] text-muted">Demanda encerrada em {d.closedAt ? date(d.closedAt) : '—'}.</span>
          <Button size="sm" variant="secondary" icon={<RotateCcw size={15} />} onClick={() => setAction('reopen')}>Reabrir</Button>
        </div>
      )}
    </div>
  ) : undefined

  return (
    <Screen title={d.subject} back eyebrow={DEMAND_FLOW[d.flow].label}
      actions={works && !desktop ? <IconButton label="Ações da demanda" onClick={() => setAction('menu')}><MoreHorizontal size={22} /></IconButton> : canCancelOwn ? <Button size="sm" variant="ghost" onClick={() => setAction('cancel')}>Cancelar</Button> : undefined}
      subtitle={
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[12.5px] text-ink">{d.protocol}</span>
          <span className="flex flex-wrap items-center gap-1.5">
            <DemandPill s={d.status} />
            <PriorityPill p={d.priority} />
            {open && (d.slaPaused ? <Pill tone="neutral"><PauseCircle size={12} />Prazo suspenso</Pill> : <Pill tone={due.tone === 'neutral' ? 'neutral' : due.tone}>{due.text}</Pill>)}
          </span>
        </div>
      }
      footerAt="bottom" footer={footer} aside={<>
      <KV items={[
        ['Solicitante', d.actingInstitutionId ? <span className="inline-flex items-center gap-1"><Building2 size={14} />{instName(d.actingInstitutionId)}<span className="font-normal text-muted"> · {personName(d.authorId)}</span></span> : personName(d.authorId)],
        ...(d.recipientId ? [['Destinatário', personName(d.recipientId)] as [string, string]] : []),
        ['Tipo', type?.name ?? '—'],
        ['Setor', sector?.name ?? 'Aguardando triagem'],
        ['Responsável', d.assigneeId ? personName(d.assigneeId) : '—'],
        ['Aberta em', dateTime(d.createdAt)],
        ['Prazo', d.slaPaused ? 'Suspenso aguardando complemento' : dateTime(d.dueAt)],
        ...(d.firstResponseAt ? [['Primeira resposta', ago(d.firstResponseAt)] as [string, string]] : []),
      ]} />
      {desktop && works && staffActions.length > 0 && <Section title="Ações"><List>{staffActions.map((a) => <Row key={a.key} icon={a.icon} title={a.label} subtitle={a.sub} danger={a.danger} onClick={() => setAction(a.key)} />)}</List></Section>}
      </>}>

      {waitingOnMe && lastComplementAsk?.text && (
        <Banner tone="warn" title={isRecipient ? 'O que foi pedido' : 'O que falta'}>{lastComplementAsk.text}</Banner>
      )}
      {d.flow === 'gestao' && isRecipient && d.status === 'aguardando_complemento' && !lastComplementAsk && (
        <Banner tone="warn" title="Pedido para você">{d.description}</Banner>
      )}
      {parent && staff && (
        <Row icon={<Users size={18} />} title="Parte de um pedido a vários destinatários" subtitle={parent.protocol} onClick={() => go({ name: 'demanda', id: parent.id })} />
      )}

      <StatusTrack d={d} />

      <Section title="Descrição">
        <p className="whitespace-pre-wrap rounded-2xl border border-line bg-surface p-4 text-[14.5px] leading-relaxed">{d.description}</p>
      </Section>

      {isParent && (
        <Section title="Destinatários" hint="Cada pessoa tem acompanhamento próprio. Concluir uma não conclui as outras.">
          <div className="flex items-center gap-3">
            <Progress value={(children.filter((x) => x.status === 'concluida').length / children.length) * 100} tone="ok" className="flex-1" />
            <span className="text-[12.5px] font-semibold tnum text-muted">{children.filter((x) => x.status === 'concluida').length}/{children.length} concluídos</span>
          </div>
          <List>
            {children.map((k) => {
              const read = k.events.some((e) => e.kind === 'leitura')
              return (
                <Row key={k.id} leading={<Avatar name={personName(k.recipientId)} hue={c.db.people.find((p) => p.id === k.recipientId)?.avatarHue} size={34} />}
                  title={personName(k.recipientId)} subtitle={<span className="font-mono text-[11.5px]">{k.protocol}</span>}
                  meta={<><DemandPill s={k.status} />{read && k.status !== 'concluida' && <Pill tone="neutral"><Eye size={12} />Lido</Pill>}</>}
                  onClick={() => go({ name: 'demanda', id: k.id })} />
              )
            })}
          </List>
        </Section>
      )}

      {!isParent && (
        <Section>
          <Segmented value={tab} onChange={setTab} options={[
            { value: 'mensagens', label: `Mensagens${messages.length ? ` (${messages.length})` : ''}` },
            ...(notesAllowed ? [{ value: 'notas' as const, label: `Notas internas${notes.length ? ` (${notes.length})` : ''}` }] : []),
            { value: 'historico', label: 'Histórico' },
          ]} />

          {tab === 'mensagens' && (
            messages.length === 0
              ? <Empty icon={<MessageSquare size={22} />} title="Nenhuma mensagem ainda" text={staff ? 'Escreva abaixo para falar com o solicitante.' : 'A equipe responde por aqui. Você recebe um aviso a cada resposta.'} />
              : <div className="flex flex-col gap-4">{messages.map((e) => <Bubble key={e.id} e={e} mine={e.by === c.userId} />)}</div>
          )}

          {tab === 'notas' && notesAllowed && (
            <div className="flex flex-col gap-3">
              <Banner tone="warn" icon={<Lock size={18} />} title="Visível só para a equipe interna">Notas e anexos daqui não aparecem para o solicitante, inclusive quando a demanda muda de setor.</Banner>
              {notes.length === 0 ? <Empty icon={<Lock size={22} />} title="Sem notas internas" /> : notes.map((e) => <Bubble key={e.id} e={e} mine={e.by === c.userId} />)}
            </div>
          )}

          {tab === 'historico' && (
            <Timeline items={[...visibleEvents].reverse().map((e) => ({
              id: e.id,
              icon: EVENT_ICON[e.kind],
              tone: e.visibility === 'interna' ? 'internal' as const : e.kind === 'status' || e.kind === 'criada' ? 'accent' as const : 'default' as const,
              title: <span>{EVENT_LABEL[e.kind]}{e.from && e.to && e.from !== e.to ? <span className="font-normal text-muted"> · {DEMAND_STATUS[e.from].label} → {DEMAND_STATUS[e.to].label}</span> : null}</span>,
              text: e.text ?? e.attachment?.fileName,
              at: `${personName(e.by)} · ${dateTime(e.at)}${e.visibility === 'interna' ? ' · interno' : ''}`,
            }))} />
          )}
        </Section>
      )}

      {/* ---------- Ações ---------- */}
      <Sheet open={action === 'menu'} onClose={() => setAction(null)} title="Ações" description={`${d.protocol} · ${DEMAND_STATUS[d.status].label}`}>
        <List>
          {staffActions.map((a) => <Row key={a.key} icon={a.icon} title={a.label} subtitle={a.sub} danger={a.danger} onClick={() => setAction(a.key)} />)}
        </List>
      </Sheet>

      <Sheet open={action === 'attach'} onClose={() => setAction(null)} title="Anexar arquivo" description="O anexo segue as permissões desta demanda."
        footer={<Button full disabled={!pendingFile} onClick={() => { setFile(pendingFile); setAction(null) }}>Anexar</Button>}>
        <FilePick id="dm-attach" onFile={setPendingFile} sample="comprovante.pdf" />
      </Sheet>

      <Sheet open={action === 'assign'} onClose={() => setAction(null)} title="Triagem e atribuição" description="Defina setor, responsável e prioridade."
        footer={<Button full onClick={() => { s.assignDemand(d.id, sectorId, assigneeId || undefined, priority); s.toast(assigneeId ? `Atribuída a ${personName(assigneeId).split(' ')[0]}` : 'Setor definido'); setAction(null) }}>Salvar triagem</Button>}>
        <Field label="Setor" htmlFor="as-sector">
          <Select id="as-sector" value={sectorId} onChange={(e) => { setSectorId(e.target.value); setAssigneeId('') }}>
            {c.db.sectors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        </Field>
        <Field label="Responsável" htmlFor="as-person" optional>
          <Select id="as-person" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Deixar na fila do setor</option>
            {c.db.grants.filter((g) => g.status === 'ativo' && g.profile === 2 && g.sectorId === sectorId).map((g) => <option key={g.personId} value={g.personId}>{personName(g.personId)}{g.personId === c.userId ? ' (você)' : ''}</option>)}
          </Select>
        </Field>
        <Field label="Prioridade" htmlFor="as-prio">
          <Segmented size="sm" value={priority} onChange={setPriority} options={[{ value: 'baixa', label: 'Baixa' }, { value: 'normal', label: 'Normal' }, { value: 'alta', label: 'Alta' }, { value: 'urgente', label: 'Urgente' }]} />
        </Field>
      </Sheet>

      <Sheet open={action === 'forward'} onClose={() => setAction(null)} title="Encaminhar ao gestor" description="A demanda fica aguardando decisão de quem tem competência."
        footer={<Button full disabled={!forwardTo} onClick={() => { s.forwardDemand(d.id, forwardTo, forwardNote.trim()); s.toast('Encaminhada para decisão'); setForwardNote(''); setAction(null) }}>Encaminhar</Button>}>
        <Field label="Encaminhar para" htmlFor="fw-to">
          <Select id="fw-to" value={forwardTo} onChange={(e) => setForwardTo(e.target.value)}>
            {gestores.map((g) => <option key={g} value={g}>{personName(g)}</option>)}
          </Select>
        </Field>
        <Field label="Nota interna para o gestor" htmlFor="fw-note" optional hint="Não aparece para o solicitante.">
          <Textarea id="fw-note" value={forwardNote} onChange={(e) => setForwardNote(e.target.value)} placeholder="Resumo do caso e recomendação" />
        </Field>
      </Sheet>

      <Sheet open={action === 'decide'} onClose={() => setAction(null)} title="Registrar decisão" description="A decisão conclui a demanda e é comunicada ao solicitante."
        footer={
          <div className="flex gap-2">
            <Button full variant="secondary" disabled={decision.trim().length < 3} onClick={() => { s.changeDemandStatus(d.id, 'concluida', `Decisão: indeferido. ${decision.trim()}`); s.toast('Decisão registrada: indeferido'); setDecision(''); setAction(null) }}>Indeferir</Button>
            <Button full disabled={decision.trim().length < 3} onClick={() => { s.changeDemandStatus(d.id, 'concluida', `Decisão: aprovado. ${decision.trim()}`); s.toast('Decisão registrada: aprovado'); setDecision(''); setAction(null) }}>Aprovar</Button>
          </div>
        }>
        <Field label="Fundamentação" htmlFor="dc-text" hint="Obrigatória. Fica registrada no histórico.">
          <Textarea id="dc-text" value={decision} onChange={(e) => setDecision(e.target.value)} placeholder="Ex.: Documentação conferida; diretoria eleita homologada." />
        </Field>
      </Sheet>

      <ConfirmSheet open={action === 'complement'} onClose={() => setAction(null)} title="Solicitar complemento" description="O solicitante recebe um aviso e o prazo fica suspenso até a resposta."
        confirmLabel="Enviar pedido" reason={{ label: 'O que está faltando?', required: true, placeholder: 'Ex.: Envie uma foto do documento com a data de nascimento correta.' }}
        onConfirm={(r) => { s.changeDemandStatus(d.id, 'aguardando_complemento', r); s.toast('Complemento solicitado') }} />

      <ConfirmSheet open={action === 'conclude'} onClose={() => setAction(null)} title="Concluir demanda" description={isParent ? 'Isto conclui apenas o registro de origem. Cada destinatário mantém seu acompanhamento.' : 'O solicitante recebe o resultado e pode pedir reabertura.'}
        confirmLabel="Concluir" reason={{ label: 'Resultado', required: true, placeholder: 'Ex.: Declaração emitida e anexada.' }}
        onConfirm={(r) => { s.changeDemandStatus(d.id, 'concluida', r); s.toast('Demanda concluída') }} />

      <ConfirmSheet open={action === 'cancel'} onClose={() => setAction(null)} title="Cancelar demanda" tone="danger"
        description="A demanda é encerrada sem perder o histórico." confirmLabel="Cancelar demanda"
        reason={{ label: 'Justificativa', required: true, placeholder: staff ? 'Ex.: Pedido duplicado do protocolo …' : 'Ex.: Já resolvi pelo clube.' }}
        onConfirm={(r) => { s.changeDemandStatus(d.id, 'cancelada', staff ? r : `Cancelada pelo solicitante: ${r}`); s.toast('Demanda cancelada') }} />

      <ConfirmSheet open={action === 'reopen'} onClose={() => setAction(null)} title="Reabrir demanda" description="A demanda volta para atendimento. Todo o histórico é mantido."
        confirmLabel="Reabrir" reason={{ label: 'Motivo da reabertura', required: true, placeholder: 'Ex.: A declaração saiu com a categoria errada.' }}
        onConfirm={(r) => { s.changeDemandStatus(d.id, 'atendimento', `Reaberta: ${r}`); s.toast('Demanda reaberta') }} />
    </Screen>
  )
}
