import { useEffect, useState } from 'react'
import { ArrowRight, ShieldCheck, QrCode, Mail, RotateCcw } from 'lucide-react'
import { useApp } from '../../data/store'
import { profilesOf } from '../../data/permissions'
import { Avatar, Button, ConfirmSheet, Field, Input } from '../../ui'
import { ProfileTag, SituacaoPill } from '../../ui/domain'
import { Verificar } from '../cadastro'
import { api, ApiError } from '../../data/backend'
import { useDesktop } from '../../ui/useDesktop'
import { LogoAnimada, NomeAnimado } from '../../ui/Logo'
import { Cadastro } from './Cadastro'
import { PainelMarca, Textura } from './Layout'

/** Contas de demonstração: cobrem os 9 perfis, acumulação e representação de menor. */
const DEMO: { id: string; note: string }[] = [
  { id: 'p_marcos', note: 'Gestor · acesso total, setores e cargos' },
  { id: 'p_rafael', note: 'Secretaria · confere e aprova os cadastros' },
  { id: 'p_igor', note: 'Operacional · competições e inscrições' },
  { id: 'p_denise', note: 'Integridade e Compliance · acessos e suspensões' },
  { id: 'p_ana', note: 'Atleta · treinos, competições e carteirinha' },
  { id: 'p_pedro', note: 'Iniciante · menor de idade com responsável' },
  { id: 'p_claudia', note: 'Responsável pelo Pedro · acesso limitado a ele' },
  { id: 'p_carlos', note: 'Treinador e árbitro · funções acumuladas' },
  { id: 'p_diego', note: 'Treinador sem vínculo com a Ana · acesso bloqueado' },
  { id: 'p_fernanda', note: 'Árbitra nacional · escala de arbitragem' },
  { id: 'p_luiza', note: 'Nutricionista · registra atendimentos da Ana' },
  { id: 'p_roberto', note: 'Presidente da FLPERJ · confirma vínculos do estado' },
  { id: 'p_tatiane', note: 'Clube Força Carioca · inscreve atletas' },
  { id: 'p_joao', note: 'Cadastro com exigência · corrigir e reenviar' },
  { id: 'p_yuri', note: 'Cadastro em análise pela Secretaria' },
  { id: 'p_bruno', note: 'Registro vencido · atestado fora da validade' },
]

export function Login() {
  const mode = useApp((s) => s.mode)
  const [view, setView] = useState<'entrar' | 'signup' | 'verificar'>('entrar')
  const [verifiedEmail, setVerifiedEmail] = useState('')
  if (view === 'signup') return <Cadastro onBack={() => { setVerifiedEmail(''); setView('entrar') }} verifiedEmail={verifiedEmail} />
  if (view === 'verificar') return <Verificar onClose={() => setView('entrar')} />
  if (mode === 'server') return <EntrarComCodigo onSignup={(email) => { setVerifiedEmail(email); setView('signup') }} onVerify={() => setView('verificar')} />
  return <Entrar onSignup={() => setView('signup')} onVerify={() => setView('verificar')} />
}

function Hero() {
  return (
    <div className="relative overflow-hidden bg-brand text-brand-ink" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <Textura className="pointer-events-none absolute -right-28 -top-16 w-[340px] opacity-[.07]" />
      <div className="pad-x relative mx-auto max-w-[560px] pb-8 pt-9">
        <div className="flex items-center gap-4">
          <LogoAnimada className="h-[72px] w-[76px]" />
          <span>
            <NomeAnimado className="text-[36px] tracking-wide" delay={1.45} />
            <span className="lg-after mt-0.5 block text-[12.5px] leading-snug text-brand-ink/70" style={{ animationDelay: '1.7s' }}>Confederação Brasileira de<br />Levantamento de Pesos</span>
          </span>
        </div>
        <h1 className="mt-7 font-display text-[36px] font-bold leading-[1.02]">Sua vida esportiva em um só lugar.</h1>
        <p className="mt-2 max-w-[36ch] text-[14.5px] leading-snug text-brand-ink/75">Cadastro, carteirinha, demandas, treinos e cursos com a mesma conta.</p>
      </div>
    </div>
  )
}

/** Entrada: em duas colunas no computador, em uma no telefone. */
function Entrada({ children }: { children: React.ReactNode }) {
  const desktop = useDesktop()
  if (!desktop) return <div className="scroll-area h-full"><Hero /><div className="pad-x mx-auto flex max-w-[560px] flex-col gap-6 py-6">{children}</div></div>
  return (
    <div className="flex h-full">
      <PainelMarca />
      <div className="scroll-area flex min-w-0 flex-1 flex-col px-10">
        <div className="mx-auto my-auto flex w-full max-w-[560px] flex-col gap-6 py-12">
          <h2 className="font-display text-[34px] font-bold leading-tight">Entrar na sua conta</h2>
          {children}
        </div>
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
      else { useApp.setState({ db: r.db }); onSignup(email.trim().toLowerCase()) }
    } catch (x) { setErr(x instanceof ApiError ? x.message : 'Não foi possível confirmar o código.') }
    finally { setBusy(false) }
  }

  return (
    <Entrada>
        {!sent ? (
          <form onSubmit={pedir} className="flex flex-col gap-3" noValidate>
            <Field label="E-mail cadastrado" htmlFor="lg-email" error={err || undefined} hint="Enviamos um código de acesso. Não é preciso senha.">
              <Input id="lg-email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} placeholder="voce@email.com" />
            </Field>
            <Button type="submit" size="lg" full disabled={busy}>{busy ? 'Enviando…' : 'Receber código'}</Button>
            {demo.length > 0 && (
              <div className="mt-3 grid gap-2 lg:grid-cols-2" data-testid="contas-demo">
                <h2 className="font-display text-[20px] font-semibold lg:col-span-2">Ambiente de testes: entre como</h2>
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
    </Entrada>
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
    <Entrada>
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
            <p className="text-[13.5px] text-muted">Escolha uma para entrar e ver o sistema com as permissões do perfil.</p>
          </div>
          <ul className="grid gap-2 lg:grid-cols-2">
            {DEMO.map(({ id, note }) => {
              const p = db.people.find((x) => x.id === id)
              if (!p) return null
              const profs = profilesOf(db, id)
              return (
                <li key={id}>
                  <button onClick={() => { login(id); toast(`Você entrou como ${p.name.split(' ')[0]}`, 'info') }} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3 text-left transition hover:border-primary/50 active:scale-[.99]">
                    <Avatar name={p.name} hue={p.avatarHue} photo={p.photo} size={42} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{p.name}</span>
                      <span className="block text-[12.5px] leading-snug text-muted">{note}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {profs.length ? profs.map((x) => <ProfileTag key={x} p={x} />) : p.status === 'ativo' && <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11.5px] font-semibold text-muted">Responsável legal</span>}
                        {p.status !== 'ativo' && <SituacaoPill s={p.status} />}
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
      <ConfirmSheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Restaurar dados de demonstração?" description="Tudo o que foi criado ou alterado neste aparelho volta ao estado inicial." confirmLabel="Restaurar" tone="danger" onConfirm={() => { reset(); toast('Dados de demonstração restaurados') }} />
    </Entrada>
  )
}
