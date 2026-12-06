import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ShieldCheck, ChevronLeft, QrCode, Mail, Check, RotateCcw } from 'lucide-react'
import { useApp } from '../../data/store'
import { PROFILES, UFS } from '../../data/labels'
import { profilesOf } from '../../data/permissions'
import type { ProfileId } from '../../data/types'
import { Avatar, Banner, Button, Checkbox, ConfirmSheet, Field, Input, Select } from '../../ui'
import { ProfileTag } from '../../ui/domain'
import { age, cx } from '../../data/util'
import { Verificar } from '../cadastro'
import { api, ApiError } from '../../data/backend'

/** Contas de demonstração: cobrem os 9 perfis, acumulação e representação de menor. */
const DEMO: { id: string; note: string }[] = [
  { id: 'p_marcos', note: 'Gestor nacional · decide encaminhamentos' },
  { id: 'p_juliana', note: 'Atendimento · triagem da fila' },
  { id: 'p_rafael', note: 'Registro e Filiação · analisa cadastros' },
  { id: 'p_ana', note: 'Atleta 59 kg · treinos, demandas e curso em andamento' },
  { id: 'p_pedro', note: 'Iniciante Sub-15 · menor com responsável' },
  { id: 'p_claudia', note: 'Responsável pelo Pedro · acesso limitado a ele' },
  { id: 'p_carlos', note: 'Treinador e árbitro · funções acumuladas' },
  { id: 'p_diego', note: 'Treinador sem vínculo com a Ana · acesso bloqueado' },
  { id: 'p_fernanda', note: 'Árbitra nacional · certificado emitido' },
  { id: 'p_luiza', note: 'Nutricionista na comissão técnica da Ana' },
  { id: 'p_roberto', note: 'Presidente da FLPERJ · âmbito estadual' },
  { id: 'p_tatiane', note: 'Secretária do Clube Força Carioca' },
]

export function Login() {
  const mode = useApp((s) => s.mode)
  const [view, setView] = useState<'entrar' | 'signup' | 'verificar'>('entrar')
  const [verifiedEmail, setVerifiedEmail] = useState('')
  if (view === 'signup') return <Signup onBack={() => { setVerifiedEmail(''); setView('entrar') }} verifiedEmail={verifiedEmail} />
  if (view === 'verificar') return <Verificar onClose={() => setView('entrar')} />
  if (mode === 'server') return <EntrarComCodigo onSignup={(email) => { setVerifiedEmail(email); setView('signup') }} onVerify={() => setView('verificar')} />
  return <Entrar onSignup={() => setView('signup')} onVerify={() => setView('verificar')} />
}

function Hero() {
  return (
    <div className="relative overflow-hidden bg-brand text-brand-ink" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <svg className="pointer-events-none absolute -right-16 -top-10 opacity-[.08]" width="300" height="300" viewBox="0 0 100 100" aria-hidden>
        {[46, 38, 30, 22].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="5" />)}
      </svg>
      <div className="pad-x relative pb-8 pt-10">
        <PlateMark className="h-8 w-20 text-brand-ink" />
        <div className="mt-5 eyebrow !text-[color:var(--gold)]">Confederação Brasileira de Levantamento de Pesos</div>
        <h1 className="mt-1.5 font-display text-[38px] font-bold leading-[1.02]">Sua vida esportiva em um só lugar.</h1>
        <p className="mt-2 max-w-[34ch] text-[14.5px] leading-snug text-brand-ink/75">Cadastro, carteirinha, demandas, treinos e cursos com a mesma conta, do iniciante à gestão nacional.</p>
      </div>
    </div>
  )
}

/** Entrada em produção: sem senha, com código de 6 dígitos enviado ao e-mail. */
function EntrarComCodigo({ onSignup, onVerify }: { onSignup: (email: string) => void; onVerify: () => void }) {
  const loginWithServer = useApp((s) => s.loginWithServer)
  const toast = useApp((s) => s.toast)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [devCode, setDevCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [demo, setDemo] = useState<{ id: string; name: string; email: string; note: string }[]>([])
  useEffect(() => {
    api.demoAccounts().then((r) => setDemo(DEMO.flatMap((d) => { const a = r.accounts.find((x) => x.id === d.id); return a ? [{ ...a, note: d.note }] : [] })), () => {})
  }, [])

  const pedir = async (e?: React.FormEvent, to = email) => {
    e?.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(to.trim())) return setErr('Informe um e-mail válido.')
    setBusy(true); setErr('')
    try { const r = await api.requestCode(to.trim()); setSent(true); setDevCode(r.devCode ?? ''); toast('Enviamos um código para o seu e-mail', 'info') }
    catch (x) { setErr(x instanceof ApiError ? x.message : 'Não foi possível enviar o código.') }
    finally { setBusy(false) }
  }
  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) return setErr('Digite os 6 números do código.')
    setBusy(true); setErr('')
    try {
      const r = await api.verify(email.trim(), code)
      if (r.userId) loginWithServer(r.userId, r.db)
      else onSignup(email.trim().toLowerCase())
    } catch (x) { setErr(x instanceof ApiError ? x.message : 'Não foi possível confirmar o código.') }
    finally { setBusy(false) }
  }

  return (
    <div className="scroll-area h-full">
      <Hero />
      <div className="pad-x flex flex-col gap-5 py-6">
        {!sent ? (
          <form onSubmit={pedir} className="flex flex-col gap-3" noValidate>
            <Field label="E-mail cadastrado" htmlFor="lg-email" error={err || undefined} hint="Enviamos um código de acesso. Não é preciso senha.">
              <Input id="lg-email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} placeholder="voce@email.com" />
            </Field>
            <Button type="submit" size="lg" full disabled={busy}>{busy ? 'Enviando…' : 'Receber código'}</Button>
            {demo.length > 0 && (
              <div className="mt-3 flex flex-col gap-2" data-testid="contas-demo">
                <div className="eyebrow">Ambiente de testes · entre como</div>
                {demo.map((d) => (
                  <button key={d.id} type="button" disabled={busy} onClick={() => { setEmail(d.email); pedir(undefined, d.email) }}
                    className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left active:scale-[.99]">
                    <span className="min-w-0 flex-1"><b className="block text-[14.5px] text-ink">{d.name}</b><span className="block truncate text-[13px] text-muted">{d.note}</span></span>
                    <ArrowRight size={18} className="text-muted" />
                  </button>
                ))}
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={confirmar} className="flex flex-col gap-3" noValidate>
            <p className="text-[14px] text-muted">Digite o código enviado para <b className="text-ink">{email}</b>. Ele vale por 10 minutos.</p>
            {devCode && <div className="flex items-center gap-3 rounded-2xl bg-warn-soft p-3 text-[13.5px] text-warn"><Mail size={18} />Ambiente de testes: o código é <b className="font-mono">{devCode}</b></div>}
            <Field label="Código de acesso" htmlFor="lg-code" error={err || undefined}>
              <Input id="lg-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setErr('') }} className="text-center font-mono text-[24px] tracking-[.4em]" placeholder="••••••" autoFocus />
            </Field>
            <Button type="submit" size="lg" full disabled={busy}>{busy ? 'Confirmando…' : 'Entrar'}</Button>
            <div className="flex justify-between text-[14px]">
              <button type="button" className="font-semibold text-primary" onClick={() => { setSent(false); setCode('') }}>Trocar e-mail</button>
              <button type="button" className="font-semibold text-primary" disabled={busy} onClick={() => pedir()}>Reenviar código</button>
            </div>
          </form>
        )}
        <div className="flex items-center justify-between text-[14px]">
          <button type="button" onClick={() => onSignup('')} className="font-semibold text-primary">Criar conta</button>
          <button type="button" onClick={onVerify} className="flex items-center gap-1.5 font-semibold text-primary"><QrCode size={16} />Conferir carteirinha</button>
        </div>
        <p className="flex items-start gap-2 text-[12px] leading-snug text-muted"><ShieldCheck size={16} className="shrink-0" />Cada acesso fica registrado. Contas de gestão têm sessão mais curta e pedem um novo código periodicamente.</p>
        <p className="text-center text-[12px] text-muted"><a className="underline" href="/termos.html" target="_blank" rel="noreferrer">Termos de uso</a> · <a className="underline" href="/privacidade.html" target="_blank" rel="noreferrer">Política de privacidade</a></p>
      </div>
    </div>
  )
}

function PlateMark({ className }: { className?: string }) {
  // Barra com anilhas: a marca do app.
  return (
    <svg viewBox="0 0 120 48" className={className} aria-hidden>
      <rect x="6" y="21" width="108" height="6" rx="2" fill="var(--gold)" />
      <rect x="18" y="6" width="10" height="36" rx="3" fill="currentColor" />
      <rect x="30" y="11" width="7" height="26" rx="2.5" fill="currentColor" opacity=".75" />
      <rect x="92" y="6" width="10" height="36" rx="3" fill="currentColor" />
      <rect x="83" y="11" width="7" height="26" rx="2.5" fill="currentColor" opacity=".75" />
    </svg>
  )
}

function Entrar({ onSignup, onVerify }: { onSignup: () => void; onVerify: () => void }) {
  const db = useApp((s) => s.db)
  const login = useApp((s) => s.login)
  const reset = useApp((s) => s.resetDemo)
  const toast = useApp((s) => s.toast)
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const p = db.people.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
    if (!p) return setErr('Não encontramos uma conta com este e-mail. Confira o endereço ou use uma conta de demonstração abaixo.')
    if (pass.length < 4) return setErr('Digite sua senha (nesta demonstração, qualquer senha com 4 ou mais caracteres).')
    login(p.id)
  }

  return (
    <div className="scroll-area h-full">
      <div className="relative overflow-hidden bg-brand text-brand-ink" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <svg className="pointer-events-none absolute -right-16 -top-10 opacity-[.08]" width="300" height="300" viewBox="0 0 100 100" aria-hidden>
          {[46, 38, 30, 22].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="5" />)}
        </svg>
        <div className="pad-x relative pb-8 pt-10">
          <PlateMark className="h-8 w-20 text-brand-ink" />
          <div className="mt-5 eyebrow !text-[color:var(--gold)]">Confederação Brasileira de Levantamento de Pesos</div>
          <h1 className="mt-1.5 font-display text-[38px] font-bold leading-[1.02]">Sua vida esportiva em um só lugar.</h1>
          <p className="mt-2 max-w-[34ch] text-[14.5px] leading-snug text-brand-ink/75">Cadastro, carteirinha, demandas, treinos e cursos com a mesma conta, do iniciante à gestão nacional.</p>
        </div>
      </div>

      <div className="pad-x flex flex-col gap-6 py-6">
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <Field label="E-mail" htmlFor="login-email">
            <Input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} placeholder="voce@email.com" />
          </Field>
          <Field label="Senha" htmlFor="login-pass" error={err || undefined}>
            <Input id="login-pass" type="password" autoComplete="current-password" value={pass} onChange={(e) => { setPass(e.target.value); setErr('') }} placeholder="Sua senha" />
          </Field>
          <Button type="submit" size="lg" full icon={<ArrowRight size={18} />} className="flex-row-reverse">Entrar</Button>
          <div className="flex items-center justify-between text-[14px]">
            <button type="button" onClick={onSignup} className="font-semibold text-primary">Criar conta</button>
            <button type="button" onClick={onVerify} className="flex items-center gap-1.5 font-semibold text-primary"><QrCode size={16} />Conferir carteirinha</button>
          </div>
        </form>

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-[20px] font-semibold">Contas de demonstração</h2>
            <p className="text-[13.5px] text-muted">Toque para entrar como cada perfil e ver o app com as permissões dele.</p>
          </div>
          <ul className="grid gap-2">
            {DEMO.map(({ id, note }) => {
              const p = db.people.find((x) => x.id === id)
              if (!p) return null
              const profs = profilesOf(db, id)
              return (
                <li key={id}>
                  <button onClick={() => { login(id); toast(`Você entrou como ${p.name.split(' ')[0]}`, 'info') }} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3 text-left transition hover:border-primary/50 active:scale-[.99]">
                    <Avatar name={p.name} hue={p.avatarHue} size={42} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{p.name}</span>
                      <span className="block text-[12.5px] leading-snug text-muted">{note}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {profs.length ? profs.map((x) => <ProfileTag key={x} p={x} />) : <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11.5px] font-semibold text-muted">Responsável legal</span>}
                      </span>
                    </span>
                    <ArrowRight size={18} className="text-muted" />
                  </button>
                </li>
              )
            })}
          </ul>
          <button onClick={() => setConfirmReset(true)} className="mx-auto mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-muted"><RotateCcw size={14} />Restaurar dados de demonstração</button>
        </section>
        <p className="flex items-start gap-2 text-[12px] leading-snug text-muted"><ShieldCheck size={16} className="shrink-0" />Contas administrativas usam verificação em duas etapas. Dados de demonstração ficam salvos apenas neste aparelho.</p>
      </div>
      <ConfirmSheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Restaurar dados de demonstração?" description="Tudo o que foi criado ou alterado neste aparelho volta ao estado inicial." confirmLabel="Restaurar" tone="danger" onConfirm={() => { reset(); toast('Dados de demonstração restaurados') }} />
    </div>
  )
}

// ---------------- Criar conta ----------------

const STEPS = ['Conta', 'Confirmação', 'Dados pessoais', 'Perfil e vínculo', 'Termos']

function Signup({ onBack, verifiedEmail = '' }: { onBack: () => void; verifiedEmail?: string }) {
  const db = useApp((s) => s.db)
  const signup = useApp((s) => s.signup)
  const toast = useApp((s) => s.toast)
  const mode = useApp((s) => s.mode)
  const server = mode === 'server'
  const loginWithServer = useApp((s) => s.loginWithServer)
  const [step, setStep] = useState(verifiedEmail ? 2 : 0)
  const [busy, setBusy] = useState(false)
  const [devCode, setDevCode] = useState('')
  const [serverErr, setServerErr] = useState('')
  const [f, setF] = useState({ email: verifiedEmail, phone: '', pass: '', code: '', name: '', birth: '', cpf: '', city: '', uf: 'RJ', profile: 4 as ProfileId, institutionId: 'i_forca', coachId: '', category: '', gName: '', gEmail: '', gRel: 'Mãe', terms: false, lgpd: false, comms: true })
  const [touched, setTouched] = useState(false)
  const set = (k: keyof typeof f, v: string | boolean | number) => setF((x) => ({ ...x, [k]: v }))
  const minor = f.birth ? age(f.birth) < 18 : false

  const coaches = useMemo(() => db.vinculos.filter((v) => v.kind === 'treinador' && v.institutionId === f.institutionId && v.status === 'ativo').map((v) => db.people.find((p) => p.id === v.personId)!), [db, f.institutionId])
  const institutions = db.institutions.filter((i) => i.type !== 'confederacao' && (f.profile === 8 ? i.type === 'federacao' : f.profile === 9 ? i.type !== 'federacao' : true))

  const errors: Record<number, string | null> = {
    0: !/^\S+@\S+\.\S+$/.test(f.email) ? 'Informe um e-mail válido.' : f.phone.replace(/\D/g, '').length < 10 ? 'Informe o celular com DDD.' : !server && f.pass.length < 8 ? 'A senha precisa de pelo menos 8 caracteres.' : !server && db.people.some((p) => p.email.toLowerCase() === f.email.toLowerCase()) ? 'Já existe uma conta com este e-mail. Entre com ela ou recupere o acesso.' : null,
    1: server ? (f.code.length !== 6 ? 'Digite os 6 números do código.' : null) : f.code !== '482913' ? 'Código incorreto. Nesta demonstração, use 482913.' : null,
    2: f.name.trim().split(' ').length < 2 ? 'Informe nome e sobrenome.' : !f.birth ? 'Informe a data de nascimento.' : !f.city ? 'Informe o município.' : minor && (!f.gName || !/^\S+@\S+\.\S+$/.test(f.gEmail)) ? 'Para menores de 18 anos, informe nome e e-mail do responsável.' : null,
    3: !f.institutionId ? 'Escolha a instituição.' : null,
    4: !f.terms || !f.lgpd ? 'Aceite os termos de uso e o tratamento de dados para continuar.' : null,
  }
  const err = errors[step]
  const args = () => ({ name: f.name.trim(), birth: f.birth, email: f.email.trim().toLowerCase(), phone: f.phone, city: f.city, uf: f.uf, cpf: f.cpf || undefined, profile: f.profile, institutionId: f.institutionId, coachId: f.coachId || undefined, category: f.category || undefined, guardian: minor ? { name: f.gName, email: f.gEmail, relation: f.gRel } : undefined })
  const nextServer = async () => {
    setBusy(true); setServerErr('')
    try {
      if (step === 0) { const r = await api.requestCode(f.email.trim()); setDevCode(r.devCode ?? ''); setStep(1) }
      else if (step === 1) {
        const r = await api.verify(f.email.trim(), f.code)
        if (r.userId) { loginWithServer(r.userId, r.db); toast('Você já tinha conta: entramos nela.', 'info'); return }
        setStep(2)
      } else if (step < STEPS.length - 1) setStep(step + 1)
      else {
        const r = await api.action<string>('signup', args(), { online: true })
        loginWithServer(r.result, r.db)
        toast('Conta criada. Seu cadastro foi enviado para análise.')
      }
    } catch (x) { setServerErr(x instanceof ApiError ? x.message : 'Não foi possível continuar. Tente de novo.') }
    finally { setBusy(false) }
  }
  const next = () => {
    setTouched(true)
    if (err) return
    setTouched(false)
    if (server) { nextServer(); return }
    if (step < STEPS.length - 1) return setStep(step + 1)
    signup({ name: f.name.trim(), birth: f.birth, email: f.email.trim(), phone: f.phone, city: f.city, uf: f.uf, cpf: f.cpf || undefined, profile: f.profile, institutionId: f.institutionId, coachId: f.coachId || undefined, category: f.category || undefined, guardian: minor ? { name: f.gName, email: f.gEmail, relation: f.gRel } : undefined })
    toast('Conta criada. Seu cadastro foi enviado para análise.')
  }

  return (
    <div className="flex h-full flex-col">
      <header className="pad-x shrink-0 pb-3" style={{ paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))' }}>
        <div className="flex h-12 items-center">
          <button onClick={() => (step ? setStep(step - 1) : onBack())} aria-label="Voltar" className="-ml-2 grid size-10 place-items-center rounded-full hover:bg-surface-2"><ChevronLeft size={24} /></button>
          <span className="ml-auto text-[13px] font-semibold text-muted tnum">Etapa {step + 1} de {STEPS.length}</span>
        </div>
        <div className="mt-1 flex gap-1.5">{STEPS.map((s, i) => <span key={s} className={cx('h-1 flex-1 rounded-full transition', i <= step ? 'bg-primary' : 'bg-line')} />)}</div>
        <h1 className="mt-4 font-display text-[28px] font-bold leading-tight">{['Crie sua conta', 'Confirme seu contato', 'Seus dados', 'Perfil e vínculo', 'Termos e privacidade'][step]}</h1>
        <p className="mt-1 text-[14px] text-muted">{['Uma conta individual, válida para todas as funções que você tiver.', `Enviamos um código de 6 dígitos para ${f.email || 'seu e-mail'}.`, 'Pedimos só o necessário para identificar você.', 'Escolha como você participa. A instituição e a CBLP validam o pedido.', 'Leia e confirme para enviar o cadastro.'][step]}</p>
      </header>

      <div className="scroll-area pad-x flex min-h-0 flex-1 flex-col gap-4 pb-6 pt-2">
        {step === 0 && (<>
          <Field label="E-mail" htmlFor="su-email"><Input id="su-email" type="email" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} placeholder="voce@email.com" /></Field>
          <Field label="Celular" htmlFor="su-phone" hint="Usado para avisos e verificação de identidade."><Input id="su-phone" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="(21) 99999-0000" /></Field>
          {!server && <Field label="Senha" htmlFor="su-pass" hint="Mínimo de 8 caracteres."><Input id="su-pass" type="password" autoComplete="new-password" value={f.pass} onChange={(e) => set('pass', e.target.value)} /></Field>}
          {server && <p className="text-[13px] text-muted">Sem senha: para entrar, você recebe um código no e-mail.</p>}
        </>)}
        {step === 1 && (<>
          {!server ? <div className="flex items-center gap-3 rounded-2xl bg-primary-soft p-4 text-primary"><Mail size={22} /><span className="text-[14px] font-medium text-ink">Código de demonstração: <b className="font-mono">482913</b></span></div>
            : devCode ? <div className="flex items-center gap-3 rounded-2xl bg-warn-soft p-4 text-warn"><Mail size={22} /><span className="text-[14px] font-medium">Ambiente de testes: o código é <b className="font-mono">{devCode}</b></span></div> : null}
          <Field label="Código de verificação" htmlFor="su-code"><Input id="su-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.code} onChange={(e) => set('code', e.target.value.replace(/\D/g, ''))} className="text-center font-mono text-[24px] tracking-[.4em]" placeholder="••••••" /></Field>
          <button className="self-start text-[14px] font-semibold text-primary" disabled={busy} onClick={() => (server ? api.requestCode(f.email.trim()).then((r) => { setDevCode(r.devCode ?? ''); toast('Novo código enviado', 'info') }, (x) => setServerErr(x.message)) : toast('Novo código enviado', 'info'))}>Reenviar código</button>
        </>)}
        {step === 2 && (<>
          <Field label="Nome completo" htmlFor="su-name"><Input id="su-name" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nascimento" htmlFor="su-birth"><Input id="su-birth" type="date" value={f.birth} onChange={(e) => set('birth', e.target.value)} /></Field>
            <Field label="CPF" htmlFor="su-cpf" optional><Input id="su-cpf" inputMode="numeric" value={f.cpf} onChange={(e) => set('cpf', e.target.value)} placeholder="000.000.000-00" /></Field>
          </div>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Field label="Município" htmlFor="su-city"><Input id="su-city" autoComplete="address-level2" value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="UF" htmlFor="su-uf"><Select id="su-uf" value={f.uf} onChange={(e) => set('uf', e.target.value)}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
          </div>
          {minor && (
            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
              <div><div className="font-semibold">Responsável legal</div><p className="text-[13px] text-muted">Menores de 18 anos precisam de um responsável identificado. Ele recebe acesso próprio, limitado a você, sem compartilhar senha.</p></div>
              <Field label="Nome do responsável" htmlFor="su-gname"><Input id="su-gname" value={f.gName} onChange={(e) => set('gName', e.target.value)} /></Field>
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <Field label="E-mail do responsável" htmlFor="su-gemail"><Input id="su-gemail" type="email" value={f.gEmail} onChange={(e) => set('gEmail', e.target.value)} /></Field>
                <Field label="Relação" htmlFor="su-grel"><Select id="su-grel" value={f.gRel} onChange={(e) => set('gRel', e.target.value)}>{['Mãe', 'Pai', 'Tutor(a)', 'Avó/Avô', 'Outro'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              </div>
            </div>
          )}
        </>)}
        {step === 3 && (<>
          <div className="grid gap-2" role="radiogroup" aria-label="Perfil">
            {([3, 4, 5, 6, 7, 8, 9] as ProfileId[]).map((p) => (
              <button key={p} role="radio" aria-checked={f.profile === p} onClick={() => { set('profile', p); set('institutionId', p === 8 ? 'i_flperj' : 'i_forca') }}
                className={cx('flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition', f.profile === p ? 'border-primary bg-primary-soft' : 'border-line bg-surface')}>
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl font-display text-[17px] font-bold', f.profile === p ? 'bg-primary text-primary-ink' : 'bg-surface-2 text-muted')}>{p}</span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{PROFILES[p].name}</span><span className="block text-[12.5px] leading-snug text-muted">{PROFILES[p].desc}</span></span>
                {f.profile === p && <Check size={20} className="text-primary" />}
              </button>
            ))}
          </div>
          <p className="text-[12.5px] text-muted">Gestor e equipe interna (perfis 1 e 2) são concedidos pela CBLP. Você poderá solicitar outras funções depois, sem criar nova conta.</p>
          <Field label={f.profile === 8 || f.profile === 9 ? 'Instituição que você representa' : 'Instituição de vínculo'} htmlFor="su-inst">
            <Select id="su-inst" value={f.institutionId} onChange={(e) => set('institutionId', e.target.value)}>{institutions.map((i) => <option key={i.id} value={i.id}>{i.shortName} · {i.city}/{i.uf}</option>)}</Select>
          </Field>
          {(f.profile === 3 || f.profile === 4) && (<>
            <Field label="Treinador" htmlFor="su-coach" optional><Select id="su-coach" value={f.coachId} onChange={(e) => set('coachId', e.target.value)}><option value="">Ainda não sei</option>{coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Categoria de peso" htmlFor="su-cat" optional><Select id="su-cat" value={f.category} onChange={(e) => set('category', e.target.value)}><option value="">Definir depois</option>{['49 kg', '55 kg', '59 kg', '61 kg', '64 kg', '67 kg', '71 kg', '73 kg', '76 kg', '81 kg', '89 kg', '96 kg', '102 kg', '109 kg', '+109 kg'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          </>)}
        </>)}
        {step === 4 && (<>
          <div className="rounded-2xl border border-line bg-surface p-4 text-[13.5px] leading-relaxed text-muted">
            <p className="mb-2 font-semibold text-ink">Como usamos seus dados</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Identificação esportiva, vínculos e filiação junto à CBLP e às federações.</li>
              <li>Dados de saúde e de treino só são vistos por você, seu responsável, seu treinador vinculado e quem você autorizar.</li>
              <li>Cada acesso e alteração fica registrado. Você pode pedir cópia, correção ou exclusão quando aplicável.</li>
            </ul>
          </div>
          <Checkbox id="su-terms" checked={f.terms} onChange={(v) => set('terms', v)} label="Li e aceito os Termos de Uso" />
          <Checkbox id="su-lgpd" checked={f.lgpd} onChange={(v) => set('lgpd', v)} label="Autorizo o tratamento dos meus dados para as finalidades acima (LGPD)" />
          <Checkbox id="su-comms" checked={f.comms} onChange={(v) => set('comms', v)} label="Quero receber comunicados por e-mail" description="Você pode mudar isso a qualquer momento." />
          <Banner tone="info" title="Depois de enviar">Seu acesso fica limitado ao próprio cadastro até a análise. Você poderá enviar documentos e acompanhar tudo pelo app.</Banner>
        </>)}
        {serverErr && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] font-medium text-danger">{serverErr}</p>}
        {serverErr && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] font-medium text-danger">{serverErr}</p>}
        {touched && err && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13.5px] font-medium text-danger">{err}</p>}
      </div>

      <div className="pad-x shrink-0 border-t border-line bg-surface pt-3" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        <Button size="lg" full disabled={busy} onClick={next}>{busy ? 'Aguarde…' : step === STEPS.length - 1 ? 'Enviar cadastro' : 'Continuar'}</Button>
      </div>
    </div>
  )
}
