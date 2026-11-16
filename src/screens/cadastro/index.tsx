import { useMemo, useState } from 'react'
import { Pencil, Link2, FileText, Lock, ArrowRightLeft, Plus, History, ShieldCheck, Building2, Users, Upload, Inbox, Dumbbell, GraduationCap, Baby, Stethoscope, ChevronRight, CalendarClock } from 'lucide-react'
import { useApp } from '../../data/store'
import { API_URL } from '../../data/backend'
import { useCtx, useGo, useNav } from '../../nav'
import { activeGrants, allGrants, canViewDocument, myDemands, representedInstitutions, wardsOf, has, scopeInstitutionIds } from '../../data/permissions'
import { INSTITUTION_TYPE, PROFILES, SITUACAO, DEMAND_STATUS } from '../../data/labels'
import type { DocumentRec, Vinculo, ProfileId } from '../../data/types'
import { Banner, Button, Card, Chips, Empty, Field, FilePick, Input, KV, List, Pill, Row, Screen, Section, Segmented, Select, Sheet, Timeline, Textarea } from '../../ui'
import { DocPill, DemandPill, ProfileTag, SituacaoPill, personName, instName, PersonAvatar } from '../../ui/domain'
import { age, bytes, date, dateTime, daysUntil, maskCpf, cx, dueLabel, relDate } from '../../data/util'

export { Carteirinha, Verificar } from './Carteirinha'

// ---------------- Meu cadastro ----------------

export function MeuCadastro() {
  const c = useCtx()
  const go = useGo()
  const update = useApp((s) => s.updatePerson)
  const createDemand = useApp((s) => s.createDemand)
  const toast = useApp((s) => s.toast)
  const p = c.db.people.find((x) => x.id === c.userId)!
  const grants = allGrants(c.db, p.id)
  const [edit, setEdit] = useState<null | 'contato' | 'identidade'>(null)
  const [f, setF] = useState({ phone: p.phone, email: p.email, address: p.address ?? '', city: p.city, name: p.name, birth: p.birth, cpf: p.cpf ?? '', why: '' })
  const pendingDocs = c.db.documents.filter((d) => d.ownerId === p.id && d.required && (d.status === 'pendente' || d.status === 'rejeitado'))

  return (
    <Screen title="Meu cadastro" back>
      <Card>
        <div className="flex items-center gap-3">
          <PersonAvatar id={p.id} size={56} />
          <div className="min-w-0 flex-1"><div className="font-display text-[21px] font-bold leading-tight">{p.name}</div><div className="font-mono text-[12.5px] text-muted">{p.cblpId}</div></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2"><SituacaoPill s={p.status} /><span className="text-[12.5px] text-muted">desde {date(p.statusHistory.at(-1)?.at)}</span></div>
      </Card>

      {(p.status === 'pendente' || p.status === 'complementacao') && (
        <Banner tone={p.status === 'complementacao' ? 'warn' : 'info'} title={p.status === 'complementacao' ? 'Complete seu cadastro' : 'Cadastro em análise'}
          action={pendingDocs.length ? <Button size="sm" onClick={() => go({ name: 'documentos' })}>Enviar {pendingDocs.length} documento(s)</Button> : undefined}>
          {p.statusHistory.at(-1)?.reason ?? 'A equipe de Registro e Filiação analisa seu pedido. Você recebe um aviso quando houver resposta.'}
        </Banner>
      )}

      <Section title="Dados de contato" action={<Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit('contato')}>Editar</Button>} hint="Atualização simples, sem nova análise.">
        <KV items={[['Celular', p.phone], ['E-mail', p.email], ['Endereço', p.address ?? 'Não informado'], ['Município', `${p.city || '—'}/${p.uf}`]]} />
      </Section>

      <Section title="Identificação" action={<Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit('identidade')}>Corrigir</Button>} hint="Correções nestes dados passam por nova análise.">
        <KV items={[['Nome', p.name], ['Nascimento', `${date(p.birth)} · ${age(p.birth)} anos`], ['CPF', maskCpf(p.cpf)], ...(p.bodyweightCategory ? [['Categoria', `${p.bodyweightCategory} · ${p.ageCategory ?? ''}`] as [string, string]] : []), ...(p.specialty ? [['Especialidade', p.specialty] as [string, string]] : []), ...(p.professionalRegistry ? [['Registro profissional', p.professionalRegistry] as [string, string]] : []), ...(p.refereeLevel ? [['Nível de arbitragem', p.refereeLevel] as [string, string]] : [])]} />
      </Section>

      <Section title="Funções" hint="Uma conta pode acumular funções. Cada uma depende do vínculo e da instituição." action={<Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => go({ name: 'novo-vinculo' })}>Solicitar</Button>}>
        <List>
          {grants.length === 0 && <Row title="Nenhuma função principal" subtitle="Sua conta atua como responsável legal." chevron={false} />}
          {grants.map((g) => (
            <Row key={g.id} leading={<span className="grid size-9 place-items-center rounded-xl bg-primary-soft font-display text-[17px] font-bold text-primary">{g.profile}</span>}
              title={PROFILES[g.profile].name} subtitle={[instName(g.institutionId), g.sectorId && c.db.sectors.find((s) => s.id === g.sectorId)?.name, g.scope].filter(Boolean).join(' · ')}
              trailing={<SituacaoPill s={g.status} />} />
          ))}
        </List>
      </Section>

      <List>
        <Row icon={<Link2 size={18} />} title="Vínculos" subtitle="Instituições, treinador e histórico" onClick={() => go({ name: 'vinculos' })} />
        <Row icon={<FileText size={18} />} title="Meus documentos" subtitle="Pendências, validade e versões" onClick={() => go({ name: 'documentos' })} />
        <Row icon={<Users size={18} />} title="Representação e comissão" subtitle="Responsável legal e quem pode ver seus dados" onClick={() => go({ name: 'representacao' })} />
        <Row icon={<History size={18} />} title="Histórico da situação" subtitle={`${p.statusHistory.length} registro(s)`} onClick={() => setEdit(null)} chevron={false} />
      </List>
      <Timeline items={[...p.statusHistory].reverse().map((h, i) => ({ id: String(i), title: SITUACAO[h.to].label, text: [h.reason, `por ${personName(h.by)}`].filter(Boolean).join(' · '), at: dateTime(h.at) }))} />

      <Sheet open={edit === 'contato'} onClose={() => setEdit(null)} title="Editar contato" footer={<Button full onClick={() => { update(p.id, { phone: f.phone, email: f.email, address: f.address, city: f.city }, false, 'contato'); setEdit(null); toast('Dados de contato atualizados') }}>Salvar</Button>}>
        <Field label="Celular" htmlFor="mc-phone"><Input id="mc-phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="E-mail" htmlFor="mc-email" hint="Enviaremos um código para confirmar o novo endereço."><Input id="mc-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Endereço" htmlFor="mc-addr" optional hint="Só é pedido quando necessário para filiação ou correspondência."><Input id="mc-addr" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Field label="Município" htmlFor="mc-city"><Input id="mc-city" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
      </Sheet>
      <Sheet open={edit === 'identidade'} onClose={() => setEdit(null)} title="Corrigir identificação" description="A correção abre uma solicitação para o Registro. Seus dados atuais continuam valendo até a aprovação."
        footer={<Button full disabled={f.why.trim().length < 5} onClick={() => {
          const changes = [f.name !== p.name && `nome: ${p.name} → ${f.name}`, f.birth !== p.birth && `nascimento: ${date(p.birth)} → ${date(f.birth)}`, f.cpf !== (p.cpf ?? '') && 'CPF'].filter(Boolean).join('; ')
          const id = createDemand({ flow: 'atendimento', type: 't_cad', subject: 'Correção de dados de identificação', description: `${changes || 'Revisão de dados'}. Motivo: ${f.why}`, priority: 'normal' })
          setEdit(null); toast('Correção enviada para análise'); go({ name: 'demanda', id })
        }}>Enviar para análise</Button>}>
        <Field label="Nome completo" htmlFor="mc-name"><Input id="mc-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Nascimento" htmlFor="mc-birth"><Input id="mc-birth" type="date" value={f.birth} onChange={(e) => setF({ ...f, birth: e.target.value })} /></Field>
        <Field label="CPF" htmlFor="mc-cpf"><Input id="mc-cpf" value={f.cpf} onChange={(e) => setF({ ...f, cpf: e.target.value })} /></Field>
        <Field label="O que está errado e por quê" htmlFor="mc-why" hint="Você poderá anexar o documento na solicitação."><Textarea id="mc-why" value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} placeholder="Ex.: a data de nascimento no cadastro não confere com o RG." /></Field>
      </Sheet>
    </Screen>
  )
}

// ---------------- Vínculos ----------------

const KIND_LABEL: Record<Vinculo['kind'], string> = { atleta: 'Atleta', iniciante: 'Iniciante', treinador: 'Treinador', arbitro: 'Árbitro', profissional: 'Profissional' }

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
          <div className="text-[13px] text-muted">{KIND_LABEL[v.kind]}{v.category ? ` · ${v.category}` : ''}{v.coachId ? ` · Treinador: ${personName(v.coachId)}` : ''}</div>
          <div className="mt-1 text-[12.5px] text-muted tnum">{date(v.start)} → {v.end ? date(v.end) : 'atual'}</div>
          {origin && <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-info"><ArrowRightLeft size={13} />Transferido de {instName(origin.institutionId)}</div>}
          {v.history.at(-1)?.reason && <div className="mt-1 text-[12.5px] text-muted">“{v.history.at(-1)?.reason}”</div>}
        </div>
      </div>
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </Card>
  )
}

export function Vinculos() {
  const c = useCtx()
  const go = useGo()
  const list = c.db.vinculos.filter((v) => v.personId === c.userId).sort((a, b) => (a.status === 'ativo' ? -1 : 1) - (b.status === 'ativo' ? -1 : 1) || b.start.localeCompare(a.start))
  const current = list.filter((v) => v.status !== 'inativo' && v.status !== 'rejeitado')
  const past = list.filter((v) => v.status === 'inativo' || v.status === 'rejeitado')
  return (
    <Screen title="Vínculos" back subtitle="Mudanças de instituição, treinador ou categoria preservam todo o histórico."
      footer={<Button full icon={<Plus size={18} />} onClick={() => go({ name: 'novo-vinculo' })}>Solicitar vínculo ou transferência</Button>}>
      <Section title="Atuais">
        {current.length ? current.map((v) => <VinculoCard key={v.id} v={v} />) : <Empty icon={<Link2 />} title="Nenhum vínculo ativo" text="Solicite um vínculo com a sua entidade ou federação." />}
      </Section>
      {past.length > 0 && <Section title="Histórico">{past.map((v) => <VinculoCard key={v.id} v={v} />)}</Section>}
    </Screen>
  )
}

export function NovoVinculo() {
  const c = useCtx()
  const back = useNav((s) => s.back)
  const request = useApp((s) => s.requestVinculo)
  const toast = useApp((s) => s.toast)
  const mine = c.db.vinculos.filter((v) => v.personId === c.userId && v.status === 'ativo')
  const [mode, setMode] = useState<'novo' | 'transferencia'>('novo')
  const [kind, setKind] = useState<Vinculo['kind']>(mine[0]?.kind ?? 'atleta')
  const [from, setFrom] = useState(mine[0]?.id ?? '')
  const [inst, setInst] = useState('')
  const [coach, setCoach] = useState('')
  const [cat, setCat] = useState('')
  const institutions = c.db.institutions.filter((i) => i.type !== 'confederacao' && (kind === 'arbitro' ? i.type === 'federacao' : true))
  const coaches = c.db.vinculos.filter((v) => v.kind === 'treinador' && v.institutionId === inst && v.status === 'ativo').map((v) => v.personId)
  const pending = c.db.vinculos.some((v) => v.personId === c.userId && v.status === 'pendente')
  const fromV = mine.find((v) => v.id === from)
  return (
    <Screen title="Solicitar vínculo" back subtitle="O pedido é analisado pela instituição e pela CBLP. Ninguém amplia a própria permissão sozinho."
      footer={<Button full disabled={!inst || (mode === 'transferencia' && (!from || inst === fromV?.institutionId))} onClick={() => {
        request({ personId: c.userId, kind: mode === 'transferencia' ? fromV!.kind : kind, institutionId: inst, coachId: coach || undefined, category: cat || fromV?.category, transferFromId: mode === 'transferencia' ? from : undefined })
        toast(mode === 'transferencia' ? 'Pedido de transferência enviado' : 'Pedido de vínculo enviado'); back()
      }}>Enviar pedido</Button>}>
      {pending && <Banner tone="info">Você já tem um pedido em análise. Pode enviar outro, mas cada um é analisado separadamente.</Banner>}
      {mine.length > 0 && <Segmented value={mode} onChange={setMode} options={[{ value: 'novo', label: 'Novo vínculo' }, { value: 'transferencia', label: 'Transferência' }]} />}
      {mode === 'transferencia' ? (
        <>
          <Field label="Vínculo atual" htmlFor="nv-from"><Select id="nv-from" value={from} onChange={(e) => setFrom(e.target.value)}>{mine.map((v) => <option key={v.id} value={v.id}>{KIND_LABEL[v.kind]} · {instName(v.institutionId)}</option>)}</Select></Field>
          <Banner tone="info">Ao aprovar a transferência, o vínculo atual é encerrado e o novo aponta para ele. Você continua sendo a mesma pessoa, com o mesmo histórico.</Banner>
        </>
      ) : (
        <Field label="Tipo de vínculo" htmlFor="nv-kind"><Select id="nv-kind" value={kind} onChange={(e) => setKind(e.target.value as Vinculo['kind'])}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      )}
      <Field label={mode === 'transferencia' ? 'Nova instituição' : 'Instituição'} htmlFor="nv-inst"><Select id="nv-inst" value={inst} onChange={(e) => { setInst(e.target.value); setCoach('') }}><option value="">Escolha</option>{institutions.filter((i) => i.id !== fromV?.institutionId || mode === 'novo').map((i) => <option key={i.id} value={i.id}>{i.shortName} · {INSTITUTION_TYPE[i.type]} · {i.uf}</option>)}</Select></Field>
      {(mode === 'transferencia' ? fromV?.kind === 'atleta' || fromV?.kind === 'iniciante' : kind === 'atleta' || kind === 'iniciante') && inst && (
        <Field label="Treinador" htmlFor="nv-coach" optional hint={coaches.length ? 'O treinador só acessa seus treinos depois da aprovação.' : 'Nenhum treinador com vínculo ativo nesta instituição.'}><Select id="nv-coach" value={coach} onChange={(e) => setCoach(e.target.value)}><option value="">Sem treinador por enquanto</option>{coaches.map((id) => <option key={id} value={id}>{personName(id)}</option>)}</Select></Field>
      )}
      {mode === 'novo' && (kind === 'atleta' || kind === 'iniciante') && <Field label="Categoria" htmlFor="nv-cat" optional><Input id="nv-cat" value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Ex.: 59 kg · Sênior" /></Field>}
    </Screen>
  )
}

// ---------------- Documentos ----------------

export function DocRow({ d, onOpen }: { d: DocumentRec; onOpen: () => void }) {
  const left = d.validUntil ? daysUntil(d.validUntil) : null
  return (
    <Row onClick={onOpen} icon={d.restricted ? <Stethoscope size={18} /> : <FileText size={18} />} title={d.type}
      subtitle={d.versions.length ? `${d.versions.at(-1)!.fileName} · versão ${d.versions.at(-1)!.v}` : 'Nenhum arquivo enviado'}
      meta={<>
        <DocPill s={d.status} />
        {left != null && d.status !== 'vencido' && <span className={cx('text-[12px] font-semibold', left <= 15 ? 'text-warn' : 'text-muted')}>{left < 0 ? 'Vencido' : `Vale até ${date(d.validUntil)}`}</span>}
        {d.restricted && <span className="flex items-center gap-1 text-[12px] text-muted"><Lock size={12} />Restrito</span>}
      </>} />
  )
}

export function DocSheet({ doc, onClose }: { doc: DocumentRec | null; onClose: () => void }) {
  const upsert = useApp((s) => s.upsertDocument)
  const toast = useApp((s) => s.toast)
  const [file, setFile] = useState<{ name: string; size: number; fileId?: string } | null>(null)
  const [valid, setValid] = useState(relDate(365))
  if (!doc) return null
  return (
    <Sheet open={!!doc} onClose={() => { setFile(null); onClose() }} title={doc.type} description={doc.restricted ? 'Documento de saúde: visível só para você, seu responsável e a equipe de Registro.' : undefined}
      footer={<Button full disabled={!file} icon={<Upload size={17} />} onClick={() => { upsert({ docId: doc.id, ownerKind: doc.ownerKind, ownerId: doc.ownerId, type: doc.type, fileName: file!.name, size: file!.size, fileId: file!.fileId, validUntil: doc.validUntil !== undefined || doc.type.startsWith('Atestado') ? valid : undefined }); toast('Documento enviado para análise'); setFile(null); onClose() }}>{doc.versions.length ? 'Enviar nova versão' : 'Enviar documento'}</Button>}>
      <div className="flex flex-wrap items-center gap-2"><DocPill s={doc.status} />{doc.validUntil && <span className="text-[13px] text-muted">Validade: {date(doc.validUntil)}</span>}</div>
      {doc.reviewNote && <Banner tone={doc.status === 'rejeitado' ? 'danger' : 'info'} title="Observação da análise">{doc.reviewNote}</Banner>}
      <FilePick id={`doc-${doc.id}`} onFile={setFile} accept=".pdf,image/*" sample={`${doc.type.toLowerCase().replace(/\s+/g, '-').normalize('NFD').replace(/[̀-ͯ]/g, '')}.pdf`} />
      {(doc.validUntil !== undefined || doc.type.startsWith('Atestado')) && <Field label="Válido até" htmlFor="doc-valid"><Input id="doc-valid" type="date" value={valid} onChange={(e) => setValid(e.target.value)} /></Field>}
      {doc.versions.length > 0 && (
        <Section title="Versões" hint="Versões anteriores ficam guardadas.">
          <List>{[...doc.versions].reverse().map((v) => <Row key={v.v} title={`Versão ${v.v} · ${v.fileName}`} subtitle={`${bytes(v.size)} · ${dateTime(v.at)} · por ${personName(v.by)}${v.note ? ' · ' + v.note : ''}`} trailing={v.fileId ? <a className="text-[13px] font-semibold text-primary" href={`${API_URL}/api/files/${v.fileId}`} target="_blank" rel="noreferrer">Abrir</a> : undefined} />)}</List>
        </Section>
      )}
    </Sheet>
  )
}

export function Documentos() {
  const c = useCtx()
  const wards = wardsOf(c)
  const people = [c.userId, ...wards]
  const [who, setWho] = useState(wards.length && !activeGrants(c.db, c.userId).length ? wards[0] : c.userId)
  const [open, setOpen] = useState<string | null>(null)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'pessoa' && d.ownerId === who && canViewDocument(c, d))
  const todo = docs.filter((d) => d.status === 'pendente' || d.status === 'rejeitado' || d.status === 'vencido' || (d.validUntil && daysUntil(d.validUntil) <= 30 && d.status === 'aprovado'))
  const rest = docs.filter((d) => !todo.includes(d))
  const certs = c.db.certificates.filter((x) => x.personId === who)
  const go = useGo()
  return (
    <Screen title="Meus documentos" back subtitle="Envie, acompanhe a análise e renove antes do vencimento.">
      {people.length > 1 && <Chips value={who} onChange={setWho} options={people.map((id) => ({ value: id, label: id === c.userId ? 'Eu' : personName(id).split(' ')[0] }))} />}
      {todo.length > 0 && <Section title="Precisam de atenção"><List>{todo.map((d) => <DocRow key={d.id} d={d} onOpen={() => setOpen(d.id)} />)}</List></Section>}
      <Section title={todo.length ? 'Em dia' : 'Documentos'}>
        {rest.length ? <List>{rest.map((d) => <DocRow key={d.id} d={d} onOpen={() => setOpen(d.id)} />)}</List> : !todo.length && <Empty icon={<FileText />} title="Nenhum documento" text="Os documentos exigidos pelo seu perfil aparecem aqui." />}
      </Section>
      {certs.length > 0 && <Section title="Certificados liberados"><List>{certs.map((x) => <Row key={x.id} icon={<GraduationCap size={18} />} title={c.db.courses.find((k) => k.id === x.courseId)?.title} subtitle={x.code} onClick={() => go({ name: 'certificado', id: x.id })} />)}</List></Section>}
      <DocSheet doc={c.db.documents.find((d) => d.id === open) ?? null} onClose={() => setOpen(null)} />
    </Screen>
  )
}

// ---------------- Minhas atividades ----------------

type Activity = { id: string; icon: React.ReactNode; title: string; sub: string; due?: string; state: 'pendente' | 'andamento' | 'concluida'; go: () => void; pill?: React.ReactNode }

export function useActivities(): Activity[] {
  const c = useCtx()
  const go = useGo()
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
    const today = new Date().toISOString().slice(0, 10)
    c.db.plans.filter((p) => p.status === 'publicado' && p.athleteIds.includes(c.userId)).forEach((plan) => {
      c.db.sessions.filter((s) => s.planId === plan.id && s.date >= relDate(-3) && s.date <= relDate(3)).forEach((s) => {
        const ex = c.db.executions.find((e) => e.sessionId === s.id && e.athleteId === c.userId)
        out.push({ id: s.id, icon: <Dumbbell size={18} />, title: s.title, sub: `Treino · ${date(s.date)}`, due: s.date, state: ex ? 'concluida' : s.date <= today ? 'pendente' : 'andamento', go: () => go({ name: 'sessao', id: s.id }) })
      })
    })
    c.db.enrollments.filter((e) => people.includes(e.personId)).forEach((e) => {
      const course = c.db.courses.find((k) => k.id === e.courseId)!
      out.push({ id: e.id, icon: <GraduationCap size={18} />, title: course.title, sub: e.status === 'solicitada' ? 'Matrícula aguardando liberação' : e.status === 'concluida' ? 'Curso concluído' : `${e.completedLessonIds.length} aula(s) concluída(s)`, state: e.status === 'concluida' ? 'concluida' : 'andamento', go: () => go({ name: 'curso', id: e.courseId }) })
    })
    return out.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  }, [c.db, c.userId, c.actingInstitutionId])
}

export function MinhasAtividades() {
  const acts = useActivities()
  const [tab, setTab] = useState<Activity['state']>('pendente')
  const list = acts.filter((a) => a.state === tab)
  return (
    <Screen title="Minhas atividades" back subtitle="Solicitações, documentos, treinos e cursos em um só lugar.">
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

// ---------------- Minha instituição ----------------

export function MinhaInstituicao({ id }: { id?: string }) {
  const c = useCtx()
  const go = useGo()
  const setActing = useApp((s) => s.setActing)
  const toast = useApp((s) => s.toast)
  const insts = representedInstitutions(c.db, c.userId)
  const inst = c.db.institutions.find((i) => i.id === (id ?? c.actingInstitutionId ?? insts[0]?.id))
  const [open, setOpen] = useState<string | null>(null)
  const [tab, setTab] = useState<'vinculados' | 'documentos' | 'representantes'>('vinculados')
  if (!inst || (!insts.some((i) => i.id === inst.id) && !has(c, 1, 2))) return <Screen title="Minha instituição" back><Empty icon={<Building2 />} title="Sem representação" text="Somente representantes identificados acessam a área da instituição." /></Screen>
  const rep = c.db.representations.find((r) => r.personId === c.userId && r.institutionId === inst.id)
  const vincs = c.db.vinculos.filter((v) => v.institutionId === inst.id)
  const children = c.db.institutions.filter((i) => i.parentId === inst.id)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'instituicao' && d.ownerId === inst.id)
  const reps = c.db.representations.filter((r) => r.institutionId === inst.id)
  const left = inst.affiliation ? daysUntil(inst.affiliation.validUntil) : null
  return (
    <Screen title={inst.shortName} back eyebrow={INSTITUTION_TYPE[inst.type]} subtitle={inst.name}>
      <Card>
        <div className="flex flex-wrap items-center gap-2"><SituacaoPill s={inst.status} />{inst.affiliation && <Pill tone={left! <= 30 ? 'warn' : 'neutral'}>Filiação até {date(inst.affiliation.validUntil)}</Pill>}</div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[['Ativos', vincs.filter((v) => v.status === 'ativo').length], ['Em análise', vincs.filter((v) => v.status === 'pendente' || v.status === 'complementacao').length], [inst.type === 'federacao' ? 'Entidades' : 'Histórico', inst.type === 'federacao' ? children.length : vincs.filter((v) => v.status === 'inativo').length]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-surface-2 py-2"><div className="font-display text-[24px] font-bold tnum">{v}</div><div className="text-[12px] text-muted">{k}</div></div>
          ))}
        </div>
      </Card>
      {rep && (
        <Card>
          <div className="flex items-center gap-3">
            <ShieldCheck size={20} className="shrink-0 text-primary" />
            <div className="min-w-0 flex-1 text-[14px]"><b>{c.actingInstitutionId === inst.id ? 'Você está atuando em nome desta instituição' : 'Você atua em nome próprio'}</b><div className="text-[12.5px] text-muted">{rep.role} · cada ação registra o contexto escolhido</div></div>
          </div>
          <Button className="mt-3" full variant={c.actingInstitutionId === inst.id ? 'secondary' : 'primary'} onClick={() => { const next = c.actingInstitutionId === inst.id ? undefined : inst.id; setActing(next); toast(next ? `Atuando em nome de ${inst.shortName}` : 'Atuando em nome próprio', 'info') }}>{c.actingInstitutionId === inst.id ? 'Voltar a atuar em nome próprio' : `Atuar em nome de ${inst.shortName}`}</Button>
        </Card>
      )}
      {left != null && left <= 30 && <Banner tone="warn" title={`A filiação vence em ${left} dias`} action={<Button size="sm" onClick={() => go({ name: 'nova-demanda' })}>Solicitar renovação</Button>}>Envie a documentação para manter os vínculos ativos.</Banner>}
      <List>
        <Row icon={<Inbox size={18} />} title="Demandas da instituição" subtitle="Solicitações enviadas em nome da instituição" onClick={() => { if (rep) setActing(inst.id); go({ name: 'demandas' }) }} />
        {rep?.powers.includes('importar_lote') && <Row icon={<Upload size={18} />} title="Incluir participantes em lote" subtitle="Planilha com prévia e relatório" onClick={() => go({ name: 'importacao' })} />}
      </List>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'vinculados', label: 'Vinculados' }, { value: 'documentos', label: 'Documentos' }, { value: 'representantes', label: 'Representantes' }]} />
      {tab === 'vinculados' && (
        <>
          <p className="text-[12.5px] text-muted">A instituição vê os vínculos e a situação de cada participante. Dados pessoais, de saúde e de treino não aparecem aqui.</p>
          <List>{vincs.length ? vincs.map((v) => <Row key={v.id} leading={<PersonAvatar id={v.personId} size={36} />} title={personName(v.personId)} subtitle={`${KIND_LABEL[v.kind]}${v.category ? ' · ' + v.category : ''}`} trailing={<SituacaoPill s={v.status} />} onClick={() => go({ name: 'pessoa', id: v.personId })} chevron={false} />) : <Row title="Nenhum vínculo" />}</List>
          {children.length > 0 && <Section title="Entidades filiadas"><List>{children.map((i) => <Row key={i.id} icon={<Building2 size={18} />} title={i.shortName} subtitle={`${INSTITUTION_TYPE[i.type]} · ${i.city}/${i.uf}`} onClick={() => go({ name: 'instituicao', id: i.id })} trailing={<SituacaoPill s={i.status} />} />)}</List></Section>}
        </>
      )}
      {tab === 'documentos' && (<>
        <List>{docs.length ? docs.map((d) => <DocRow key={d.id} d={d} onOpen={() => setOpen(d.id)} />) : <Row title="Nenhum documento" />}</List>
        <DocSheet doc={c.db.documents.find((d) => d.id === open) ?? null} onClose={() => setOpen(null)} />
      </>)}
      {tab === 'representantes' && <List>{reps.map((r) => <Row key={r.id} leading={<PersonAvatar id={r.personId} size={36} />} title={personName(r.personId)} subtitle={`${r.role} · desde ${date(r.start)}`} meta={r.powers.map((p) => <Pill key={p}>{POWER[p] ?? p}</Pill>)} />)}</List>}
    </Screen>
  )
}

const POWER: Record<string, string> = { gerir_vinculos: 'Vínculos', enviar_demandas: 'Demandas', ver_indicadores: 'Indicadores', importar_lote: 'Importação', enviar_comunicados: 'Comunicados', ver_cadastro: 'Ver cadastro', ver_treinos: 'Ver treinos', ver_execucoes: 'Ver execuções', abrir_demandas: 'Abrir demandas', assinar_documentos: 'Assinar documentos', ver_saude: 'Dados de saúde' }

// ---------------- Representação ----------------

export function Representacao() {
  const c = useCtx()
  const go = useGo()
  const asHolder = c.db.guardianships.filter((g) => g.holderId === c.userId)
  const asSubject = c.db.guardianships.filter((g) => g.subjectId === c.userId)
  const reps = c.db.representations.filter((r) => r.personId === c.userId)
  const block = (g: typeof asHolder[number], other: string) => (
    <Card key={g.id}>
      <div className="flex items-center gap-3">
        <PersonAvatar id={other} size={42} />
        <div className="min-w-0 flex-1"><div className="font-semibold">{personName(other)}</div><div className="text-[13px] text-muted">{g.relation}</div></div>
        <SituacaoPill s={g.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">{g.powers.map((p) => <Pill key={p} tone="primary">{POWER[p] ?? p}</Pill>)}</div>
      <div className="mt-2 text-[12.5px] text-muted">Vigência: {date(g.start)} → {g.end ? date(g.end) : 'indeterminada'}</div>
    </Card>
  )
  return (
    <Screen title="Representação" back subtitle="Responsáveis e comissão técnica são relações com poderes e vigência definidos. Senhas nunca são compartilhadas.">
      {asHolder.length > 0 && <Section title="Pessoas que você representa ou acompanha">{asHolder.map((g) => block(g, g.subjectId))}</Section>}
      {asHolder.some((g) => g.kind === 'responsavel') && <Button variant="secondary" onClick={() => go({ name: 'documentos' })} icon={<Baby size={17} />}>Documentos de quem você representa</Button>}
      {asSubject.length > 0 && <Section title="Quem pode ver seus dados" hint="Revogar um vínculo encerra o acesso, inclusive dados guardados no aparelho.">{asSubject.map((g) => block(g, g.holderId))}</Section>}
      {reps.length > 0 && <Section title="Instituições">{reps.map((r) => <Card key={r.id} onClick={() => go({ name: 'minha-instituicao', id: r.institutionId })}><div className="flex items-center gap-3"><Building2 size={20} className="text-primary" /><div className="min-w-0 flex-1"><div className="font-semibold">{instName(r.institutionId)}</div><div className="text-[13px] text-muted">{r.role}</div></div><ChevronRight size={18} className="text-muted" /></div></Card>)}</Section>}
      {!asHolder.length && !asSubject.length && !reps.length && <Empty icon={<Users />} title="Nenhuma representação" text="Quando houver responsável legal, comissão técnica ou representação institucional, aparece aqui." />}
    </Screen>
  )
}

export { KIND_LABEL, POWER }
export type { ProfileId }
export { scopeInstitutionIds }
