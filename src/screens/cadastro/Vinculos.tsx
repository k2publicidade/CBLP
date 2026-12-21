import { useState } from 'react'
import { ArrowRightLeft, Building2, Link2, Plus, UserPlus, Stethoscope } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { has, wardsOf } from '../../data/permissions'
import { isMinor } from '../../data/campos'
import { INSTITUTION_TYPE } from '../../data/labels'
import type { Vinculo } from '../../data/types'
import { Banner, Button, Card, Chips, Empty, Field, Input, Pill, Screen, Section, Segmented, Select, Sheet } from '../../ui'
import { PersonAvatar, SituacaoPill, instName, personName } from '../../ui/domain'
import { cx, date, firstName } from '../../data/util'

export const KIND_LABEL: Record<Vinculo['kind'], string> = { atleta: 'Atleta', iniciante: 'Iniciante', treinador: 'Treinador', arbitro: 'Árbitro', profissional: 'Profissional auxiliar' }

export function VinculoCard({ v, actions }: { v: Vinculo; actions?: React.ReactNode }) {
  const db = useApp((s) => s.db)
  const inst = db.institutions.find((i) => i.id === v.institutionId)
  const origin = db.vinculos.find((x) => x.id === v.originVinculoId)
  return (
    <Card className={cx(v.status === 'inativo' && 'opacity-80')}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted"><Building2 size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{inst?.shortName}</span><SituacaoPill s={v.status} /></div>
          <div className="text-[13px] text-muted">{KIND_LABEL[v.kind]}{v.coachId ? ` · Treinador: ${personName(v.coachId)}${v.coachStatus === 'pendente' ? ' (aguarda aceite)' : ''}` : ''}</div>
          <div className="mt-1 text-[12.5px] text-muted tnum">{date(v.start)} → {v.end ? date(v.end) : 'atual'}</div>
          {origin && <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-info"><ArrowRightLeft size={13} />Transferido de {instName(origin.institutionId)}</div>}
          {v.history.at(-1)?.reason && <div className="mt-1 text-[12.5px] text-muted">“{v.history.at(-1)?.reason}”</div>}
        </div>
      </div>
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </Card>
  )
}

/** Pedidos de treinador ou profissional auxiliar que dependem da resposta do atleta (ou do responsável). */
export function useLinkRequests() {
  const c = useCtx()
  const me = c.db.people.find((p) => p.id === c.userId)
  const subjects = [...(me && !isMinor(me) ? [c.userId] : []), ...wardsOf(c)]
  return [
    ...c.db.vinculos.filter((v) => v.coachStatus === 'pendente' && v.coachId && subjects.includes(v.personId)).map((v) => ({ id: v.id, from: v.coachId!, subject: v.personId, as: 'Treinador' })),
    ...c.db.guardianships.filter((g) => g.kind === 'comissao' && g.status === 'pendente' && subjects.includes(g.subjectId)).map((g) => ({ id: g.id, from: g.holderId, subject: g.subjectId, as: g.relation })),
  ]
}

export function Vinculos() {
  const c = useCtx()
  const go = useGo()
  const act = useApp((s) => s.act)
  const actServer = useApp((s) => s.actServer)
  const toast = useApp((s) => s.toast)
  const people = [c.userId, ...wardsOf(c)]
  const [who, setWho] = useState(people.find((id) => c.db.vinculos.some((v) => v.personId === id)) ?? c.userId)
  const [ask, setAsk] = useState<null | 'treinador' | 'profissional'>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const list = c.db.vinculos.filter((v) => v.personId === who).sort((a, b) => (a.status === 'ativo' ? -1 : 1) - (b.status === 'ativo' ? -1 : 1) || b.start.localeCompare(a.start))
  const current = list.filter((v) => v.status !== 'inativo' && v.status !== 'rejeitado')
  const past = list.filter((v) => v.status === 'inativo' || v.status === 'rejeitado')
  const requests = useLinkRequests()
  const sent = [...c.db.vinculos.filter((v) => v.coachId === c.userId && v.coachStatus === 'pendente').map((v) => v.personId), ...c.db.guardianships.filter((g) => g.kind === 'comissao' && g.holderId === c.userId && g.status === 'pendente').map((g) => g.subjectId)]
  const propose = async () => {
    if (!ask) return
    setBusy(true)
    const ok = await actServer('proposeLink', { cblpId: code, kind: ask })
    setBusy(false)
    if (ok) { toast('Pedido enviado. O atleta ou o responsável responde pelo app.'); setAsk(null); setCode('') }
  }
  return (
    <Screen title="Vínculos" back layout="narrow" subtitle="Mudanças de instituição ou de treinador preservam todo o histórico."
      footer={<Button full icon={<Plus size={18} />} onClick={() => go({ name: 'novo-vinculo' })}>Solicitar vínculo ou transferência</Button>}>
      {requests.length > 0 && <Section title="Aguardam sua resposta">{requests.map((r) => (
        <Card key={r.id} className="!border-primary">
          <div className="flex items-center gap-3"><PersonAvatar id={r.from} size={42} /><div className="min-w-0 flex-1"><div className="font-semibold">{personName(r.from)}</div><div className="text-[13px] text-muted">{r.as} · quer acompanhar {r.subject === c.userId ? 'você' : firstName(personName(r.subject))}</div></div></div>
          <p className="mt-2 text-[12.5px] text-muted">{r.as === 'Treinador' ? 'Ao aceitar, o treinador prescreve e vê os treinos.' : 'Ao aceitar, o profissional vê os treinos e registra atendimentos.'} Dá para encerrar depois.</p>
          <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => { if (act('answerLink', { id: r.id, accept: true }) !== false) toast('Pedido aceito') }}>Aceitar</Button><Button size="sm" variant="secondary" onClick={() => { if (act('answerLink', { id: r.id, accept: false }) !== false) toast('Pedido recusado', 'info') }}>Recusar</Button></div>
        </Card>
      ))}</Section>}
      {has(c, 5, 7) && (
        <Section title="Atletas que você acompanha" hint="Peça pela matrícula. O vínculo só vale depois do aceite do atleta ou, se menor, do responsável.">
          <div className="flex flex-wrap gap-2">
            {has(c, 5) && <Button size="sm" variant="secondary" icon={<UserPlus size={16} />} onClick={() => setAsk('treinador')}>Incluir atleta ou iniciante</Button>}
            {has(c, 7) && <Button size="sm" variant="secondary" icon={<Stethoscope size={16} />} onClick={() => setAsk('profissional')}>Pedir para atender atleta</Button>}
          </div>
          {sent.length > 0 && <div className="flex flex-wrap gap-1.5">{sent.map((id) => <Pill key={id} tone="info">{personName(id)}: aguarda aceite</Pill>)}</div>}
        </Section>
      )}
      {people.length > 1 && <Chips value={who} onChange={setWho} options={people.map((id) => ({ value: id, label: id === c.userId ? 'Eu' : firstName(personName(id)) }))} />}
      <Section title="Atuais">
        {current.length ? current.map((v) => <VinculoCard key={v.id} v={v} />) : <Empty icon={<Link2 />} title="Nenhum vínculo ativo" text="Solicite um vínculo com a sua entidade ou federação." />}
      </Section>
      {past.length > 0 && <Section title="Histórico">{past.map((v) => <VinculoCard key={v.id} v={v} />)}</Section>}
      <Sheet open={!!ask} onClose={() => setAsk(null)} title={ask === 'treinador' ? 'Incluir atleta ou iniciante' : 'Pedir para atender atleta'} description="A matrícula está na carteirinha."
        footer={<Button full disabled={busy || !/^CBLP-\d{6}$/i.test(code.trim())} onClick={propose}>{busy ? 'Enviando…' : 'Enviar pedido'}</Button>}>
        <Field label="Matrícula CBLP" htmlFor="pl-code"><Input id="pl-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CBLP-000000" className="font-mono" /></Field>
      </Sheet>
    </Screen>
  )
}

export function NovoVinculo() {
  const c = useCtx()
  const back = useNav((s) => s.back)
  const request = useApp((s) => s.requestVinculo)
  const toast = useApp((s) => s.toast)
  const people = [c.userId, ...wardsOf(c)]
  const [who, setWho] = useState(people.find((id) => c.db.vinculos.some((v) => v.personId === id)) ?? c.userId)
  const mine = c.db.vinculos.filter((v) => v.personId === who && v.status === 'ativo')
  const [mode, setMode] = useState<'novo' | 'transferencia'>('novo')
  const [kind, setKind] = useState<Vinculo['kind']>(mine[0]?.kind ?? 'atleta')
  const [from, setFrom] = useState(mine[0]?.id ?? '')
  const [inst, setInst] = useState('')
  const [coach, setCoach] = useState('')
  const fromV = mine.find((v) => v.id === from)
  const k = mode === 'transferencia' ? fromV?.kind ?? kind : kind
  const institutions = c.db.institutions.filter((i) => i.status === 'ativo' && i.type !== 'confederacao' && (k === 'arbitro' ? i.type === 'federacao' : k === 'profissional' || i.type !== 'federacao') && !(mode === 'transferencia' && i.id === fromV?.institutionId))
  const coaches = c.db.vinculos.filter((v) => v.kind === 'treinador' && v.institutionId === inst && v.status === 'ativo').map((v) => v.personId)
  const pending = c.db.vinculos.some((v) => v.personId === who && v.status === 'pendente')
  const pick = (id: string) => { setWho(id); const v = c.db.vinculos.find((x) => x.personId === id && x.status === 'ativo'); setFrom(v?.id ?? ''); setKind(v?.kind ?? 'atleta'); setInst(''); setCoach(''); setMode('novo') }
  return (
    <Screen title="Solicitar vínculo" back layout="narrow" subtitle="A entidade ou a federação confirma o pedido no app."
      footer={<Button full disabled={!inst || (mode === 'transferencia' && !from)} onClick={() => {
        if (request({ personId: who, kind: k, institutionId: inst, coachId: coach || undefined, transferFromId: mode === 'transferencia' ? from : undefined })) { toast(mode === 'transferencia' ? 'Pedido de transferência enviado' : 'Pedido de vínculo enviado'); back() }
      }}>Enviar pedido</Button>}>
      {people.length > 1 && <Chips value={who} onChange={pick} options={people.map((id) => ({ value: id, label: id === c.userId ? 'Para mim' : firstName(personName(id)) }))} />}
      {pending && <Banner tone="info">Já existe um pedido em análise. Dá para enviar outro, mas cada um é analisado separadamente.</Banner>}
      {mine.length > 0 && <Segmented value={mode} onChange={(m) => { setMode(m); setInst(''); setCoach('') }} options={[{ value: 'novo', label: 'Novo vínculo' }, { value: 'transferencia', label: 'Transferência' }]} />}
      {mode === 'transferencia' ? (<>
        <Field label="Vínculo atual" htmlFor="nv-from"><Select id="nv-from" value={from} onChange={(e) => { setFrom(e.target.value); setInst('') }}>{mine.map((v) => <option key={v.id} value={v.id}>{KIND_LABEL[v.kind]} · {instName(v.institutionId)}</option>)}</Select></Field>
        <Banner tone="info">Quando a transferência for confirmada, o vínculo atual é encerrado. A matrícula e o histórico continuam os mesmos.</Banner>
      </>) : (
        <Field label="Tipo de vínculo" htmlFor="nv-kind"><Select id="nv-kind" value={kind} onChange={(e) => { setKind(e.target.value as Vinculo['kind']); setInst(''); setCoach('') }}>{Object.entries(KIND_LABEL).map(([x, l]) => <option key={x} value={x}>{l}</option>)}</Select></Field>
      )}
      <Field label={mode === 'transferencia' ? 'Nova instituição' : 'Instituição'} htmlFor="nv-inst"><Select id="nv-inst" value={inst} onChange={(e) => { setInst(e.target.value); setCoach('') }}><option value="">Escolha</option>{institutions.map((i) => <option key={i.id} value={i.id}>{i.shortName} · {INSTITUTION_TYPE[i.type]} · {i.uf}</option>)}</Select></Field>
      {(k === 'atleta' || k === 'iniciante') && inst && (
        <Field label="Treinador" htmlFor="nv-coach" optional hint={coaches.length ? 'O treinador só acessa os treinos depois da confirmação.' : 'Nenhum treinador com vínculo ativo nesta instituição.'}><Select id="nv-coach" value={coach} onChange={(e) => setCoach(e.target.value)}><option value="">Sem treinador por enquanto</option>{coaches.map((id) => <option key={id} value={id}>{personName(id)}</option>)}</Select></Field>
      )}
    </Screen>
  )
}
