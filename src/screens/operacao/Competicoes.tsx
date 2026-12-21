import { useDesktop } from '../../ui/useDesktop'
// Competições: inscrição, convocação, escala de arbitragem e resultados.
import { useState } from 'react'
import { CalendarDays, Gavel, MapPin, Medal, Pencil, Plus, Trophy } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { SETOR, canEnter, canManageCompetitions, has, inSector, wardsOf } from '../../data/permissions'
import { UFS } from '../../data/labels'
import { entryOptions } from '../../domain/operacao'
import type { Competition, Entry } from '../../data/types'
import { Banner, Button, Card, Chips, ConfirmSheet, Empty, Field, Grid, Input, KV, List, Pill, Row, Screen, Section, Segmented, Select, Sheet, Textarea } from '../../ui'
import { PersonAvatar, instName, personName } from '../../ui/domain'
import { date, dateShort, daysUntil } from '../../data/util'

const LEVEL: Record<Competition['level'], string> = { estadual: 'Estadual', nacional: 'Nacional', internacional: 'Internacional' }
const today = () => new Date().toISOString().slice(0, 10)
const isOpen = (k: Competition) => k.status === 'aberta' && k.entriesUntil >= today()
const period = (k: Competition) => (k.start === k.end ? date(k.start) : `${dateShort(k.start)} a ${date(k.end)}`)
const StatusPill = ({ k }: { k: Competition }) => isOpen(k) ? <Pill tone="ok">Inscrições até {dateShort(k.entriesUntil)}</Pill> : <Pill>{k.status === 'realizada' ? 'Realizada' : 'Inscrições encerradas'}</Pill>

export function Competicoes() {
  const c = useCtx()
  const go = useGo()
  const [tab, setTab] = useState<'proximas' | 'realizadas'>('proximas')
  const [edit, setEdit] = useState(false)
  const people = [c.userId, ...wardsOf(c)]
  const list = c.db.competitions.filter((k) => (tab === 'realizadas') === (k.end < today())).sort((a, b) => (tab === 'realizadas' ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)))
  return (
    <Screen title="Competições" back subtitle="Calendário, inscrições, convocações e resultados."
      footer={canManageCompetitions(c) ? <Button full icon={<Plus size={18} />} onClick={() => setEdit(true)}>Nova competição</Button> : undefined}>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'proximas', label: 'Próximas' }, { value: 'realizadas', label: 'Realizadas' }]} />
      {list.length ? <Grid>{list.map((k) => {
        const mine = c.db.entries.filter((e) => e.competitionId === k.id && people.includes(e.personId) && e.status !== 'recusada')
        const ref = k.referees.find((r) => r.personId === c.userId)
        const asks = c.db.entries.filter((e) => e.competitionId === k.id && e.status === 'solicitada' && canEnter(c, e.personId, k.level)).length
        return (
          <Card key={k.id} onClick={() => go({ name: 'competicao', id: k.id })}>
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold text-gold-ink"><Trophy size={21} /></span>
              <div className="min-w-0 flex-1"><div className="font-display text-[19px] font-semibold leading-tight">{k.name}</div><div className="mt-0.5 text-[13px] text-muted">{LEVEL[k.level]}{k.uf ? ` · ${k.uf}` : ''} · {k.city} · {period(k)}</div>
                <div className="mt-2 flex flex-wrap gap-1.5"><StatusPill k={k} />{mine.map((e) => <Pill key={e.id} tone={e.status === 'inscrita' ? 'primary' : 'warn'}>{e.personId === c.userId ? '' : `${personName(e.personId).split(' ')[0]}: `}{e.result ? `${e.result.total} kg` : e.called ? 'Convocação' : e.status === 'inscrita' ? 'Inscrição confirmada' : 'Aguarda a entidade'}</Pill>)}{ref && <Pill tone="info">{ref.role}</Pill>}{asks > 0 && <Pill tone="warn">{asks} pedido(s) para responder</Pill>}</div>
              </div>
            </div>
          </Card>
        )
      })}</Grid> : <Empty icon={<Trophy />} title={tab === 'proximas' ? 'Nenhuma competição marcada' : 'Nenhuma competição realizada'} />}
      {edit && <EditarCompeticao onClose={() => setEdit(false)} />}
    </Screen>
  )
}

function EditarCompeticao({ k, onClose }: { k?: Competition; onClose: () => void }) {
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [f, setF] = useState({ name: k?.name ?? '', level: k?.level ?? ('estadual' as Competition['level']), uf: k?.uf ?? 'RJ', city: k?.city ?? '', start: k?.start ?? '', end: k?.end ?? '', entriesUntil: k?.entriesUntil ?? '', status: k?.status ?? ('aberta' as Competition['status']) })
  const ok = f.name.trim().length >= 5 && f.city.trim() && f.start && f.end >= f.start && f.entriesUntil && f.entriesUntil <= f.start
  return (
    <Sheet open onClose={onClose} title={k ? 'Editar competição' : 'Nova competição'} footer={<Button full disabled={!ok} onClick={() => { if (act('saveCompetition', { ...f, id: k?.id }) !== false) { toast('Competição salva'); onClose() } }}>Salvar</Button>}>
      <Field label="Nome" htmlFor="cp-name"><Input id="cp-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <div className="grid grid-cols-[1fr_96px] gap-3">
        <Field label="Nível" htmlFor="cp-level"><Select id="cp-level" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value as Competition['level'] })}>{Object.entries(LEVEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        {f.level === 'estadual' && <Field label="UF" htmlFor="cp-uf"><Select id="cp-uf" value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value })}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>}
      </div>
      <Field label="Cidade" htmlFor="cp-city"><Input id="cp-city" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Cidade/UF" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Início" htmlFor="cp-start"><Input id="cp-start" type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value, end: f.end || e.target.value })} /></Field>
        <Field label="Fim" htmlFor="cp-end"><Input id="cp-end" type="date" min={f.start} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
      </div>
      <Field label="Inscrições até" htmlFor="cp-until" hint="Até o dia do início."><Input id="cp-until" type="date" max={f.start} value={f.entriesUntil} onChange={(e) => setF({ ...f, entriesUntil: e.target.value })} /></Field>
      {k && <Field label="Situação" htmlFor="cp-status"><Select id="cp-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Competition['status'] })}><option value="aberta">Inscrições abertas</option><option value="encerrada">Inscrições encerradas</option><option value="realizada">Realizada</option></Select></Field>}
    </Sheet>
  )
}

export function CompeticaoView({ id }: { id: string }) {
  const c = useCtx()
  const pc = useDesktop()
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const k = c.db.competitions.find((x) => x.id === id)
  const [edit, setEdit] = useState(false)
  const [enter, setEnter] = useState<{ personId: string; weight: string } | null>(null)
  const [result, setResult] = useState<{ e: Entry; bodyweight: string; snatch: string; cleanJerk: string; place: string } | null>(null)
  const [referee, setReferee] = useState<{ personId: string; role: string } | null>(null)
  const [acting, setActing] = useState<string | null>(null)
  const [cancel, setCancel] = useState<Entry | null>(null)
  const [cat, setCat] = useState('todas')
  if (!k) return <Screen title="Competição" back><Empty icon={<Trophy />} title="Competição não encontrada" /></Screen>
  const manage = canManageCompetitions(c)
  const caller = manage || inSector(c, SETOR.tecnico)
  const self = [c.userId, ...wardsOf(c)]
  const entries = c.db.entries.filter((e) => e.competitionId === k.id && e.status !== 'recusada')
  const confirmed = entries.filter((e) => e.status === 'inscrita').sort((a, b) => (b.result?.total ?? 0) - (a.result?.total ?? 0) || personName(a.personId).localeCompare(personName(b.personId)))
  const asks = entries.filter((e) => e.status === 'solicitada' && (canEnter(c, e.personId, k.level) || self.includes(e.personId)))
  const cats = [...new Set(confirmed.map((e) => e.weightCategory))].sort((a, b) => parseInt(a.replace('+', '9')) - parseInt(b.replace('+', '9')))
  const shown = confirmed.filter((e) => cat === 'todas' || e.weightCategory === cat)
  const started = k.start <= today()
  // Quem pode ser inscrito agora por esta pessoa.
  const able = (isOpen(k) || (manage && k.status === 'aberta')) ? c.db.people.filter((p) => {
    if (!p.birth || p.status !== 'ativo' || entries.some((e) => e.personId === p.id)) return false
    const v = c.db.vinculos.find((x) => x.personId === p.id && x.status === 'ativo' && (x.kind === 'atleta' || x.kind === 'iniciante'))
    if (!v || (k.uf && c.db.institutions.find((i) => i.id === v.institutionId)?.uf !== k.uf)) return false
    return self.includes(p.id) || canEnter(c, p.id, k.level)
  }) : []
  const who = enter && c.db.people.find((p) => p.id === enter.personId)
  const opts = who && entryOptions(who, k)
  const start = (personId: string) => { const p = c.db.people.find((x) => x.id === personId); setEnter({ personId, weight: p ? entryOptions(p, k).suggested : '' }) }
  const direct = !!enter && canEnter(c, enter.personId, k.level)
  const refs = c.db.grants.filter((g) => g.profile === 6 && g.status === 'ativo')
  const myRef = k.referees.find((r) => r.personId === c.userId)
  const num = (s: string) => Number(s.replace(',', '.'))
  const arbitragem = (<>
      <Section title="Arbitragem" action={manage ? <Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => setReferee({ personId: refs.find((g) => !k.referees.some((r) => r.personId === g.personId))?.personId ?? '', role: 'Árbitro lateral' })}>Escalar</Button> : undefined}>
        {k.referees.length ? <List>{k.referees.map((r) => <Row key={r.personId} leading={<PersonAvatar id={r.personId} size={38} />} title={personName(r.personId)} subtitle={r.role} meta={r.actedAt ? <Pill tone="ok">Atuação registrada</Pill> : undefined} trailing={manage && !r.actedAt ? <button className="text-[13px] font-semibold text-danger" onClick={() => { act('setReferee', { competitionId: k.id, personId: r.personId, role: '' }) }}>Retirar</button> : undefined} />)}</List> : <Empty icon={<Gavel />} title="Escala ainda não definida" />}
      </Section>
  </>)
  return (
    <Screen title={k.name} back aside={pc ? arbitragem : undefined} eyebrow={`${LEVEL[k.level]}${k.uf ? ` · ${k.uf}` : ''}`} actions={manage ? <Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit(true)}>Editar</Button> : undefined}
      footer={able.length ? <Button full icon={<Plus size={18} />} onClick={() => start(able[0].id)}>{able.length === 1 && self.includes(able[0].id) ? (able[0].id === c.userId ? 'Pedir inscrição' : `Inscrever ${personName(able[0].id).split(' ')[0]}`) : 'Inscrever atleta'}</Button> : undefined}>
      <Card>
        <div className="flex flex-col gap-2 text-[14px]"><span className="flex items-center gap-2"><CalendarDays size={17} className="text-muted" />{period(k)}{!started && ` · em ${daysUntil(k.start)} dias`}</span><span className="flex items-center gap-2"><MapPin size={17} className="text-muted" />{k.city}</span></div>
        <div className="mt-3"><StatusPill k={k} /></div>
      </Card>
      {myRef && (
        <Card className="!border-primary">
          <div className="flex items-center gap-3"><Gavel size={20} className="shrink-0 text-primary" /><div className="min-w-0 flex-1"><div className="font-semibold">Você está na escala: {myRef.role}</div><div className="text-[13px] text-muted">{myRef.actedAt ? `Atuação registrada em ${date(myRef.actedAt)}` : started ? 'Registre a sua atuação.' : 'Depois do evento, registre a sua atuação aqui.'}</div></div></div>
          {started && !myRef.actedAt && <Button className="mt-3" full onClick={() => setActing('')}>Registrar atuação</Button>}
        </Card>
      )}
      {asks.length > 0 && <Section title="Pedidos de inscrição">{asks.map((e) => (
        <Card key={e.id}>
          <div className="flex items-center gap-3"><PersonAvatar id={e.personId} size={40} /><div className="min-w-0 flex-1"><div className="font-semibold">{personName(e.personId)}</div><div className="text-[13px] text-muted">{e.weightCategory} · {e.ageCategory} · {instName(e.institutionId)}</div></div></div>
          {canEnter(c, e.personId, k.level) ? <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => { if (act('answerEntry', { id: e.id, ok: true }) !== false) toast('Inscrição confirmada') }}>Confirmar</Button><Button size="sm" variant="secondary" className="!text-danger" onClick={() => { if (act('answerEntry', { id: e.id, ok: false }) !== false) toast('Pedido recusado', 'info') }}>Recusar</Button></div> : <p className="mt-2 text-[13px] text-muted">Aguarda a confirmação da entidade.</p>}
        </Card>
      ))}</Section>}
      <Section title={confirmed.some((e) => e.result) ? 'Resultados' : `Inscritos · ${confirmed.length}`}>
        {cats.length > 1 && <Chips value={cat} onChange={setCat} options={[{ value: 'todas', label: 'Todas' }, ...cats.map((x) => ({ value: x, label: x }))]} />}
        {shown.length ? <List>{shown.map((e) => (
          <Row key={e.id} leading={<PersonAvatar id={e.personId} size={38} />} title={personName(e.personId)} subtitle={`${e.weightCategory} · ${e.ageCategory} · ${instName(e.institutionId)}`}
            meta={<>
              {e.called && <Pill tone="gold">Convocação</Pill>}
              {e.result && <span className="text-[13px] tnum"><b>{e.result.total} kg</b> · {e.result.snatch} + {e.result.cleanJerk}{e.result.place ? ` · ${e.result.place}º lugar` : ''}</span>}
              {caller && !e.result && !started && <button className="text-[13px] font-semibold text-primary" onClick={() => { act('callAthlete', { id: e.id, called: !e.called }) }}>{e.called ? 'Cancelar convocação' : 'Convocar'}</button>}
              {manage && started && <button className="text-[13px] font-semibold text-primary" onClick={() => setResult({ e, bodyweight: e.result ? String(e.result.bodyweight).replace('.', ',') : '', snatch: String(e.result?.snatch ?? ''), cleanJerk: String(e.result?.cleanJerk ?? ''), place: String(e.result?.place ?? '') })}>{e.result ? 'Corrigir resultado' : 'Lançar resultado'}</button>}
              {!e.result && !started && canEnter(c, e.personId, k.level) && <button className="text-[13px] font-semibold text-danger" onClick={() => setCancel(e)}>Cancelar inscrição</button>}
            </>} />
        ))}</List> : <Empty icon={<Medal />} title="Ninguém inscrito ainda" />}
      </Section>
      {!pc && arbitragem}

      {edit && <EditarCompeticao k={k} onClose={() => setEdit(false)} />}
      <Sheet open={!!enter} onClose={() => setEnter(null)} title={direct ? 'Inscrever atleta' : 'Pedir inscrição'} description={direct ? undefined : 'A entidade ou o treinador confirma a inscrição.'}
        footer={<Button full disabled={!enter?.weight} onClick={() => { if (enter && act('enterCompetition', { competitionId: k.id, personId: enter.personId, weightCategory: enter.weight }) !== false) { toast(direct ? 'Inscrição confirmada' : 'Pedido enviado à entidade'); setEnter(null) } }}>{direct ? 'Confirmar inscrição' : 'Enviar pedido'}</Button>}>
        {enter && opts && (<>
          {able.length > 1 && <Field label="Atleta" htmlFor="en-who"><Select id="en-who" value={enter.personId} onChange={(e) => start(e.target.value)}>{able.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
          <KV items={[['Categoria de idade', opts.age || 'Falta a data de nascimento'], ['Peso atual', who?.weight ? `${String(who.weight.kg).replace('.', ',')} kg em ${date(who.weight.at)}` : 'Sem pesagem']]} />
          <Field label="Categoria de peso" htmlFor="en-cat" hint="A pesagem oficial confirma a categoria."><Select id="en-cat" value={enter.weight} onChange={(e) => setEnter({ ...enter, weight: e.target.value })}>{opts.options.map((o) => <option key={o}>{o}</option>)}</Select></Field>
          {c.db.grants.some((g) => g.personId === enter.personId && g.profile === 3 && g.status === 'ativo') && <Banner tone="info" title="Passa de Iniciante a Atleta">Na confirmação, o perfil muda para Atleta e o certificado do curso antidopagem passa a ser exigido.</Banner>}
        </>)}
      </Sheet>
      <Sheet open={!!result} onClose={() => setResult(null)} title="Lançar resultado" description={result ? personName(result.e.personId) : ''}
        footer={<Button full disabled={!result || !num(result.bodyweight)} onClick={() => { if (result && act('recordResult', { id: result.e.id, bodyweight: num(result.bodyweight), snatch: num(result.snatch || '0'), cleanJerk: num(result.cleanJerk || '0'), place: result.place ? num(result.place) : undefined }) !== false) { toast('Resultado publicado'); setResult(null) } }}>Publicar</Button>}>
        {result && (<>
          <Field label="Pesagem oficial (kg)" htmlFor="rs-bw" hint="Atualiza o peso e a categoria do atleta."><Input id="rs-bw" inputMode="decimal" value={result.bodyweight} onChange={(e) => setResult({ ...result, bodyweight: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Arranco" htmlFor="rs-sn"><Input id="rs-sn" inputMode="numeric" value={result.snatch} onChange={(e) => setResult({ ...result, snatch: e.target.value })} /></Field>
            <Field label="Arremesso" htmlFor="rs-cj"><Input id="rs-cj" inputMode="numeric" value={result.cleanJerk} onChange={(e) => setResult({ ...result, cleanJerk: e.target.value })} /></Field>
            <Field label="Colocação" htmlFor="rs-pl" optional><Input id="rs-pl" inputMode="numeric" value={result.place} onChange={(e) => setResult({ ...result, place: e.target.value })} /></Field>
          </div>
        </>)}
      </Sheet>
      <Sheet open={!!referee} onClose={() => setReferee(null)} title="Escalar árbitro" footer={<Button full disabled={!referee?.personId || !referee.role.trim()} onClick={() => { if (referee && act('setReferee', { competitionId: k.id, ...referee }) !== false) { toast('Escala atualizada'); setReferee(null) } }}>Escalar</Button>}>
        {referee && (<>
          <Field label="Árbitro" htmlFor="rf-who"><Select id="rf-who" value={referee.personId} onChange={(e) => setReferee({ ...referee, personId: e.target.value })}><option value="">Escolha</option>{refs.map((g) => <option key={g.id} value={g.personId}>{personName(g.personId)} · {g.data?.nivel ?? 'nível não informado'}</option>)}</Select></Field>
          <Field label="Função" htmlFor="rf-role"><Input id="rf-role" value={referee.role} onChange={(e) => setReferee({ ...referee, role: e.target.value })} /></Field>
        </>)}
      </Sheet>
      <Sheet open={acting != null} onClose={() => setActing(null)} title="Registrar atuação" footer={<Button full onClick={() => { if (act('registerActing', { competitionId: k.id, note: acting || undefined }) !== false) { toast('Atuação registrada'); setActing(null) } }}>Registrar</Button>}>
        <Field label="Observações" htmlFor="ac-note" optional><Textarea id="ac-note" value={acting ?? ''} onChange={(e) => setActing(e.target.value)} placeholder="Ex.: atuei nas categorias femininas." /></Field>
      </Sheet>
      <ConfirmSheet open={!!cancel} onClose={() => setCancel(null)} title="Cancelar inscrição?" description={cancel ? `${personName(cancel.personId)} · ${cancel.weightCategory}` : ''} confirmLabel="Cancelar inscrição" tone="danger" onConfirm={() => { if (cancel && act('answerEntry', { id: cancel.id, ok: false }) !== false) toast('Inscrição cancelada', 'info') }} />
      {!manage && has(c, 6) && !myRef && <p className="text-[12.5px] text-muted">A escala de arbitragem é definida pelo setor Operacional.</p>}
    </Screen>
  )
}
