// Blocos de formulário do cadastro. Usados ao criar a conta, ao corrigir uma exigência e pela Secretaria.
import type { ReactNode } from 'react'
import { UFS } from '../../data/labels'
import { PROFILE_FIELDS, isMinor } from '../../data/campos'
import { fmtCnpj, fmtCpf, fmtPhone, fmtZip } from '../../data/validacao'
import { ageCategory } from '../../data/categorias'
import type { GuardianData, ProfileId } from '../../data/types'
import type { InstitutionData, PersonData } from '../../domain/cadastro'
import { Checkbox, Field, Input, Segmented, Select } from '../../ui'

export type PersonForm = Partial<PersonData>
export const NO_GUARDIAN: GuardianData = { name: '', cpf: '', relation: 'Mãe', phone: '', email: '', inParents: true }
const NO_EMERGENCY = { name: '', phone: '', relation: 'Mãe' }
const RELATIONS = ['Mãe', 'Pai', 'Avó', 'Avô', 'Tutor(a)', 'Guardião(ã)', 'Outro']
const EMERGENCY = ['Mãe', 'Pai', 'Cônjuge', 'Irmão(ã)', 'Filho(a)', 'Amigo(a)', 'Outro']

type Bad = (label: string) => string | undefined
/** Marca o campo quando ele está na lista do que falta. */
export const badField = (show: boolean, problems: string[]): Bad => (label) => (show && problems.includes(label) ? 'Confira este campo.' : undefined)

function Group({ title, hint, children, tone }: { title: string; hint?: ReactNode; children: ReactNode; tone?: 'destaque' }) {
  return (
    <fieldset className={`flex flex-col gap-3.5 rounded-2xl border p-4 ${tone ? 'border-primary bg-primary-soft/40' : 'border-line bg-surface'}`}>
      <legend className="sr-only">{title}</legend>
      <div><div className="font-display text-[17px] font-semibold leading-tight">{title}</div>{hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}</div>
      {children}
    </fieldset>
  )
}

export function AddressFields({ id, v, set, bad }: { id: string; v: { zip?: string; address?: string; city?: string; uf?: string }; set: (p: { zip?: string; address?: string; city?: string; uf?: string }) => void; bad: Bad }) {
  return (<>
    <div className="grid grid-cols-[132px_1fr] gap-3">
      <Field label="CEP" htmlFor={`${id}-zip`} error={bad('CEP')}><Input id={`${id}-zip`} inputMode="numeric" autoComplete="postal-code" value={v.zip ?? ''} onChange={(e) => set({ zip: fmtZip(e.target.value) })} placeholder="00000-000" /></Field>
      <Field label="Endereço" htmlFor={`${id}-address`} error={bad('Endereço')}><Input id={`${id}-address`} autoComplete="street-address" value={v.address ?? ''} onChange={(e) => set({ address: e.target.value })} placeholder="Rua, número, bairro" /></Field>
    </div>
    <div className="grid grid-cols-[1fr_92px] gap-3">
      <Field label="Município" htmlFor={`${id}-city`} error={bad('Município e UF')}><Input id={`${id}-city`} autoComplete="address-level2" value={v.city ?? ''} onChange={(e) => set({ city: e.target.value })} /></Field>
      <Field label="UF" htmlFor={`${id}-uf`}><Select id={`${id}-uf`} value={v.uf ?? ''} onChange={(e) => set({ uf: e.target.value })}><option value="">—</option>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
    </div>
  </>)
}

export function PersonFields({ id, v, set, profile, bad, contact, only }: { id: string; v: PersonForm; set: (p: PersonForm) => void; profile?: ProfileId; bad: Bad; /** Mostra celular e e-mail (ao editar; no envio eles vêm da primeira etapa). */ contact?: boolean; /** Só contato, endereço e emergência. */ only?: 'contato' }) {
  const minor = !!v.birth && isMinor({ birth: v.birth })
  const g = v.guardian ?? NO_GUARDIAN
  const setG = (x: Partial<GuardianData>) => set({ guardian: { ...g, ...x } })
  const em = v.emergency ?? NO_EMERGENCY
  const cat = v.birth ? ageCategory(v.birth) : ''
  return (<>
    {!only && <Group title="Identificação">
      <Field label="Nome completo" htmlFor={`${id}-name`} error={bad('Nome completo')} hint="Como está no documento."><Input id={`${id}-name`} autoComplete="name" value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Nome social" htmlFor={`${id}-social`} optional><Input id={`${id}-social`} value={v.socialName ?? ''} onChange={(e) => set({ socialName: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nascimento" htmlFor={`${id}-birth`} error={bad('Data de nascimento')} hint={cat && (profile === 3 || profile === 4) ? `Categoria de idade: ${cat}` : undefined}><Input id={`${id}-birth`} type="date" value={v.birth ?? ''} onChange={(e) => set({ birth: e.target.value })} /></Field>
        <Field label="Sexo" error={bad('Sexo (categoria de competição)')} hint="Categoria de competição"><Segmented value={(v.gender ?? '') as 'F' | 'M'} onChange={(x) => set({ gender: x })} options={[{ value: 'F', label: 'Fem.' }, { value: 'M', label: 'Masc.' }]} /></Field>
      </div>
      <Checkbox id={`${id}-foreign`} checked={!!v.foreigner} onChange={(x) => set({ foreigner: x })} label="Sou estrangeiro e não tenho CPF" />
      {!v.foreigner && (<>
        <Field label="CPF" htmlFor={`${id}-cpf`} error={bad('CPF válido')}><Input id={`${id}-cpf`} inputMode="numeric" value={v.cpf ?? ''} onChange={(e) => set({ cpf: fmtCpf(e.target.value) })} placeholder="000.000.000-00" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="RG" htmlFor={`${id}-rg`} error={bad('RG')}><Input id={`${id}-rg`} value={v.rg ?? ''} onChange={(e) => set({ rg: e.target.value })} /></Field>
          <Field label="Órgão emissor" htmlFor={`${id}-rgi`} error={bad('Órgão emissor')}><Input id={`${id}-rgi`} value={v.rgIssuer ?? ''} onChange={(e) => set({ rgIssuer: e.target.value })} placeholder="SSP/RJ" /></Field>
        </div>
      </>)}
      <Field label="Passaporte" htmlFor={`${id}-pass`} error={bad('Número do passaporte')} optional={!v.foreigner} hint={v.foreigner ? undefined : 'Se ainda não tiver, o cadastro segue com essa pendência.'}><Input id={`${id}-pass`} autoCapitalize="characters" value={v.passport ?? ''} onChange={(e) => set({ passport: e.target.value.toUpperCase() })} placeholder="AB123456" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Naturalidade" htmlFor={`${id}-from`} error={bad('Naturalidade')}><Input id={`${id}-from`} value={v.birthplace ?? ''} onChange={(e) => set({ birthplace: e.target.value })} placeholder="Cidade/UF" /></Field>
        <Field label="Nacionalidade" htmlFor={`${id}-nat`} error={bad('Nacionalidade')}><Input id={`${id}-nat`} value={v.nationality ?? ''} onChange={(e) => set({ nationality: e.target.value })} /></Field>
      </div>
      <Field label="Filiação 1" htmlFor={`${id}-p1`} error={bad('Filiação completa')} hint="Mãe, pai ou responsável no registro. Nomes completos."><Input id={`${id}-p1`} value={v.parent1 ?? ''} onChange={(e) => set({ parent1: e.target.value })} /></Field>
      <Field label="Filiação 2" htmlFor={`${id}-p2`} error={bad('Filiação completa')} hint="Se não constar no documento, escreva “Não consta”."><Input id={`${id}-p2`} value={v.parent2 ?? ''} onChange={(e) => set({ parent2: e.target.value })} /></Field>
    </Group>}

    {minor && !only && (
      <Group tone="destaque" title="Responsável legal" hint="Quem se cadastra tem menos de 18 anos. O responsável recebe acesso próprio, limitado a este cadastro, e assina o consentimento.">
        <Field label="Nome completo do responsável" htmlFor={`${id}-gname`} error={bad('Responsável legal (nome, CPF, parentesco, celular e e-mail)') && 'Preencha todos os dados do responsável.'}><Input id={`${id}-gname`} value={g.name} onChange={(e) => setG({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-[1fr_132px] gap-3">
          <Field label="CPF do responsável" htmlFor={`${id}-gcpf`}><Input id={`${id}-gcpf`} inputMode="numeric" value={g.cpf} onChange={(e) => setG({ cpf: fmtCpf(e.target.value) })} placeholder="000.000.000-00" /></Field>
          <Field label="Parentesco" htmlFor={`${id}-grel`}><Select id={`${id}-grel`} value={g.relation} onChange={(e) => setG({ relation: e.target.value })}>{RELATIONS.map((x) => <option key={x}>{x}</option>)}</Select></Field>
        </div>
        <Field label="Celular do responsável" htmlFor={`${id}-gphone`}><Input id={`${id}-gphone`} type="tel" inputMode="tel" value={g.phone} onChange={(e) => setG({ phone: fmtPhone(e.target.value) })} placeholder="(21) 99999-0000" /></Field>
        <Field label="E-mail do responsável" htmlFor={`${id}-gemail`}><Input id={`${id}-gemail`} type="email" inputMode="email" value={g.email} onChange={(e) => setG({ email: e.target.value })} /></Field>
        <Checkbox id={`${id}-gin`} checked={!!g.inParents} onChange={(x) => setG({ inParents: x })} label="O nome do responsável consta na filiação do menor" description="Se não constar, será preciso anexar o termo de guarda ou tutela." />
      </Group>
    )}

    <Group title={contact ? 'Contato e endereço' : 'Endereço'}>
      {contact && (<>
        <Field label="Celular" htmlFor={`${id}-phone`} error={bad('Celular')}><Input id={`${id}-phone`} type="tel" inputMode="tel" value={v.phone ?? ''} onChange={(e) => set({ phone: fmtPhone(e.target.value) })} /></Field>
        <Field label="E-mail" htmlFor={`${id}-email`} error={bad('E-mail')}><Input id={`${id}-email`} type="email" value={v.email ?? ''} onChange={(e) => set({ email: e.target.value })} /></Field>
      </>)}
      <AddressFields id={id} v={v} set={set} bad={bad} />
    </Group>

    <Group title="Contato de emergência" hint={profile === 4 || minor ? 'Obrigatório para atletas e menores de 18 anos.' : 'Recomendado.'}>
      <Field label="Nome completo do contato" htmlFor={`${id}-ename`} error={bad('Contato de emergência')}><Input id={`${id}-ename`} value={em.name} onChange={(e) => set({ emergency: { ...em, name: e.target.value } })} /></Field>
      <div className="grid grid-cols-[1fr_132px] gap-3">
        <Field label="Telefone" htmlFor={`${id}-ephone`}><Input id={`${id}-ephone`} type="tel" inputMode="tel" value={em.phone} onChange={(e) => set({ emergency: { ...em, phone: fmtPhone(e.target.value) } })} /></Field>
        <Field label="Relação" htmlFor={`${id}-erel`}><Select id={`${id}-erel`} value={em.relation} onChange={(e) => set({ emergency: { ...em, relation: e.target.value } })}>{EMERGENCY.map((x) => <option key={x}>{x}</option>)}</Select></Field>
      </div>
    </Group>
  </>)
}

/** Campos próprios do perfil, lidos da tabela PROFILE_FIELDS. */
export function ProfileFields({ id, profile, data, set, bad, skip = [] }: { id: string; profile: ProfileId; data: Record<string, string>; set: (d: Record<string, string>) => void; bad: Bad; skip?: string[] }) {
  return (<>
    {PROFILE_FIELDS[profile].filter((f) => !skip.includes(f.key)).map((f) => {
      const fid = `${id}-${f.key}`, value = data[f.key] ?? ''
      const on = (x: string) => set({ ...data, [f.key]: x })
      const options = f.key === 'conselhoUf' ? UFS : f.options
      return (
        <Field key={f.key} label={f.label} htmlFor={fid} hint={f.hint} optional={!f.required} error={bad(f.label)}>
          {options ? <Select id={fid} value={value} onChange={(e) => on(e.target.value)}><option value="">Escolha</option>{options.map((o) => <option key={o}>{o}</option>)}</Select>
            : <Input id={fid} type={f.kind === 'date' ? 'date' : 'text'} value={value} onChange={(e) => on(e.target.value)} />}
        </Field>
      )
    })}
  </>)
}

export function InstitutionFields({ id, profile, v, set, bad, federations }: { id: string; profile: 8 | 9; v: Partial<InstitutionData>; set: (p: Partial<InstitutionData>) => void; bad: Bad; federations?: { id: string; shortName: string; uf: string }[] }) {
  return (<>
    <Group title="Dados da instituição">
      <Field label="Razão social" htmlFor={`${id}-iname`} error={bad('Razão social')}><Input id={`${id}-iname`} value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome curto ou sigla" htmlFor={`${id}-ishort`} error={bad('Nome curto ou sigla')}><Input id={`${id}-ishort`} value={v.shortName ?? ''} onChange={(e) => set({ shortName: e.target.value })} /></Field>
        <Field label="CNPJ" htmlFor={`${id}-icnpj`} error={bad('CNPJ válido')}><Input id={`${id}-icnpj`} inputMode="numeric" value={v.cnpj ?? ''} onChange={(e) => set({ cnpj: fmtCnpj(e.target.value) })} placeholder="00.000.000/0000-00" /></Field>
      </div>
      {profile === 9 && (<>
        <Field label="Tipo" htmlFor={`${id}-itype`}><Select id={`${id}-itype`} value={v.type ?? 'clube'} onChange={(e) => set({ type: e.target.value as InstitutionData['type'] })}><option value="clube">Clube</option><option value="associacao">Associação</option><option value="nucleo">Núcleo</option></Select></Field>
        {federations && <Field label="Federação" htmlFor={`${id}-ifed`} error={bad('Federação')} hint="A federação escolhida confirma o vínculo."><Select id={`${id}-ifed`} value={v.parentId ?? ''} onChange={(e) => set({ parentId: e.target.value })}><option value="">Escolha na lista</option>{federations.map((i) => <option key={i.id} value={i.id}>{i.shortName} · {i.uf}</option>)}</Select></Field>}
      </>)}
      <Field label="E-mail da instituição" htmlFor={`${id}-iemail`} error={bad('E-mail da instituição')}><Input id={`${id}-iemail`} type="email" value={v.email ?? ''} onChange={(e) => set({ email: e.target.value })} /></Field>
      <Field label="Telefone" htmlFor={`${id}-iphone`} error={bad('Telefone')}><Input id={`${id}-iphone`} type="tel" inputMode="tel" value={v.phone ?? ''} onChange={(e) => set({ phone: fmtPhone(e.target.value) })} /></Field>
      <AddressFields id={`${id}-i`} v={v} set={set} bad={bad} />
    </Group>
  </>)
}
