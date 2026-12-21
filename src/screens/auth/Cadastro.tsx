// Criar conta: pessoa física (perfis 3 a 7) e pessoa jurídica (8 e 9).
// Os campos e documentos vêm de data/campos.ts; a conferência usa as mesmas funções do servidor.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Building2, Check, ChevronLeft, Mail, Sparkles } from 'lucide-react'
import { useApp } from '../../data/store'
import { api, ApiError } from '../../data/backend'
import { PROFILES } from '../../data/labels'
import { DOC, institutionDocs, isMinor, personDocs, type DocDef } from '../../data/campos'
import { ageCategory, weightGroup, weightOptions } from '../../data/categorias'
import { digits, fmtPhone, fullName, validCnpj, validCpf, validEmail, validPhone, validZip } from '../../data/validacao'
import { demoCnpj, demoCpf } from '../../data/seedCadastro'
import type { ProfileId } from '../../data/types'
import { fieldProblems, personProblems, type InstitutionData, type PersonData, type SignupArgs } from '../../domain/cadastro'
import { Banner, Button, Field, Input, Select, type PickedFile } from '../../ui'
import { DocPick } from '../../ui/DocPick'
import { useDesktop } from '../../ui/useDesktop'
import { PainelMarca } from './Layout'
import { samplePhoto } from '../../ui/foto'
import { cx, relDate } from '../../data/util'
import { AddressFields, InstitutionFields, NO_GUARDIAN, PersonFields, ProfileFields, badField, type PersonForm } from '../cadastro/campos'
import { AceiteTermos, versionsOf, type Aceite } from '../cadastro/Termos'
import { fmtCpf } from '../../data/validacao'

interface Form { email: string; phone: string; pass: string; code: string; profile: ProfileId | 0; institutionId: string; coachId: string; category: string; person: PersonForm; inst: Partial<InstitutionData>; data: Record<string, string>; docs: Record<string, PickedFile>; aceite: Aceite; years: number }
const EMPTY: Form = { email: '', phone: '', pass: '', code: '', profile: 0, institutionId: '', coachId: '', category: '', person: { nationality: 'Brasileira', uf: '' }, inst: { type: 'clube', uf: '' }, data: {}, docs: {}, aceite: {}, years: 2 }

const KEY = 'cblp-cadastro'
const load = (): Partial<Form> => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } catch { return {} } }
const store = (f: Form | null) => { try { if (f) sessionStorage.setItem(KEY, JSON.stringify({ ...f, pass: '', code: '', aceite: {} })); else sessionStorage.removeItem(KEY) } catch { /* sem armazenamento */ } }

const DATA_SAMPLE: Partial<Record<ProfileId, Record<string, string>>> = {
  3: { atestadoValidade: relDate(300) }, 4: { atestadoValidade: relDate(300), antidopagemValidade: relDate(400) },
  5: { cref: 'CREF 012345-G/RJ', crefValidade: relDate(500), formacao: 'Educação Física', certificacao: 'CBLP Nível 1', antidopagemValidade: relDate(400) },
  6: { nivel: 'Estadual', exame: relDate(-200), nivelValidade: relDate(600), antidopagemValidade: relDate(400) },
  7: { profissao: 'Fisioterapeuta', conselho: 'CREFITO', conselhoNumero: '123456', conselhoUf: 'RJ' },
  8: { mandatoInicio: relDate(-100), mandatoFim: relDate(1000), certidoesValidade: relDate(170) },
  9: { localTreino: 'Rua do Esporte, 100', responsavelTecnico: 'Carlos Menezes' },
}

export function Cadastro({ onBack, verifiedEmail = '' }: { onBack: () => void; verifiedEmail?: string }) {
  const db = useApp((s) => s.db)
  const server = useApp((s) => s.mode === 'server')
  const signup = useApp((s) => s.signup)
  const toast = useApp((s) => s.toast)
  const loginWithServer = useApp((s) => s.loginWithServer)
  const [f, setF] = useState<Form>(() => { const d = load(); return { ...EMPTY, ...d, ...(verifiedEmail ? { email: verifiedEmail } : {}) } })
  const [step, setStep] = useState(verifiedEmail ? 2 : 0)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [devCode, setDevCode] = useState('')
  const [serverErr, setServerErr] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const set = (x: Partial<Form>) => { setServerErr(''); setF((o) => ({ ...o, ...x })) }
  const setP = (x: PersonForm) => { setServerErr(''); setF((o) => ({ ...o, person: { ...o.person, ...x } })) }
  const setI = (x: Partial<InstitutionData>) => { setServerErr(''); setF((o) => ({ ...o, inst: { ...o.inst, ...x } })) }
  useEffect(() => { store(f) }, [f])
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }) }, [step])

  const profile = f.profile || 4
  const pj = f.profile === 8 || f.profile === 9
  const person: PersonForm = { ...f.person, email: f.email.trim().toLowerCase(), phone: f.phone }
  const minor = !pj && !!person.birth && isMinor({ birth: person.birth })
  const guardian = person.guardian ?? NO_GUARDIAN
  const full: PersonForm = { ...person, cpf: person.foreigner ? undefined : person.cpf, guardian: minor ? guardian : undefined }

  const entities = db.institutions.filter((i) => i.status === 'ativo' && i.type !== 'confederacao' && (f.profile === 6 ? i.type === 'federacao' : f.profile === 7 ? true : i.type !== 'federacao'))
  const federations = db.institutions.filter((i) => i.status === 'ativo' && i.type === 'federacao')
  const coaches = useMemo(() => db.vinculos.filter((v) => v.kind === 'treinador' && v.institutionId === f.institutionId && v.status === 'ativo').flatMap((v) => db.people.filter((p) => p.id === v.personId)), [db, f.institutionId])
  const categories = f.profile === 4 && person.birth && person.gender ? weightOptions(person.gender, weightGroup(ageCategory(person.birth))) : []
  const defs: DocDef[] = !f.profile ? [] : pj ? institutionDocs(profile as 8 | 9) : personDocs({ birth: person.birth ?? '', guardian: minor ? guardian : undefined }, profile)

  const problems: string[] = useMemo(() => {
    const out: string[] = []
    const ask = (ok: unknown, label: string) => { if (!ok) out.push(label) }
    const mine = fieldProblems(profile, f.data)
    if (step === 0) {
      ask(validEmail(f.email), 'E-mail'); ask(validPhone(f.phone), 'Celular')
      if (!server) { ask(f.pass.length >= 8, 'Senha com pelo menos 8 caracteres'); ask(!db.people.some((p) => p.email.toLowerCase() === f.email.trim().toLowerCase()), 'Já existe uma conta com este e-mail') }
    } else if (step === 1) ask(server ? f.code.length === 6 : f.code === '482913', server ? 'Código de 6 números' : 'Código correto (nesta demonstração, 482913)')
    else if (step === 2) { ask(f.profile, 'Perfil'); if (f.profile && !pj) ask(f.institutionId, f.profile === 6 ? 'Federação' : 'Entidade') }
    else if (step === 3) {
      if (pj) {
        const i = f.inst
        ask((i.name ?? '').trim().length >= 5, 'Razão social'); ask((i.shortName ?? '').trim().length >= 2, 'Nome curto ou sigla'); ask(validCnpj(i.cnpj), 'CNPJ válido')
        if (profile === 9) ask(i.parentId, 'Federação')
        ask(validEmail(i.email), 'E-mail da instituição'); ask(validPhone(i.phone), 'Telefone'); ask(validZip(i.zip), 'CEP'); ask((i.address ?? '').trim().length >= 5, 'Endereço'); ask(i.city?.trim() && i.uf, 'Município e UF')
      } else {
        out.push(...personProblems(full, profile, f.data).filter((x) => !mine.includes(x)))
        // Cadastro duplicado: avisa antes de a pessoa preencher o resto (no servidor a conferência é feita no envio).
        if (!server && full.cpf && db.people.some((p) => digits(p.cpf) === digits(full.cpf))) out.push('Já existe um cadastro com este CPF')
      }
    } else if (step === 4) {
      if (pj) { ask(fullName(person.name), 'Nome do representante'); ask(validCpf(person.cpf), 'CPF válido'); ask(validZip(person.zip), 'CEP'); ask((person.address ?? '').trim().length >= 5, 'Endereço'); ask(person.city?.trim() && person.uf, 'Município e UF') }
      out.push(...mine)
    } else if (step === 5) defs.filter((d) => d.required && !d.waivable && !f.docs[d.type]).forEach((d) => out.push(d.type))
    else { ask(!minor || f.aceite.responsavel, 'Consentimento do responsável legal'); ask(f.aceite.privacidade, 'Aviso de privacidade'); ask(f.aceite.uso, 'Termo de uso') }
    return out
  }, [step, f, db, server, minor, pj, profile]) // eslint-disable-line react-hooks/exhaustive-deps
  const bad = badField(tried, problems)

  const STEPS = pj
    ? [['Crie sua conta', 'Uma conta individual para quem representa a instituição.'], ['Confirme seu e-mail', `Enviamos um código de 6 dígitos para ${f.email || 'seu e-mail'}.`], ['Como você participa?', 'Escolha o perfil. Você pode acumular outros depois, com a mesma conta.'], ['Dados da instituição', 'Como estão no cartão do CNPJ.'], ['Representante legal', 'Quem responde pela instituição e assina os aceites.'], ['Documentos', 'Legíveis, dentro da validade e completos.'], ['Termos e privacidade', 'Leia e marque cada um para enviar.']]
    : [['Crie sua conta', 'Uma conta individual, válida para todas as funções que você tiver.'], ['Confirme seu e-mail', `Enviamos um código de 6 dígitos para ${f.email || 'seu e-mail'}.`], ['Como você participa?', 'Escolha o perfil e onde você treina, atua ou trabalha.'], ['Dados pessoais', 'Como estão no documento de identidade.'], ['Dados do perfil', PROFILES[profile].name], ['Documentos', 'Legíveis, dentro da validade e completos.'], ['Termos e privacidade', minor ? 'O responsável legal lê e aceita com o menor.' : 'Leia e marque cada um para enviar.']]

  const args = (): SignupArgs => ({
    profile, institutionId: pj ? undefined : f.institutionId, coachId: (profile === 3 || profile === 4) && f.coachId ? f.coachId : undefined, category: categories.includes(f.category) ? f.category : undefined,
    person: { ...full, name: full.name ?? '', birth: pj ? '' : full.birth ?? '' } as PersonData, institution: pj ? { ...(f.inst as InstitutionData), type: profile === 8 ? 'federacao' : f.inst.type ?? 'clube' } : undefined,
    data: f.data, docs: defs.filter((d) => f.docs[d.type]).map((d) => ({ type: d.type, fileName: f.docs[d.type].name, size: f.docs[d.type].size, fileId: f.docs[d.type].fileId })),
    consents: versionsOf({ ...f.aceite, responsavel: minor && f.aceite.responsavel }), imageYears: f.aceite.imagem ? f.years : undefined,
  })

  const go = (n: number) => { setTried(false); setServerErr(''); setStep(n) }
  const next = async () => {
    setTried(true)
    if (problems.length || busy) return
    if (!server) {
      if (step < 6) return go(step + 1)
      if (signup(args())) { store(null); toast('Cadastro enviado. Acompanhe a situação por aqui.') }
      return
    }
    setBusy(true); setServerErr('')
    try {
      if (step === 0) { const r = await api.requestCode(f.email.trim()); setDevCode(r.devCode ?? ''); go(1) }
      else if (step === 1) {
        const r = await api.verify(f.email.trim(), f.code)
        if (r.userId) { store(null); loginWithServer(r.userId, r.db); toast('Você já tinha conta: entramos nela.', 'info'); return }
        useApp.setState({ db: r.db }); go(2)
      } else if (step < 6) go(step + 1)
      else { const r = await api.action<string>('signup', args(), { online: true }); store(null); loginWithServer(r.result, r.db); toast('Cadastro enviado. Acompanhe a situação por aqui.') }
    } catch (x) { setServerErr(x instanceof ApiError ? x.message : 'Não foi possível continuar. Tente de novo.') }
    finally { setBusy(false) }
  }

  /** Só na demonstração e em homologação: preenche a etapa com dados fictícios válidos. */
  const sample = () => {
    const n = 100 + Math.floor(Math.random() * 800)
    if (step === 0) set({ email: f.email || `teste${n}@exemplo.com`, phone: '(21) 99999-0000', pass: 'teste1234' })
    else if (step === 3 && pj) setI({ name: 'Associação Exemplo de Levantamento de Pesos', shortName: `Exemplo ${n}`, cnpj: demoCnpj(n), parentId: federations[0]?.id, email: `contato${n}@exemplo.org.br`, phone: '(21) 2222-0000', zip: '20040-002', address: 'Rua do Esporte, 100 — Centro', city: 'Rio de Janeiro', uf: 'RJ' })
    else if (step === 3) {
      const birth = person.birth || '1998-05-20', kid = isMinor({ birth })
      setP({ name: 'Marina Exemplo da Costa', birth, gender: person.gender ?? 'F', foreigner: false, cpf: demoCpf(n), rg: '20.123.456-7', rgIssuer: 'DETRAN/RJ', birthplace: 'Niterói/RJ', nationality: 'Brasileira', parent1: 'Sandra Exemplo da Costa', parent2: 'Paulo Exemplo da Costa', zip: '24020-091', address: 'Rua São João, 55 — Centro', city: 'Niterói', uf: 'RJ', emergency: { name: 'Sandra Exemplo da Costa', phone: '(21) 98888-0000', relation: 'Mãe' }, guardian: kid ? { name: 'Sandra Exemplo da Costa', cpf: demoCpf(n + 1000), relation: 'Mãe', phone: '(21) 98888-0000', email: `sandra${n}@exemplo.com`, inParents: true } : undefined })
    } else if (step === 4) { if (pj) setP({ name: 'Renata Exemplo Moreira', cpf: demoCpf(n), zip: '20040-002', address: 'Rua do Esporte, 200', city: 'Rio de Janeiro', uf: 'RJ' }); set({ data: { ...DATA_SAMPLE[profile] } }) }
    else if (step === 5) { set({ docs: Object.fromEntries(defs.filter((d) => !d.waivable).map((d) => [d.type, { name: 'documento-exemplo.pdf', size: 320000 }])) }); if (pj) setI({ photo: samplePhoto(25) }); else setP({ photo: samplePhoto() }) }
  }
  const canSample = (!server || (!!devCode && step !== 5)) && [0, 3, 4, 5].includes(step)

  const desktop = useDesktop()
  return (
    <div className="flex h-full" data-testid="cadastro">
    {desktop && (
      <PainelMarca compact>
        <h2 className="font-display text-[40px] font-bold leading-[1.05]">Crie sua conta em 7 etapas</h2>
        <ol className="mt-7 flex flex-col gap-1" aria-label="Etapas do cadastro">
          {STEPS.map(([t], i) => (
            <li key={t} aria-current={i === step ? 'step' : undefined} className={cx('flex items-center gap-3.5 py-1.5 text-[16px] transition-colors', i === step ? 'font-semibold' : i < step ? 'text-brand-ink/80' : 'text-brand-ink/50')}>
              <span className={cx('grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-bold tnum', i === step ? 'bg-gold text-gold-ink' : i < step ? 'bg-white/15' : 'border border-white/20')}>{i < step ? <Check size={16} /> : i + 1}</span>{t}
            </li>
          ))}
        </ol>
      </PainelMarca>
    )}
    <div className="flex h-full min-w-0 flex-1 flex-col pc-form">
      <header className="pad-x shrink-0 pb-3 lg:pb-5 lg:!pt-8" style={{ paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))' }}>
        <div className="flex h-12 items-center gap-2">
          <button onClick={() => (step === 0 || (step === 2 && server) ? onBack() : go(step - 1))} aria-label="Voltar" className="-ml-2 grid size-10 place-items-center rounded-full hover:bg-surface-2"><ChevronLeft size={24} /></button>
          {canSample && <button type="button" onClick={sample} className="ml-auto flex items-center gap-1.5 rounded-full bg-gold-soft px-3 py-1.5 text-[12.5px] font-semibold text-warn"><Sparkles size={14} />Dados de exemplo</button>}
          <span className={cx('text-[13px] font-semibold text-muted tnum', !canSample && 'ml-auto')}>{step + 1} de 7</span>
        </div>
        <div className="mt-1 flex gap-1.5 lg:hidden">{STEPS.map((s, i) => <span key={s[0]} className={cx('h-1 flex-1 rounded-full transition', i <= step ? 'bg-primary' : 'bg-line')} />)}</div>
        <h1 className="mt-4 font-display text-[28px] font-bold leading-tight lg:mt-3 lg:text-[34px]">{STEPS[step][0]}</h1>
        <p className="mt-1 text-[14px] text-muted">{STEPS[step][1]}</p>
      </header>

      <div ref={scroller} className="scroll-area pad-x flex min-h-0 flex-1 flex-col gap-4 pb-6 pt-2">
        {step === 0 && (<>
          <Field label="E-mail" htmlFor="su-email" error={bad('E-mail') ?? (tried && problems.includes('Já existe uma conta com este e-mail') ? 'Já existe uma conta com este e-mail. Entre com ela.' : undefined)}><Input id="su-email" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => set({ email: e.target.value })} placeholder="voce@email.com" /></Field>
          <Field label="Celular" htmlFor="su-phone" hint="Com DDD. Usado para avisos." error={bad('Celular')}><Input id="su-phone" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set({ phone: fmtPhone(e.target.value) })} placeholder="(21) 99999-0000" /></Field>
          {!server ? <Field label="Senha" htmlFor="su-pass" hint="Mínimo de 8 caracteres." error={bad('Senha com pelo menos 8 caracteres')}><Input id="su-pass" type="password" autoComplete="new-password" value={f.pass} onChange={(e) => set({ pass: e.target.value })} /></Field>
            : <p className="text-[13px] text-muted">Sem senha: para entrar, você recebe um código no e-mail.</p>}
          <Banner tone="info" title="Tenha em mãos">Documento de identidade (frente e verso), CPF, uma foto de rosto e os documentos do seu perfil. Para menores de 18 anos, também o documento do responsável.</Banner>
        </>)}

        {step === 1 && (<>
          {(!server || devCode) && <div className="flex items-center gap-3 rounded-2xl bg-warn-soft p-4 text-warn"><Mail size={22} /><span className="text-[14px] font-medium">{server ? 'Ambiente de testes: o código é' : 'Código de demonstração:'} <b className="font-mono">{server ? devCode : '482913'}</b></span></div>}
          <Field label="Código de verificação" htmlFor="su-code" error={tried && problems.length ? problems[0] : undefined}><Input id="su-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.code} onChange={(e) => set({ code: e.target.value.replace(/\D/g, '') })} className="text-center font-mono text-[24px] tracking-[.4em]" placeholder="••••••" /></Field>
          <button className="self-start text-[14px] font-semibold text-primary" disabled={busy} onClick={() => (server ? api.requestCode(f.email.trim()).then((r) => { setDevCode(r.devCode ?? ''); toast('Novo código enviado', 'info') }, (x) => setServerErr(x.message)) : toast('Novo código enviado', 'info'))}>Reenviar código</button>
        </>)}

        {step === 2 && (<>
          <div className="grid gap-2 lg:grid-cols-2" role="radiogroup" aria-label="Perfil">
            {([3, 4, 5, 6, 7, 8, 9] as ProfileId[]).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={f.profile === p} onClick={() => { if (p !== f.profile) set({ profile: p, institutionId: '', coachId: '', category: '', data: {}, docs: {}, aceite: {} }) }}
                className={cx('flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition', f.profile === p ? 'border-primary bg-primary-soft' : 'border-line bg-surface')}>
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl font-display text-[17px] font-bold', f.profile === p ? 'bg-primary text-primary-ink' : 'bg-surface-2 text-muted')}>{p}</span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{PROFILES[p].name}</span><span className="block text-[12.5px] leading-snug text-muted">{PROFILES[p].desc}</span></span>
                {f.profile === p && <Check size={20} className="text-primary" />}
              </button>
            ))}
          </div>
          <p className="text-[12.5px] text-muted">Gestor e equipe interna (perfis 1 e 2) são incluídos pela CBLP.</p>
          {!!f.profile && !pj && (
            <Field label={f.profile === 6 ? 'Federação' : f.profile === 7 ? 'Entidade ou federação em que atua' : 'Entidade'} htmlFor="su-inst" error={bad(f.profile === 6 ? 'Federação' : 'Entidade')} hint={f.profile === 7 ? undefined : 'Ela confirma o seu vínculo.'}>
              <Select id="su-inst" value={f.institutionId} onChange={(e) => set({ institutionId: e.target.value, coachId: '' })}><option value="">Escolha na lista</option>{entities.map((i) => <option key={i.id} value={i.id}>{i.shortName} · {i.city}/{i.uf}</option>)}</Select>
            </Field>
          )}
          {(f.profile === 3 || f.profile === 4) && f.institutionId && (
            <Field label="Treinador" htmlFor="su-coach" optional hint={coaches.length ? undefined : 'Nenhum treinador cadastrado nesta entidade ainda.'}><Select id="su-coach" value={f.coachId} onChange={(e) => set({ coachId: e.target.value })}><option value="">Definir depois</option>{coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          )}
          {pj && <Banner tone="info" icon={<Building2 size={19} />} title={f.profile === 8 ? 'Filiação à CBLP' : 'Filiação à federação'}>{f.profile === 8 ? 'A CBLP confirma o vínculo e a Secretaria confere os documentos.' : 'A federação do seu estado confirma o vínculo e a Secretaria confere os documentos.'}</Banner>}
        </>)}

        {step === 3 && !pj && <PersonFields id="su" v={person} set={setP} profile={profile} bad={bad} />}
        {step === 3 && pj && <InstitutionFields id="su" profile={profile as 8 | 9} v={f.inst} set={setI} bad={bad} federations={federations} />}

        {step === 4 && (<>
          {pj && (
            <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-4">
              <div className="font-display text-[17px] font-semibold">Representante legal</div>
              <Field label="Nome completo" htmlFor="su-rname" error={bad('Nome do representante')}><Input id="su-rname" autoComplete="name" value={person.name ?? ''} onChange={(e) => setP({ name: e.target.value })} /></Field>
              <Field label="CPF" htmlFor="su-rcpf" error={bad('CPF válido')}><Input id="su-rcpf" inputMode="numeric" value={person.cpf ?? ''} onChange={(e) => setP({ cpf: fmtCpf(e.target.value) })} placeholder="000.000.000-00" /></Field>
              <AddressFields id="su-r" v={person} set={setP} bad={bad} />
              <p className="text-[12.5px] text-muted">E-mail e celular do representante: {f.email} · {f.phone}</p>
            </div>
          )}
          <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-4">
            <div className="font-display text-[17px] font-semibold">{PROFILES[profile].name}</div>
            <ProfileFields id="su-d" profile={profile} data={f.data} set={(data) => set({ data })} bad={bad} />
            {f.profile === 4 && (
              <Field label="Categoria de peso" htmlFor="su-cat" optional hint="Vale até a primeira pesagem oficial. Depois, a categoria é a da última competição."><Select id="su-cat" value={categories.includes(f.category) ? f.category : ''} onChange={(e) => set({ category: e.target.value })}><option value="">Definir na primeira competição</option>{categories.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            )}
            {f.profile === 3 && <p className="text-[12.5px] text-muted">O peso do iniciante é informado pelo treinador.</p>}
          </div>
        </>)}

        {step === 5 && (<>
          {defs.map((d, i) => (
            <DocPick key={d.type} id={`su-doc-${i}`} type={d.type} value={f.docs[d.type]} optional={d.waivable} error={tried} photo={d.type === DOC.photo ? f.person.photo : d.type === DOC.logo ? f.inst.photo : undefined}
              onPhoto={(x) => (d.type === DOC.logo ? setI({ photo: x }) : setP({ photo: x }))}
              onChange={(x) => setF((o) => { const docs = { ...o.docs }; if (x) docs[d.type] = x; else delete docs[d.type]; return { ...o, docs } })} />
          ))}
          <p className="text-[12.5px] text-muted">Só a equipe da CBLP abre estes arquivos. Entidade, federação e treinador veem apenas se o documento foi conferido.</p>
        </>)}

        {step === 6 && (<>
          <AceiteTermos kinds={[...(minor ? ['responsavel' as const] : []), 'privacidade', 'uso', ...(pj ? [] : ['imagem' as const])]} value={f.aceite} onChange={(aceite) => set({ aceite })} years={f.years} onYears={(years) => set({ years })}
            vars={{ responsavel: guardian.name, cpf: guardian.cpf, parentesco: guardian.relation, menor: person.name, nascimento: person.birth }} />
          <Banner tone="info" title="Depois de enviar">{pj ? (profile === 8 ? 'A CBLP confirma o vínculo' : 'A federação confirma o vínculo') : profile === 7 ? 'A Secretaria recebe o cadastro' : profile === 6 ? 'A federação confirma o vínculo' : 'A entidade ou a federação confirma o vínculo'} e a Secretaria confere os documentos. Você acompanha cada etapa no app.</Banner>
        </>)}

        {serverErr && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] font-medium text-danger">{serverErr}</p>}
        {tried && problems.length > 0 && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] font-medium text-danger">{step === 6 ? 'Falta aceitar' : step === 5 ? 'Falta anexar' : 'Confira'}: {problems.join(', ')}.</p>}
      </div>

      <div className="pad-x shrink-0 border-t border-line bg-surface pt-3" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        <Button size="lg" full className="lg:ml-auto lg:!flex lg:!w-[220px]" disabled={busy} onClick={next}>{busy ? 'Aguarde…' : step === 6 ? 'Enviar cadastro' : 'Continuar'}</Button>
      </div>
    </div>
    </div>
  )
}
