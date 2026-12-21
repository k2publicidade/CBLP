// Atendimentos do profissional auxiliar. Visíveis só para quem atendeu, o atleta e o responsável.
import { useState } from 'react'
import { ClipboardPlus, Lock, Stethoscope } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { attendedBy, has } from '../../data/permissions'
import { sportCategory } from '../../data/categorias'
import { Button, Card, Empty, Field, Input, List, Row, Screen, Section, Select, Sheet, Textarea } from '../../ui'
import { PersonAvatar, personName } from '../../ui/domain'
import { date } from '../../data/util'

const KINDS = ['Consulta', 'Avaliação', 'Sessão', 'Retorno', 'Orientação']

export function Atendimentos() {
  const c = useCtx()
  const go = useGo()
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const pro = has(c, 7)
  const athletes = pro ? attendedBy(c) : []
  const today = new Date().toISOString().slice(0, 10)
  const blank = { athleteId: athletes[0] ?? '', kind: KINDS[0], at: today, notes: '' }
  const [f, setF] = useState<typeof blank | null>(null)
  const list = [...c.db.attendances].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Screen title="Atendimentos" back subtitle="Só o profissional, o atleta e o responsável veem estes registros."
      footer={pro && athletes.length ? <Button full icon={<ClipboardPlus size={18} />} onClick={() => setF(blank)}>Registrar atendimento</Button> : undefined}>
      {pro && <Section title="Atletas que você atende" action={<Button variant="ghost" size="sm" onClick={() => go({ name: 'vinculos' })}>Incluir</Button>}>{athletes.length ? <List>{athletes.map((id) => <Row key={id} leading={<PersonAvatar id={id} size={38} />} title={personName(id)} subtitle={sportCategory(c.db.people.find((p) => p.id === id))} onClick={() => go({ name: 'atleta-treino', personId: id })} />)}</List> : <Empty icon={<Stethoscope />} title="Nenhum atleta vinculado" text="Peça o vínculo pela matrícula. Vale depois do aceite do atleta ou do responsável." />}</Section>}
      <Section title="Registros">
        {list.length ? list.map((a) => (
          <Card key={a.id}>
            <div className="flex items-center gap-3"><PersonAvatar id={a.professionalId === c.userId ? a.athleteId : a.professionalId} size={38} /><div className="min-w-0 flex-1"><div className="font-semibold">{personName(a.professionalId === c.userId ? a.athleteId : a.professionalId)}</div><div className="text-[13px] text-muted">{a.kind} · {date(a.at)}{a.professionalId !== c.userId && a.athleteId !== c.userId ? ` · ${personName(a.athleteId)}` : ''}</div></div><Lock size={15} className="text-muted" aria-label="Restrito" /></div>
            <p className="mt-2.5 whitespace-pre-wrap text-[14.5px] leading-snug">{a.notes}</p>
          </Card>
        )) : <Empty icon={<Stethoscope />} title="Nenhum atendimento registrado" />}
      </Section>
      <Sheet open={!!f} onClose={() => setF(null)} title="Registrar atendimento" footer={<Button full disabled={!f || f.notes.trim().length < 3 || !f.at || f.at > today} onClick={() => { if (f && act('addAttendance', f) !== false) { toast('Atendimento registrado'); setF(null) } }}>Salvar</Button>}>
        {f && (<>
          <Field label="Atleta" htmlFor="at-who"><Select id="at-who" value={f.athleteId} onChange={(e) => setF({ ...f, athleteId: e.target.value })}>{athletes.map((id) => <option key={id} value={id}>{personName(id)}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo" htmlFor="at-kind"><Select id="at-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Field>
            <Field label="Data" htmlFor="at-date"><Input id="at-date" type="date" max={today} value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} /></Field>
          </div>
          <Field label="Anotações" htmlFor="at-notes" hint="O atleta e o responsável também leem."><Textarea id="at-notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </>)}
      </Sheet>
    </Screen>
  )
}
