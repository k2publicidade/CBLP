import { useState } from 'react'
import { AlertTriangle, Check, FileText, Link2, Pencil, Plus, Send, ShieldCheck, Users } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { allGrants, ownInstitutions, wardsOf } from '../../data/permissions'
import { PROFILES, SITUACAO, SITUACAO_HINT } from '../../data/labels'
import { PROFILE_FIELDS, isMinor, personDocs } from '../../data/campos'
import { sportCategory } from '../../data/categorias'
import { docProblems, fieldProblems, linkConfirmed, mainGrant, personProblems } from '../../domain/cadastro'
import type { Person, RoleGrant, Situacao } from '../../data/types'
import { Banner, Button, Card, Chips, Field, KV, List, Pill, Row, Screen, Section, Sheet, Textarea, Timeline } from '../../ui'
import { PersonAvatar, SituacaoPill, instName, personName } from '../../ui/domain'
import { age, cx, date, dateTime, firstName, maskCpf } from '../../data/util'
import { PersonFields, ProfileFields, badField, type PersonForm } from './campos'

/** Onde o cadastro está: enviado, vínculo, análise e aprovação. */
export function Etapas({ status, linked, needsLink = true }: { status: Situacao; linked: boolean; needsLink?: boolean }) {
  const steps = [
    { label: 'Enviado', done: true },
    ...(needsLink ? [{ label: 'Vínculo confirmado', done: linked }] : []),
    { label: 'Em análise', done: status === 'em_analise' || status === 'ativo' },
    { label: 'Aprovado', done: status === 'ativo' },
  ]
  const now = steps.findIndex((s) => !s.done)
  return (
    <ol className="flex" aria-label="Etapas do cadastro">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex-1 text-center" aria-current={i === now ? 'step' : undefined}>
          {i > 0 && <span className={cx('absolute right-1/2 top-[13px] h-0.5 w-full', s.done ? 'bg-ok' : 'bg-line')} aria-hidden />}
          <span className={cx('relative z-[1] mx-auto grid size-7 place-items-center rounded-full text-[12.5px] font-bold', s.done ? 'bg-ok text-white' : i === now ? 'border-2 border-primary bg-surface text-primary' : 'border border-line bg-surface text-muted')}>{s.done ? <Check size={15} /> : i + 1}</span>
          <span className={cx('mt-1.5 block px-1 text-[11.5px] leading-tight', i === now ? 'font-semibold' : 'text-muted')}>{s.label}</span>
        </li>
      ))}
    </ol>
  )
}

const or = (s?: string) => s || 'Não informado'
export function identityRows(p: Person, reveal = false): [string, React.ReactNode][] {
  return [
    ['Nome', p.name], ...(p.socialName ? [['Nome social', p.socialName] as [string, string]] : []),
    ['Nascimento', p.birth ? `${date(p.birth)} · ${age(p.birth)} anos` : 'Não informado'],
    ['Sexo (competição)', p.gender === 'F' ? 'Feminino' : p.gender === 'M' ? 'Masculino' : 'Não informado'],
    ...(p.foreigner ? [['Documento', 'Estrangeiro, identificado pelo passaporte'] as [string, string]] : [['CPF', reveal ? or(p.cpf) : maskCpf(p.cpf)], ['RG', p.rg ? `${p.rg} ${p.rgIssuer ?? ''}` : 'Não informado']] as [string, string][]),
    ['Passaporte', p.passport ?? 'Pendente'], ['Naturalidade', or(p.birthplace)], ['Nacionalidade', or(p.nationality)], ['Filiação', [p.parent1, p.parent2].filter(Boolean).join(' e ') || 'Não informada'],
  ]
}
export const contactRows = (p: Person): [string, React.ReactNode][] => [['Celular', or(p.phone)], ['E-mail', or(p.email)], ['Endereço', [p.address, p.zip].filter(Boolean).join(' · ') || 'Não informado'], ['Município', p.city ? `${p.city}/${p.uf}` : or(p.uf)], ['Emergência', p.emergency ? `${p.emergency.name} (${p.emergency.relation}) · ${p.emergency.phone}` : 'Não informado']]
export const profileRows = (g: RoleGrant): [string, React.ReactNode][] => PROFILE_FIELDS[g.profile].filter((f) => g.data?.[f.key]).map((f) => [f.label, f.kind === 'date' ? date(g.data![f.key]) : g.data![f.key]])

const formOf = (p: Person): PersonForm => { const { name, socialName, birth, email, phone, city, uf, gender, foreigner, cpf, passport, rg, rgIssuer, birthplace, nationality, parent1, parent2, zip, address, emergency, guardian } = p; return { name, socialName, birth, email, phone, city, uf, gender, foreigner, cpf, passport, rg, rgIssuer, birthplace, nationality, parent1, parent2, zip, address, emergency, guardian } }

/** Edição do cadastro. `full` libera a identificação (cadastro ainda não aprovado, com exigência ou pela Secretaria). */
export function EditarCadastro({ p, grant, full, onClose }: { p: Person; grant?: RoleGrant; full: boolean; onClose: () => void }) {
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [f, setF] = useState<PersonForm>(formOf(p))
  const [data, setData] = useState<Record<string, string>>({ ...grant?.data })
  const profile = grant?.profile
  const own = profile && profile >= 3 && profile <= 7
  const problems = [...personProblems({ ...p, ...f }, own ? profile : undefined), ...(own ? fieldProblems(profile, data) : [])]
  const bad = badField(true, problems)
  const save = () => {
    if (act('updatePerson', { id: p.id, patch: f }) === false) return
    if (full && own && grant && act('updateGrantData', { grantId: grant.id, data }) === false) return
    toast('Cadastro atualizado'); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={full ? 'Editar cadastro' : 'Contato e endereço'} description={full ? undefined : 'O e-mail é o do seu acesso: confira antes de salvar.'} footer={<Button full onClick={save}>Salvar</Button>}>
      {full ? (<>
        <PersonFields id="mc" v={f} set={(x) => setF((o) => ({ ...o, ...x }))} profile={profile} bad={bad} contact />
        {own && <ProfileFields id="mc-pf" profile={profile} data={data} set={setData} bad={bad} />}
      </>) : <PersonFields id="mc" v={f} set={(x) => setF((o) => ({ ...o, ...x }))} profile={profile} bad={bad} contact only="contato" />}
    </Sheet>
  )
}

export function MeuCadastro() {
  const c = useCtx()
  const go = useGo()
  const act = useApp((s) => s.act)
  const createDemand = useApp((s) => s.createDemand)
  const toast = useApp((s) => s.toast)
  const people = [c.userId, ...wardsOf(c)]
  const [who, setWho] = useState(c.userId)
  const [edit, setEdit] = useState(false)
  const [fix, setFix] = useState<string | null>(null)
  const p = c.db.people.find((x) => x.id === who)!
  const grants = allGrants(c.db, p.id)
  const main = mainGrant(c.db, p.id)
  const institution = ownInstitutions(c.db, p.id).find((i) => i.status !== 'ativo')
  const open = p.status === 'pendente' || p.status === 'complementacao'
  const reason = p.statusHistory.at(-1)?.reason
  const own = main && main.profile <= 7
  const missing = own ? [...personProblems(p, main.profile, main.data), ...docProblems(c.db, p.id, personDocs(p, main.profile), true).map((d) => d.type)] : []
  const missingDocs = own ? docProblems(c.db, p.id, personDocs(p, main.profile), true).length : 0
  const linked = linkConfirmed(c.db, p.id)
  const cat = grants.some((g) => g.profile === 3 || g.profile === 4) ? sportCategory(p) : ''

  return (
    <Screen title={who === c.userId ? 'Meu cadastro' : 'Cadastro'} back layout="columns"
      footer={p.status === 'complementacao' && own ? <Button full icon={<Send size={17} />} disabled={missing.length > 0} onClick={() => { if (act('resubmit', { kind: 'pessoa', id: p.id }) !== false) toast('Cadastro reenviado para análise') }}>Reenviar para análise</Button> : undefined}>
      {people.length > 1 && <div className="pc-full"><Chips value={who} onChange={setWho} options={people.map((id) => ({ value: id, label: id === c.userId ? 'Eu' : firstName(personName(id)) }))} /></div>}
      <Card>
        <div className="flex items-center gap-3">
          <PersonAvatar id={p.id} size={56} />
          <div className="min-w-0 flex-1"><div className="font-display text-[21px] font-bold leading-tight">{p.socialName || p.name}</div><div className="font-mono text-[12.5px] text-muted">{p.cblpId}</div></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2"><SituacaoPill s={p.status} /><span className="text-[12.5px] text-muted">desde {date(p.statusHistory.at(-1)?.at)}</span>{p.pendencies?.map((x) => <Pill key={x} tone="warn">{x} pendente</Pill>)}</div>
        <p className="mt-2 text-[13px] leading-snug text-muted">{SITUACAO_HINT[p.status]}</p>
        {['pendente', 'em_analise', 'complementacao'].includes(p.status) && main && <div className="mt-4"><Etapas status={p.status} linked={linked && !institution} needsLink={main.profile >= 3 && main.profile !== 7} /></div>}
      </Card>

      {institution && main && main.profile >= 8 && <Banner tone="info" title={`Acompanhe pelo cadastro da instituição`} action={<Button size="sm" onClick={() => go({ name: 'minha-instituicao', id: institution.id })}>Abrir {institution.shortName}</Button>}>O representante é aprovado junto com a instituição.</Banner>}
      {p.status === 'complementacao' && own && (
        <Banner tone="warn" title="O que corrigir" action={missing.length ? <div className="flex flex-wrap gap-2">{missing.length > missingDocs && <Button size="sm" onClick={() => setEdit(true)}>Corrigir dados</Button>}{missingDocs > 0 && <Button size="sm" variant={missing.length > missingDocs ? 'secondary' : 'primary'} onClick={() => go({ name: 'documentos' })}>Enviar documentos ({missingDocs})</Button>}</div> : undefined}>
          {reason && <span className="block font-medium text-ink">{reason}</span>}
          {missing.length ? <span className="mt-1 block">Falta: {missing.join(', ')}.</span> : <span className="mt-1 block">Tudo preenchido. Confira e reenvie para análise.</span>}
        </Banner>
      )}
      {(p.status === 'suspenso' || p.status === 'inativo') && reason && <Banner tone="danger" title="Motivo" action={<Button size="sm" variant="secondary" onClick={() => go({ name: 'nova-demanda' })}>Falar com a Secretaria</Button>}>{reason}</Banner>}
      {p.status === 'vencido' && <Banner tone="danger" title="Registro vencido" action={<Button size="sm" onClick={() => go({ name: 'documentos' })}>Enviar documento novo</Button>}>Quando a Secretaria conferir a nova validade, o registro volta a ficar ativo.</Banner>}

      <Section title="Contato e endereço" action={<Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit(true)}>Editar</Button>} hint={open ? undefined : 'Atualização simples, sem nova análise.'}>
        <KV items={contactRows(p)} />
      </Section>

      <Section title="Identificação" action={open ? <Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit(true)}>Editar</Button> : own || !main ? <Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setFix('')}>Pedir correção</Button> : undefined} hint={open ? undefined : 'Depois da aprovação, só a Secretaria altera estes dados.'}>
        <KV items={identityRows(p)} />
      </Section>
      {p.birth && isMinor(p) && p.guardian && <Section title="Responsável legal"><KV items={[['Nome', `${p.guardian.name} (${p.guardian.relation})`], ['CPF', maskCpf(p.guardian.cpf)], ['Contato', `${p.guardian.phone} · ${p.guardian.email}`], ['Na filiação', p.guardian.inParents ? 'Consta' : 'Não consta: exige termo de guarda ou tutela']]} /></Section>}

      <Section title="Perfis" hint="Uma conta pode acumular perfis. Cada um depende do vínculo e da instituição." action={<Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => go({ name: 'novo-vinculo' })}>Solicitar</Button>}>
        {!grants.length && <List><Row title="Nenhum perfil principal" subtitle="Esta conta atua como responsável legal." chevron={false} /></List>}
        {grants.map((g) => (
          <Card key={g.id}>
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft font-display text-[17px] font-bold text-primary">{g.profile}</span>
              <div className="min-w-0 flex-1"><div className="font-semibold">{PROFILES[g.profile].name}</div><div className="text-[13px] text-muted">{[instName(g.institutionId), g.sectorId && c.db.sectors.find((s) => s.id === g.sectorId)?.name, g.cargo].filter(Boolean).join(' · ')}</div></div>
              <SituacaoPill s={g.status} />
            </div>
            {((g.profile === 3 || g.profile === 4) && cat) || profileRows(g).length ? <div className="mt-3"><KV items={[...((g.profile === 3 || g.profile === 4) && cat ? [['Categoria', cat] as [string, string]] : []), ...((g.profile === 3 || g.profile === 4) && p.weight ? [['Peso', `${String(p.weight.kg).replace('.', ',')} kg · ${p.weight.source === 'oficial' ? 'pesagem oficial' : p.weight.source === 'treinador' ? 'informado pelo treinador' : 'declarado'} em ${date(p.weight.at)}`] as [string, string]] : []), ...profileRows(g)]} /></div> : null}
          </Card>
        ))}
      </Section>

      <List>
        <Row icon={<Link2 size={18} />} title="Vínculos" subtitle="Instituições, treinador e histórico" onClick={() => go({ name: 'vinculos' })} />
        <Row icon={<FileText size={18} />} title="Documentos" subtitle="Pendências, validade e versões" onClick={() => go({ name: 'documentos' })} />
        <Row icon={<ShieldCheck size={18} />} title="Termos aceitos" subtitle="Versões, datas e revogação" onClick={() => go({ name: 'aceites' })} />
        <Row icon={<Users size={18} />} title="Representação e comissão" subtitle="Responsável legal e quem pode ver seus dados" onClick={() => go({ name: 'representacao' })} />
      </List>
      <Section title="Histórico da situação"><StatusTimeline p={p} /></Section>

      {edit && <EditarCadastro key={p.id} p={p} grant={main && main.profile <= 7 ? main : undefined} full={open} onClose={() => setEdit(false)} />}
      <Sheet open={fix != null} onClose={() => setFix(null)} title="Pedir correção" description="O pedido vai para a Secretaria. Os dados atuais continuam valendo até a resposta."
        footer={<Button full disabled={(fix ?? '').trim().length < 10} onClick={() => {
          const id = createDemand({ flow: 'atendimento', type: 't_cad', subject: `Correção de dados: ${p.name}`, description: fix!.trim(), priority: 'normal' })
          if (id) { setFix(null); toast('Pedido enviado'); go({ name: 'demanda', id }) }
        }}>Enviar pedido</Button>}>
        <Field label="O que está errado e qual é o dado certo" htmlFor="mc-why" hint="Você poderá anexar o documento na solicitação."><Textarea id="mc-why" value={fix ?? ''} onChange={(e) => setFix(e.target.value)} placeholder="Ex.: a data de nascimento certa é 12/03/2001, como está no RG." /></Field>
      </Sheet>
    </Screen>
  )
}

export function StatusTimeline({ p }: { p: { statusHistory?: Person['statusHistory']; history?: Person['statusHistory'] } }) {
  return <Timeline items={[...(p.statusHistory ?? p.history ?? [])].reverse().map((h, i) => ({ id: String(i), icon: h.to === 'complementacao' ? <AlertTriangle size={14} /> : undefined, title: SITUACAO[h.to].label, text: [h.reason, h.by === 'sistema' ? 'pelo sistema' : `por ${personName(h.by)}`].filter(Boolean).join(' · '), at: dateTime(h.at) }))} />
}
