import { useState } from 'react'
import { AlertTriangle, ArrowRightLeft, Ban, Building2, MessageCircle, Pencil, Plus, Send } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { allGrants, canGrantRoles, canRequestSuspension, canReviewInstitution, canReviewPerson, canReviewRegistrations, canSeeDocumentStatus, canViewPerson, has, isStaff, contactsFor, sidesOf, profilesOf, scopeInstitutionIds } from '../../data/permissions'
import { INSTITUTION_TYPE, PROFILES, SITUACAO } from '../../data/labels'
import { PROFILE_FIELDS, isMinor } from '../../data/campos'
import { sportCategory } from '../../data/categorias'
import { TERMOS } from '../../data/termos'
import { canConfirmInstitution, canManageVinculo, mainGrant } from '../../domain/cadastro'
import type { Person, ProfileId, Situacao } from '../../data/types'
import { Avatar, Banner, Button, Card, ConfirmSheet, Empty, Field, Input, KV, List, Pill, Row, Screen, Section, Select, Sheet } from '../../ui'
import { PersonAvatar, ProfileTag, SituacaoPill, instName, personName } from '../../ui/domain'
import { age, cx, date, maskCpf } from '../../data/util'
import { KIND_LABEL, VinculoCard } from '../cadastro/Vinculos'
import { EditarCadastro, StatusTimeline, contactRows, identityRows, profileRows } from '../cadastro/MeuCadastro'
import { EditarInstituicao, institutionRows } from '../cadastro/Instituicao'
import { consentLine } from '../cadastro/Aceites'
import { DecisaoAnalise, DocumentosConferir, PainelAnalise } from './Analise'
import { NoAccess, dupOf } from './shared'

export function CargoFields({ id, sector, cargo, data, profile, set }: { id: string; profile: ProfileId; sector: string; cargo: string; data: Record<string, string>; set: (x: { sector?: string; cargo?: string; data?: Record<string, string> }) => void }) {
  const c = useCtx()
  const s = c.db.sectors.find((x) => x.id === sector)
  const taken = (name: string) => c.db.grants.some((g) => g.profile === 2 && g.status === 'ativo' && g.sectorId === sector && g.cargo === name)
  if (profile > 2) return null
  return (<>
    {profile === 2 && (<>
      <Field label="Setor" htmlFor={`${id}-sector`} hint={s?.description}><Select id={`${id}-sector`} value={sector} onChange={(e) => set({ sector: e.target.value, cargo: '' })}>{c.db.sectors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
      <Field label="Cargo" htmlFor={`${id}-cargo`} hint="Supervisor e Auxiliar são únicos em cada setor. Outros cargos são criados em Equipe."><Select id={`${id}-cargo`} value={cargo} onChange={(e) => set({ cargo: e.target.value })}><option value="">Escolha</option>{['Supervisor', 'Auxiliar'].map((x) => <option key={x} value={x} disabled={taken(x)}>{x}{taken(x) ? ' (ocupado)' : ''}</option>)}{(s?.cargos ?? []).filter((x) => x !== 'Supervisor' && x !== 'Auxiliar').map((x) => <option key={x}>{x}</option>)}</Select></Field>
    </>)}
    {PROFILE_FIELDS[profile].map((f) => (
      <Field key={f.key} label={f.label} htmlFor={`${id}-${f.key}`}>
        {f.options ? <Select id={`${id}-${f.key}`} value={data[f.key] ?? ''} onChange={(e) => set({ data: { ...data, [f.key]: e.target.value } })}><option value="">Escolha</option>{f.options.map((o) => <option key={o}>{o}</option>)}</Select>
          : <Input id={`${id}-${f.key}`} type={f.kind === 'date' ? 'date' : 'text'} value={data[f.key] ?? ''} onChange={(e) => set({ data: { ...data, [f.key]: e.target.value } })} />}
      </Field>
    ))}
  </>)
}
export const cargoOk = (profile: ProfileId, cargo: string, data: Record<string, string>) => profile > 2 || ((profile === 1 || !!cargo) && PROFILE_FIELDS[profile].every((f) => data[f.key]))

type VAct = { vid: string; to: Situacao; kind: 'vinc' }

export function PessoaView({ id }: { id: string }) {
  const c = useCtx()
  const go = useGo()
  const s = useApp()
  const p = c.db.people.find((x) => x.id === id)
  const [action, setAction] = useState<null | VAct | { kind: 'revoke'; gid: string } | { kind: 'susp' }>(null)
  const [grantOpen, setGrantOpen] = useState(false)
  const [edit, setEdit] = useState(false)
  const [dupOpen, setDupOpen] = useState(false)
  const [g, setG] = useState({ profile: 2 as ProfileId, inst: 'i_cblp', sector: 's_sec', cargo: '', data: {} as Record<string, string> })
  if (!p || !canViewPerson(c, p.id) || !(isStaff(c) || has(c, 8, 9))) return <NoAccess title="Cadastro" />
  const staff = isStaff(c)
  const reviewer = canReviewPerson(c, p.id)
  const grants = allGrants(c.db, p.id)
  const main = mainGrant(c.db, p.id)
  const vincs = c.db.vinculos.filter((v) => v.personId === p.id)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'pessoa' && d.ownerId === p.id && canSeeDocumentStatus(c, d))
  const dup = staff ? dupOf(c.db, p) : undefined
  const guardians = c.db.guardianships.filter((x) => x.subjectId === p.id && x.kind === 'responsavel' && x.status !== 'inativo' && x.status !== 'rejeitado')
  const minor = !!p.birth && isMinor(p)
  const consents = c.db.consents.filter((x) => x.personId === p.id).sort((a, b) => b.at.localeCompare(a.at))
  const sport = grants.some((x) => x.profile === 3 || x.profile === 4)
  const repInst = main && main.profile >= 8 && main.status !== 'ativo' ? main.institutionId : undefined
  const vAct = action?.kind === 'vinc' ? action : null
  const vRec = vAct && c.db.vinculos.find((v) => v.id === vAct.vid)
  // A Secretaria registra uma confirmação recebida fora do sistema: precisa dizer como.
  const needWhy = !!vRec && vAct.to === 'ativo' && vRec.status === 'pendente' && canReviewRegistrations(c) && vRec.kind !== 'profissional' && c.db.representations.some((r) => r.institutionId === vRec.institutionId && r.status === 'ativo')
  const showId = staff && p.birth
  const side = p.id === c.userId ? undefined : sidesOf(c).find((x) => contactsFor(c, x).some((k) => k.key === `pessoa:${p.id}`))

  return (
    <Screen title={p.name} back eyebrow={p.cblpId} footer={reviewer ? <DecisaoAnalise kind="pessoa" id={p.id} /> : undefined}
      aside={<>
      {showId ? <Section title="Identificação" action={reviewer ? <Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit(true)}>Corrigir</Button> : undefined}><KV items={identityRows(p, reviewer)} /></Section>
        : <Section title="Dados"><KV items={[...(p.birth ? [['Nascimento', `${date(p.birth)} · ${age(p.birth)} anos`] as [string, string]] : []), ['Município', `${p.city || '—'}/${p.uf || '—'}`], ...(sport && sportCategory(p) ? [['Categoria', sportCategory(p)] as [string, string]] : [])]} /></Section>}
      {staff && <Section title="Contato"><KV items={contactRows(p)} /></Section>}
      {staff && minor && p.guardian && <Section title="Responsável legal"><KV items={[['Nome', `${p.guardian.name} (${p.guardian.relation})`], ['CPF', reviewer ? p.guardian.cpf : maskCpf(p.guardian.cpf)], ['Contato', `${p.guardian.phone} · ${p.guardian.email}`], ['Na filiação', p.guardian.inParents ? 'Consta' : 'Não consta: exige termo de guarda ou tutela']]} /></Section>}
      {staff && consents.length > 0 && <Section title="Termos aceitos"><List>{consents.map((x) => <Row key={x.id} title={TERMOS[x.kind].title} subtitle={consentLine(x)} meta={x.revokedAt ? <Pill tone="danger">Revogado em {date(x.revokedAt)}</Pill> : undefined} />)}</List></Section>}
      {p.statusHistory.length > 0 && <Section title="Histórico da situação"><StatusTimeline p={p} /></Section>}

      <div className="flex flex-col gap-2">
        {staff && <Button variant="secondary" icon={<Send size={17} />} onClick={() => go({ name: 'nova-demanda', flow: 'gestao', recipientId: p.id })}>Enviar pedido a esta pessoa</Button>}
        {side && <Button variant="secondary" icon={<MessageCircle size={17} />} onClick={() => go({ name: 'conversa', with: `pessoa:${p.id}`, as: side })}>Enviar mensagem</Button>}
        {canRequestSuspension(c) && p.status === 'ativo' && p.id !== c.userId && <Button variant="secondary" className="!text-danger" icon={<Ban size={17} />} onClick={() => setAction({ kind: 'susp' })}>Pedir suspensão à Secretaria</Button>}
      </div>
      </>}>
      <div className="flex items-center gap-3">
        {p.photo ? <img src={p.photo} alt={`Foto de ${p.name}`} className="h-20 w-[60px] shrink-0 rounded-xl object-cover" /> : <Avatar name={p.name} hue={p.avatarHue} size={56} />}
        <div className="min-w-0 flex-1"><div className="flex flex-wrap gap-1.5"><SituacaoPill s={p.status} />{p.pendencies?.map((x) => <Pill key={x} tone="warn">{x} pendente</Pill>)}</div><div className="mt-1.5 flex flex-wrap gap-1">{profilesOf(c.db, p.id).map((x) => <ProfileTag key={x} p={x} />)}{!profilesOf(c.db, p.id).length && main && <span className="text-[13px] text-muted">Pediu: {PROFILES[main.profile].name}</span>}</div></div>
      </div>
      {repInst && <Banner tone="info" title="Representante de instituição em análise" action={<Button size="sm" onClick={() => go({ name: 'instituicao', id: repInst })}>Abrir {instName(repInst)}</Button>}>O representante é aprovado junto com a instituição.</Banner>}
      {dup && <Banner tone="warn" title="Possível duplicidade" action={<Button size="sm" variant="secondary" onClick={() => setDupOpen(true)}>Comparar cadastros</Button>}>Parecido com {dup.name} ({dup.cblpId}, {SITUACAO[dup.status].label.toLowerCase()}). Cadastros nunca são unidos automaticamente.</Banner>}
      {minor && <Banner tone={guardians.length || p.guardian ? 'info' : 'warn'} title={`Menor de idade · ${age(p.birth)} anos`}>{guardians.length ? `Responsável: ${guardians.map((x) => `${personName(x.holderId)} (${x.relation})`).join(', ')}` : p.guardian ? `Responsável informado: ${p.guardian.name} (${p.guardian.relation})` : 'Sem responsável identificado. A ativação exige o consentimento do responsável.'}</Banner>}

      {staff && !repInst && main && <PainelAnalise kind="pessoa" id={p.id} />}

      <Section title="Vínculos" hint="A transferência encerra o vínculo anterior e revoga o acesso do treinador antigo.">
        {vincs.map((v) => (
          <VinculoCard key={v.id} v={v} actions={canManageVinculo(c, v.institutionId, v.kind) && v.personId !== c.userId ? (
            v.status === 'pendente' || v.status === 'complementacao' ? <>
              <Button size="sm" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'ativo' })}>{v.originVinculoId ? 'Confirmar transferência' : 'Confirmar vínculo'}</Button>
              <Button size="sm" variant="secondary" className="!text-danger" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'rejeitado' })}>Recusar</Button>
            </> : v.status === 'ativo' ? <Button size="sm" variant="secondary" className="!text-danger" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'inativo' })}>Encerrar vínculo</Button> : undefined
          ) : undefined} />
        ))}
        {!vincs.length && <Empty icon={<ArrowRightLeft />} title="Sem vínculos" />}
      </Section>

      <Section title="Documentos" hint={staff ? undefined : 'Você vê se o documento foi conferido. O arquivo é restrito à CBLP, ao titular e ao responsável.'}>
        <DocumentosConferir docs={docs} reviewer={reviewer} />
      </Section>

      <Section title="Perfis" action={canGrantRoles(c) && p.id !== c.userId ? <Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => setGrantOpen(true)}>Conceder</Button> : undefined} hint={canGrantRoles(c) ? 'Os perfis Gestor e Interno só são concedidos pelo Gestor.' : undefined}>
        {!grants.length && <List><Row title="Sem perfil principal" subtitle="Conta de responsável legal" /></List>}
        {grants.map((x) => {
          const rows = [...(sport && (x.profile === 3 || x.profile === 4) && sportCategory(p) ? [['Categoria', sportCategory(p)] as [string, string]] : []), ...(staff ? profileRows(x) : [])]
          return (
            <Card key={x.id}>
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft font-display text-[17px] font-bold text-primary">{x.profile}</span>
                <div className="min-w-0 flex-1"><div className="font-semibold">{PROFILES[x.profile].name}</div><div className="text-[13px] text-muted">{[instName(x.institutionId), x.sectorId && c.db.sectors.find((k) => k.id === x.sectorId)?.name, x.cargo, `desde ${date(x.start)}`].filter(Boolean).join(' · ')}</div></div>
                <div className="flex flex-col items-end gap-1"><SituacaoPill s={x.status} />{canGrantRoles(c) && x.status === 'ativo' && x.personId !== c.userId && <button className="text-[12.5px] font-semibold text-danger" onClick={() => setAction({ kind: 'revoke', gid: x.id })}>Revogar</button>}</div>
              </div>
              {rows.length > 0 && <div className="mt-3"><KV items={rows} /></div>}
            </Card>
          )
        })}
      </Section>

      <ConfirmSheet open={!!vAct} onClose={() => setAction(null)} title={vAct ? (vAct.to === 'ativo' ? 'Confirmar vínculo?' : vAct.to === 'inativo' ? 'Encerrar vínculo?' : 'Recusar vínculo') : ''}
        description={vAct?.to === 'inativo' ? 'O vínculo vai para o histórico. O treinador perde o acesso aos treinos, inclusive aos dados guardados no aparelho.' : vAct?.to === 'ativo' ? 'Depois da confirmação, a Secretaria confere os documentos.' : undefined}
        confirmLabel="Confirmar" tone={vAct && vAct.to !== 'ativo' ? 'danger' : 'primary'}
        reason={vAct && (vAct.to !== 'ativo' || needWhy) ? { label: needWhy ? 'Como a entidade ou a federação confirmou' : 'Motivo', required: true, placeholder: needWhy ? 'Ex.: e-mail da federação de 12/03.' : '' } : undefined}
        onConfirm={(r) => { if (vAct && s.setVinculoStatus(vAct.vid, vAct.to, r || undefined)) s.toast('Vínculo atualizado') }} />
      <ConfirmSheet open={action?.kind === 'revoke'} onClose={() => setAction(null)} title="Revogar perfil?" description="O acesso correspondente é encerrado imediatamente. O histórico é mantido." confirmLabel="Revogar" tone="danger" reason={{ label: 'Motivo', required: true }}
        onConfirm={(r) => { if (action?.kind === 'revoke' && s.setGrantStatus(action.gid, 'inativo', r)) s.toast('Perfil revogado') }} />
      <SuspensaoSheet open={action?.kind === 'susp'} onClose={() => setAction(null)} target={{ personId: p.id }} name={p.name} />

      <Sheet open={grantOpen} onClose={() => setGrantOpen(false)} title="Conceder perfil" description="A concessão fica registrada com seu nome."
        footer={<Button full disabled={!cargoOk(g.profile, g.cargo, g.data)} onClick={() => { if (s.act('grantRole', { personId: p.id, profile: g.profile, institutionId: g.inst, sectorId: g.profile === 2 ? g.sector : undefined, cargo: g.cargo || undefined, data: g.data }) !== false) { setGrantOpen(false); s.toast('Perfil concedido') } }}>Conceder</Button>}>
        <Field label="Perfil" htmlFor="gr-prof"><Select id="gr-prof" value={g.profile} onChange={(e) => setG({ ...g, profile: Number(e.target.value) as ProfileId, data: {}, cargo: '' })}>{Object.entries(PROFILES).filter(([k]) => Number(k) <= 7).map(([k, v]) => <option key={k} value={k}>{k} · {v.name}</option>)}</Select></Field>
        {g.profile > 2 && <Field label="Instituição" htmlFor="gr-inst"><Select id="gr-inst" value={g.inst} onChange={(e) => setG({ ...g, inst: e.target.value })}>{c.db.institutions.filter((i) => i.status === 'ativo').map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select></Field>}
        <CargoFields id="gr" profile={g.profile} sector={g.sector} cargo={g.cargo} data={g.data} set={(x) => setG({ ...g, ...x })} />
      </Sheet>

      {edit && <EditarCadastro p={p} grant={main && main.profile <= 7 ? main : undefined} full onClose={() => setEdit(false)} />}

      <Sheet open={dupOpen} onClose={() => setDupOpen(false)} title="Comparar cadastros" description="Confira os dados lado a lado. A decisão fica registrada; nenhum dado é apagado.">
        {dup && (<>
          <div className="grid grid-cols-2 gap-2 text-[13px]">
            {[p, dup].map((x) => (
              <div key={x.id} className="rounded-xl border border-line p-3">
                <div className="font-semibold leading-snug">{x.name}</div><div className="font-mono text-[11.5px] text-muted">{x.cblpId}</div>
                <dl className="mt-2 space-y-1.5">{([['Nascimento', x.birth ? date(x.birth) : '—', 'birth'], ['Celular', x.phone || '—', 'phone'], ['E-mail', x.email, ''], ['Município', `${x.city}/${x.uf}`, 'city'], ['Situação', SITUACAO[x.status].label, ''], ['Criado', date(x.createdAt), '']] as [string, string, '' | keyof Person][]).map(([k, v, key]) => <div key={k}><dt className="text-muted">{k}</dt><dd className={cx('font-medium [overflow-wrap:anywhere]', !!key && !!p[key] && p[key] === dup[key] && 'text-warn')}>{v}</dd></div>)}</dl>
              </div>
            ))}
          </div>
          <p className="text-[12.5px] text-muted">Campos em destaque são iguais nos dois cadastros.</p>
          {reviewer && p.status !== 'inativo' && <Button full icon={<AlertTriangle size={17} />} variant="danger" onClick={() => { if (s.act('setReviewStatus', { kind: 'pessoa', id: p.id, to: 'inativo', reason: `Duplicidade confirmada com ${dup.cblpId}: vale o cadastro original` }) !== false) { setDupOpen(false); s.toast('Cadastro duplicado encerrado. Reative o original, se preciso.') } }}>É a mesma pessoa: encerrar este cadastro</Button>}
          <Button full variant="secondary" onClick={() => { s.log('Marcou como não duplicado', p.name, `Comparado com ${dup.cblpId}`); setDupOpen(false); s.toast('Registrado: não é duplicidade') }}>Não é a mesma pessoa</Button>
        </>)}
      </Sheet>
    </Screen>
  )
}

function SuspensaoSheet({ open, onClose, target, name }: { open: boolean; onClose: () => void; target: { personId?: string; institutionId?: string }; name: string }) {
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  return <ConfirmSheet open={open} onClose={onClose} title={`Pedir suspensão: ${name}`} description="Abre uma demanda para a Secretaria, que decide e executa." confirmLabel="Enviar pedido" tone="danger" reason={{ label: 'Motivo', required: true }} onConfirm={(reason) => { if (act('requestSuspension', { ...target, reason }) !== false) toast('Pedido enviado à Secretaria') }} />
}

export function InstituicaoView({ id }: { id: string }) {
  const c = useCtx()
  const go = useGo()
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [confirm, setConfirm] = useState(false)
  const [renew, setRenew] = useState<string | null>(null)
  const [susp, setSusp] = useState(false)
  const [edit, setEdit] = useState(false)
  const scope = scopeInstitutionIds(c)
  const i = c.db.institutions.find((x) => x.id === id)
  if (!i || (scope !== 'all' && !scope.includes(id))) return <NoAccess title="Instituição" />
  const staff = isStaff(c)
  const own = i.type === 'confederacao'
  const reviewer = !own && canReviewInstitution(c, id)
  const vincs = c.db.vinculos.filter((v) => v.institutionId === id)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'instituicao' && d.ownerId === id && canSeeDocumentStatus(c, d))
  const reps = c.db.representations.filter((r) => r.institutionId === id)
  const kids = c.db.institutions.filter((x) => x.parentId === id)
  const byKind = Object.entries(KIND_LABEL).map(([k, l]) => [l, vincs.filter((v) => v.kind === k && v.status === 'ativo').length] as const).filter(([, n]) => n > 0)
  const mayConfirm = !i.linkConfirmed && canConfirmInstitution(c, i.id)
  const needWhy = i.type !== 'federacao' && canReviewRegistrations(c) && c.db.representations.some((r) => r.institutionId === i.parentId && r.status === 'ativo')
  return (
    <Screen title={i.shortName} back eyebrow={INSTITUTION_TYPE[i.type]} subtitle={i.name} footer={reviewer ? <DecisaoAnalise kind="instituicao" id={i.id} /> : undefined}
      aside={<>
      {!own && <Section title="Dados" action={reviewer ? <Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit(true)}>Corrigir</Button> : undefined}><KV items={institutionRows(i, reviewer)} /></Section>}
      <Section title="Representantes"><List>{reps.length ? reps.map((r) => <Row key={r.id} leading={<PersonAvatar id={r.personId} size={34} />} title={personName(r.personId)} subtitle={`${r.role} · desde ${date(r.start)}`} trailing={<SituacaoPill s={r.status} />} onClick={staff ? () => go({ name: 'pessoa', id: r.personId }) : undefined} />) : <Row title="Nenhum representante identificado" />}</List></Section>
      {(i.history?.length ?? 0) > 0 && <Section title="Histórico da situação"><StatusTimeline p={{ history: i.history }} /></Section>}
      <div className="flex flex-col gap-2">
        {reviewer && (i.status === 'ativo' || i.status === 'vencido') && <Button variant="secondary" onClick={() => setRenew(i.affiliation?.validUntil ?? '')}>Registrar renovação da filiação</Button>}
        {canRequestSuspension(c) && !own && i.status === 'ativo' && <Button variant="secondary" className="!text-danger" icon={<Ban size={17} />} onClick={() => setSusp(true)}>Pedir suspensão à Secretaria</Button>}
      </div>
      </>}>
      <div className="flex items-center gap-3">{i.photo && <img src={i.photo} alt={`Logo de ${i.shortName}`} className="size-14 rounded-xl object-contain" />}<SituacaoPill s={i.status} /></div>
      {mayConfirm && <Banner tone="info" title="Vínculo aguardando confirmação" action={<Button size="sm" onClick={() => setConfirm(true)}>Confirmar vínculo</Button>}>{i.type === 'federacao' ? 'A CBLP confirma a filiação da federação.' : `A entidade informou que é filiada a ${instName(i.parentId)}.`}</Banner>}
      {staff && !own && <PainelAnalise kind="instituicao" id={i.id} />}
      {!own && <Section title="Documentos"><DocumentosConferir docs={docs} reviewer={reviewer} /></Section>}
      <Section title="Vínculos ativos">
        <div className="flex flex-wrap gap-2">{byKind.length ? byKind.map(([l, n]) => <span key={l} className="rounded-xl border border-line bg-surface px-3 py-2 text-[13px]"><b className="font-display text-[18px] tnum">{n}</b> {l}</span>) : <span className="text-[13px] text-muted">Nenhum</span>}</div>
        {vincs.length > 0 && <List>{vincs.slice(0, 12).map((v) => <Row key={v.id} leading={<PersonAvatar id={v.personId} size={34} />} title={personName(v.personId)} subtitle={KIND_LABEL[v.kind]} trailing={<SituacaoPill s={v.status} />} onClick={canViewPerson(c, v.personId) ? () => go({ name: 'pessoa', id: v.personId }) : undefined} />)}</List>}
      </Section>
      {kids.length > 0 && <Section title="Entidades filiadas"><List>{kids.map((k) => <Row key={k.id} icon={<Building2 size={18} />} title={k.shortName} subtitle={`${INSTITUTION_TYPE[k.type]} · ${k.city}/${k.uf}`} trailing={<SituacaoPill s={k.status} />} onClick={() => go({ name: 'instituicao', id: k.id })} />)}</List></Section>}
      <ConfirmSheet open={confirm} onClose={() => setConfirm(false)} title="Confirmar vínculo?" description="Depois da confirmação, a Secretaria confere os documentos." confirmLabel="Confirmar" reason={needWhy ? { label: 'Como a federação confirmou', required: true, placeholder: 'Ex.: ofício de 12/03.' } : undefined} onConfirm={(r) => { if (act('confirmInstitution', { id: i.id, reason: r || undefined }) !== false) toast('Vínculo confirmado') }} />
      <Sheet open={renew != null} onClose={() => setRenew(null)} title="Renovar filiação" footer={<Button full disabled={!renew} onClick={() => { if (act('renewAffiliation', { id: i.id, until: renew! }) !== false) { toast('Filiação renovada'); setRenew(null) } }}>Salvar</Button>}>
        <Field label="Válida até" htmlFor="rn-until"><Input id="rn-until" type="date" value={renew ?? ''} onChange={(e) => setRenew(e.target.value)} /></Field>
      </Sheet>
      <SuspensaoSheet open={susp} onClose={() => setSusp(false)} target={{ institutionId: i.id }} name={i.shortName} />
      {edit && <EditarInstituicao i={i} open onClose={() => setEdit(false)} />}
    </Screen>
  )
}
