import { useMemo, useState } from 'react'
import { Building2, Check, Clock, Send, UserRound, X } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useNav } from '../../nav'
import { canViewPerson, isStaff, profilesOf } from '../../data/permissions'
import { DEMAND_FLOW, PROFILES } from '../../data/labels'
import type { DemandFlow, Priority, ProfileId } from '../../data/types'
import { Screen, Section, Button, Field, Input, Textarea, Select, Segmented, Search, FilePick, Banner, Avatar, Pill, Card } from '../../ui'
import { cx, normalize } from '../../data/util'

function StepTitle({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink font-display text-[14px] font-bold text-bg tnum">{n}</span>
      <div className="min-w-0">
        <h2 className="font-display text-[18px] font-semibold leading-tight">{title}</h2>
        {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
      </div>
    </div>
  )
}

export function NovaDemanda({ flow: flowProp, recipientId }: { flow?: DemandFlow; recipientId?: string }) {
  const c = useCtx()
  const staff = isStaff(c)
  const nav = useNav()
  const createDemand = useApp((s) => s.createDemand)
  const toast = useApp((s) => s.toast)
  const flow: DemandFlow = staff ? flowProp ?? 'atendimento' : 'atendimento'

  const types = c.db.demandTypes.filter((t) => flow === 'atendimento' ? !['t_doc', 't_int', 't_susp'].includes(t.id) : flow === 'gestao' ? ['t_doc', 't_cad', 't_filia', 't_evento', 't_curso'].includes(t.id) : t.id === 't_int')
  const [type, setType] = useState(flow === 'gestao' ? 't_doc' : flow === 'interno' ? 't_int' : '')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<Priority>('normal')
  const [file, setFile] = useState<{ name: string; size: number; fileId?: string } | null>(null)
  const [recipients, setRecipients] = useState<string[]>(recipientId ? [recipientId] : [])
  const [q, setQ] = useState('')
  const [sectorId, setSectorId] = useState('s_sec')
  const [assigneeId, setAssigneeId] = useState('')
  const [tried, setTried] = useState(false)

  const acting = c.actingInstitutionId ? c.db.institutions.find((i) => i.id === c.actingInstitutionId) : undefined
  const me = c.db.people.find((p) => p.id === c.userId)

  // Destinatários possíveis: pessoas que o usuário pode consultar (exceto ele mesmo)
  const candidates = useMemo(() => c.db.people.filter((p) => p.id !== c.userId && p.status !== 'rejeitado' && canViewPerson(c, p.id)), [c])
  const filtered = useMemo(() => {
    const n = normalize(q.trim())
    return (n ? candidates.filter((p) => normalize(`${p.name} ${p.cblpId}`).includes(n)) : candidates).slice(0, 30)
  }, [q, candidates])

  // Seleção rápida por segmento
  const segments = useMemo(() => {
    const out: { key: string; label: string; ids: string[] }[] = []
    const athletes = (instId?: string) => c.db.vinculos.filter((v) => v.status === 'ativo' && (v.kind === 'atleta' || v.kind === 'iniciante') && (!instId || v.institutionId === instId)).map((v) => v.personId)
    out.push({ key: 'atletas', label: 'Todos os atletas e iniciantes ativos', ids: athletes() })
    c.db.institutions.filter((i) => i.type !== 'confederacao' && i.type !== 'federacao').forEach((i) => {
      const ids = athletes(i.id)
      if (ids.length) out.push({ key: i.id, label: `Atletas · ${i.shortName}`, ids })
    })
    const refs = c.db.grants.filter((g) => g.status === 'ativo' && g.profile === 6).map((g) => g.personId)
    if (refs.length) out.push({ key: 'arb', label: 'Árbitros ativos', ids: refs })
    return out.map((s) => ({ ...s, ids: [...new Set(s.ids)].filter((id) => candidates.some((p) => p.id === id)) })).filter((s) => s.ids.length)
  }, [c, candidates])

  const staffPeople = c.db.grants.filter((g) => g.status === 'ativo' && g.profile === 2 && (!sectorId || g.sectorId === sectorId)).map((g) => g.personId)
  const t = c.db.demandTypes.find((x) => x.id === type)

  const errors = {
    type: !type ? 'Escolha o assunto da solicitação.' : undefined,
    subject: subject.trim().length < 5 ? 'Escreva um título com pelo menos 5 caracteres.' : undefined,
    description: description.trim().length < 10 ? 'Descreva o pedido com pelo menos 10 caracteres.' : undefined,
    recipients: flow === 'gestao' && recipients.length === 0 ? 'Escolha ao menos um destinatário.' : undefined,
    assignee: flow === 'interno' && !assigneeId ? 'Escolha quem vai executar a atividade.' : undefined,
  }
  const valid = !Object.values(errors).some(Boolean)

  const submit = () => {
    setTried(true)
    if (!valid) return
    const id = createDemand({
      flow, type, subject: subject.trim(), description: description.trim(), priority,
      recipients: flow === 'gestao' ? recipients : undefined,
      sectorId: flow === 'interno' ? sectorId : undefined,
      assigneeId: flow === 'interno' ? assigneeId : undefined,
      attachment: file ? { fileName: file.name, size: file.size, fileId: file.fileId } : undefined,
    })
    const d = useApp.getState().db.demands.find((x) => x.id === id)
    toast(flow === 'gestao' && recipients.length > 1 ? `Pedido enviado a ${recipients.length} pessoas · ${d?.protocol ?? ''}` : `Solicitação enviada · protocolo ${d?.protocol ?? ''}`)
    nav.replace({ name: 'demanda', id })
  }

  const toggle = (id: string) => setRecipients((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]))
  const priorities: { value: Priority; label: string }[] = staff
    ? [{ value: 'baixa', label: 'Baixa' }, { value: 'normal', label: 'Normal' }, { value: 'alta', label: 'Alta' }, { value: 'urgente', label: 'Urgente' }]
    : [{ value: 'normal', label: 'Normal' }, { value: 'alta', label: 'Alta' }]

  const title = flow === 'gestao' ? 'Pedir a usuários' : flow === 'interno' ? 'Atividade interna' : 'Nova solicitação'
  let step = 0

  return (
    <Screen title={title} back subtitle={DEMAND_FLOW[flow].desc}
      layout="narrow" footerAt="bottom" footer={
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
          {tried && !valid && <p className="text-center text-[12.5px] text-danger">Revise os campos destacados.</p>}
          <Button full size="lg" icon={<Send size={18} />} onClick={submit}>
            {flow === 'gestao' ? (recipients.length > 1 ? `Enviar a ${recipients.length} pessoas` : 'Enviar pedido') : flow === 'interno' ? 'Criar atividade' : 'Enviar solicitação'}
          </Button>
        </div>
      }>
      {/* Remetente */}
      <Card className="flex items-center gap-3">
        {acting ? <span className="grid size-10 place-items-center rounded-full bg-primary-soft text-primary"><Building2 size={20} /></span> : <Avatar name={me?.name ?? ''} hue={me?.avatarHue} photo={me?.photo} size={40} />}
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-muted">Enviando como</div>
          <div className="truncate text-[15px] font-semibold">{acting ? acting.shortName : me?.name}</div>
          {acting && <div className="text-[12.5px] text-muted">Representante: {me?.name}</div>}
        </div>
        {!staff && <button onClick={() => nav.push({ name: 'contexto' })} className="text-[13px] font-semibold text-primary">Trocar</button>}
      </Card>

      {flow === 'atendimento' && (
        <Section>
          <StepTitle n={++step} title="Sobre o que é?" hint="Cada assunto vai direto ao setor responsável." />
          <div className="grid gap-2 lg:grid-cols-2">
            {types.map((x) => (
              <button key={x.id} onClick={() => setType(x.id)} aria-pressed={type === x.id}
                className={cx('flex items-center gap-3 rounded-2xl border p-3.5 text-left transition', type === x.id ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:border-primary/40')}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{x.name}</span>
                  <span className="block text-[13px] text-muted">{x.description}</span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-muted"><Clock size={12} />Resposta em até {x.slaDays} {x.slaDays === 1 ? 'dia' : 'dias'}</span>
                </span>
                <span className={cx('grid size-6 shrink-0 place-items-center rounded-full border-2', type === x.id ? 'border-primary bg-primary text-primary-ink' : 'border-line')}>{type === x.id && <Check size={14} strokeWidth={3} />}</span>
              </button>
            ))}
          </div>
          {tried && errors.type && <p className="text-[12.5px] text-danger">{errors.type}</p>}
        </Section>
      )}

      {flow === 'gestao' && (
        <Section>
          <StepTitle n={++step} title="Para quem?" hint="Cada pessoa recebe um acompanhamento individual. A resposta de uma não conclui o pedido das outras." />
          {recipients.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {recipients.map((id) => {
                const p = c.db.people.find((x) => x.id === id)
                return (
                  <button key={id} onClick={() => toggle(id)} className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 text-[13px] font-medium">
                    <Avatar name={p?.name ?? ''} hue={p?.avatarHue} photo={p?.photo} size={24} />{p?.name.split(' ').slice(0, 2).join(' ')}<X size={14} className="text-muted" />
                  </button>
                )
              })}
              <button onClick={() => setRecipients([])} className="text-[13px] font-semibold text-primary">Limpar</button>
            </div>
          )}
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            {segments.map((s) => (
              <button key={s.key} onClick={() => setRecipients((r) => [...new Set([...r, ...s.ids])])} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-primary/50 px-3 text-[13px] font-semibold text-primary">
                + {s.label} <span className="tnum text-muted">{s.ids.length}</span>
              </button>
            ))}
          </div>
          <Search value={q} onChange={setQ} placeholder="Buscar pessoa pelo nome ou matrícula" />
          <div className="max-h-72 overflow-y-auto rounded-2xl border border-line bg-surface divide-y divide-line">
            {filtered.map((p) => {
              const on = recipients.includes(p.id)
              const profs = profilesOf(c.db, p.id)
              return (
                <button key={p.id} onClick={() => toggle(p.id)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-surface-2/50" aria-pressed={on}>
                  <Avatar name={p.name} hue={p.avatarHue} photo={p.photo} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-medium">{p.name}</span>
                    <span className="block truncate text-[12.5px] text-muted">{p.cblpId}{profs.length ? ' · ' + profs.map((x: ProfileId) => PROFILES[x].short).join(', ') : ''}</span>
                  </span>
                  <span className={cx('grid size-6 shrink-0 place-items-center rounded-md border-2', on ? 'border-primary bg-primary text-primary-ink' : 'border-line')}>{on && <Check size={14} strokeWidth={3} />}</span>
                </button>
              )
            })}
            {filtered.length === 0 && <p className="p-4 text-center text-[13.5px] text-muted">Ninguém encontrado com esse nome.</p>}
          </div>
          {tried && errors.recipients && <p className="text-[12.5px] text-danger">{errors.recipients}</p>}
          <Field label="Tipo de pedido" htmlFor="nd-type">
            <Select id="nd-type" value={type} onChange={(e) => setType(e.target.value)}>
              {types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
        </Section>
      )}

      {flow === 'interno' && (
        <Section>
          <StepTitle n={++step} title="Quem vai executar?" hint="Atividades internas não ficam visíveis para usuários externos." />
          <Field label="Setor" htmlFor="nd-sector">
            <Select id="nd-sector" value={sectorId} onChange={(e) => { setSectorId(e.target.value); setAssigneeId('') }}>
              {c.db.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Responsável" htmlFor="nd-assignee" error={tried ? errors.assignee : undefined} hint={staffPeople.length === 0 ? 'Nenhum integrante ativo neste setor.' : undefined}>
            <Select id="nd-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Escolha uma pessoa</option>
              {staffPeople.map((id) => <option key={id} value={id}>{c.db.people.find((p) => p.id === id)?.name}</option>)}
            </Select>
          </Field>
        </Section>
      )}

      <Section>
        <StepTitle n={++step} title="Detalhes" hint={t ? `${t.name} · prazo de ${t.slaDays} ${t.slaDays === 1 ? 'dia' : 'dias'}` : undefined} />
        <Field label="Título" htmlFor="nd-subject" error={tried ? errors.subject : undefined}>
          <Input id="nd-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={flow === 'gestao' ? 'Ex.: Atestado médico atualizado' : 'Ex.: Declaração de vínculo para o Bolsa Atleta'} maxLength={90} />
        </Field>
        <Field label={flow === 'gestao' ? 'O que a pessoa precisa enviar ou responder' : 'Descrição'} htmlFor="nd-desc" error={tried ? errors.description : undefined} hint="Quanto mais claro, mais rápido o atendimento.">
          <Textarea id="nd-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} placeholder="Explique o que você precisa, datas e qualquer informação útil." />
        </Field>
        <Field label="Prioridade" htmlFor="nd-prio" hint={!staff ? 'Use “Alta” só quando houver um prazo externo próximo.' : undefined}>
          <Segmented size="sm" value={priority} onChange={setPriority} options={priorities} />
        </Field>
      </Section>

      <Section>
        <StepTitle n={++step} title="Anexo" hint="Opcional. O documento segue as mesmas permissões da demanda." />
        <FilePick id="nd-file" onFile={setFile} sample="anexo-solicitacao.pdf" />
      </Section>

      {flow === 'atendimento' && (
        <Banner tone="info" icon={<UserRound size={19} />} title="Como funciona">
          Você recebe um protocolo na hora. A equipe faz a triagem, responde por aqui e avisa você a cada mudança de situação.
        </Banner>
      )}
      {flow === 'gestao' && recipients.length > 1 && <Pill tone="primary" className="self-start">{recipients.length} acompanhamentos individuais serão criados</Pill>}
    </Screen>
  )
}

