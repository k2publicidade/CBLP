import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { ShieldCheck, WifiOff, Sun, ChevronLeft, ScanLine, CircleAlert, CheckCircle2, XCircle } from 'lucide-react'
import { useApp } from '../../data/store'
import { api } from '../../data/backend'
const verifyRemoteShape = () => ({ ok: false }) as { ok: boolean; kind?: string; rows?: [string, string][]; note?: string; outdated?: boolean }
import { useCtx, useGo } from '../../nav'
import { activeGrants } from '../../data/permissions'
import { PROFILES, SITUACAO } from '../../data/labels'
import type { Person, RoleGrant } from '../../data/types'
import { Avatar, Banner, Button, Field, Input, Screen, Segmented } from '../../ui'
import { date, dateTime, ago, cx } from '../../data/util'

export function useQr(text: string, dark = '#0B1E3A') {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark, light: '#0000' } }).then(setSvg).catch(() => setSvg(''))
  }, [text, dark])
  return svg
}

/** Token de verificação: muda quando a situação muda; a conferência mostra só o mínimo necessário. */
export const verifyCode = (p: Person, g: RoleGrant) => `${p.cblpId}-${g.profile}${p.status.slice(0, 2).toUpperCase()}`

function validity(db: ReturnType<typeof useCtx>['db'], p: Person, g: RoleGrant) {
  const inst = db.institutions.find((i) => i.id === g.institutionId)
  const medical = db.documents.find((d) => d.ownerId === p.id && d.type.startsWith('Atestado'))
  const dates = [inst?.affiliation?.validUntil, (g.profile === 3 || g.profile === 4) ? medical?.validUntil : undefined].filter(Boolean) as string[]
  return dates.sort()[0]
}

export function Carteirinha() {
  const c = useCtx()
  const go = useGo()
  const online = useApp((s) => s.online)
  const lastSyncAt = useApp((s) => s.lastSyncAt)
  const p = c.db.people.find((x) => x.id === c.userId)!
  const grants = activeGrants(c.db, p.id).filter((g) => g.profile !== 1 && g.profile !== 2 ? true : true)
  const [gid, setGid] = useState(grants[0]?.id)
  const g = grants.find((x) => x.id === gid) ?? grants[0]
  const [bright, setBright] = useState(false)

  if (!g) {
    return (
      <Screen title="Carteirinha" back>
        <Banner tone="warn" title="Carteirinha indisponível">
          {p.status === 'pendente' || p.status === 'complementacao' ? 'A identificação digital é liberada quando o seu cadastro e o seu perfil forem aprovados.' : 'Sua conta não tem um perfil ativo com identificação digital. Responsáveis legais acessam a carteirinha da pessoa representada.'}
        </Banner>
      </Screen>
    )
  }
  const inst = c.db.institutions.find((i) => i.id === g.institutionId)
  const vinc = c.db.vinculos.find((v) => v.personId === p.id && v.institutionId === g.institutionId && v.status === 'ativo')
  const until = validity(c.db, p, g)
  const blocked = p.status !== 'ativo' || g.status !== 'ativo'

  return (
    <Screen title="Carteirinha" back subtitle="Mostre esta tela para comprovar sua identificação na CBLP.">
      {grants.length > 1 && <Segmented value={g.id} onChange={setGid} options={grants.map((x) => ({ value: x.id, label: PROFILES[x.profile].short }))} />}
      <IdCard p={p} g={g} instName={inst?.name ?? ''} category={vinc?.category} until={until} blocked={blocked} bright={bright} />
      {!online ? (
        <Banner tone="warn" icon={<WifiOff size={19} />} title={`Sem conexão · última atualização ${ago(lastSyncAt)}`}>
          A carteirinha mostra a situação de {dateTime(lastSyncAt)}. A conferência pelo QR precisa de conexão para confirmar a situação atual.
        </Banner>
      ) : (
        <p className="flex items-center gap-2 text-[12.5px] text-muted"><ShieldCheck size={15} className="text-ok" />Situação conferida agora · {dateTime(new Date().toISOString())}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={<Sun size={17} />} onClick={() => setBright(!bright)}>{bright ? 'Brilho normal' : 'Destacar QR'}</Button>
        <Button variant="secondary" icon={<ScanLine size={17} />} onClick={() => go({ name: 'verificar', code: verifyCode(p, g) })}>Testar conferência</Button>
      </div>
      <p className="text-[12.5px] leading-snug text-muted">Quem ler o QR vê apenas nome abreviado, função, instituição, situação e vigência. Nenhum documento ou dado de contato é exibido.</p>
    </Screen>
  )
}

export function IdCard({ p, g, instName, category, until, blocked, bright }: { p: Person; g: RoleGrant; instName: string; category?: string; until?: string; blocked?: boolean; bright?: boolean }) {
  const code = verifyCode(p, g)
  const qr = useQr(`https://app.cblp.org.br/verificar/${code}`)
  return (
    <div className={cx('relative overflow-hidden rounded-[22px] bg-brand text-brand-ink shadow-xl transition', bright && 'ring-4 ring-gold')}>
      <svg className="pointer-events-none absolute -right-24 -top-24 opacity-[.07]" width="300" height="300" viewBox="0 0 100 100" aria-hidden>
        {[46, 37, 28].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="6" />)}
      </svg>
      <div className="relative flex items-center justify-between px-5 pt-4">
        <span className="font-display text-[15px] font-bold tracking-[.12em]">CBLP</span>
        <span className="rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gold-ink">{PROFILES[g.profile].name}</span>
      </div>
      <div className="relative flex gap-4 px-5 pb-4 pt-4">
        <Avatar name={p.name} hue={p.avatarHue} size={64} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-[22px] font-bold leading-tight">{p.name}</div>
          <div className="mt-0.5 font-mono text-[13px] text-brand-ink/70">{p.cblpId}</div>
          <div className="mt-1 text-[13px] leading-snug text-brand-ink/80">{instName}</div>
        </div>
      </div>
      <div className="relative grid grid-cols-3 gap-px border-t border-white/10 bg-white/10 text-[11px]">
        {[['Situação', SITUACAO[blocked ? (p.status === 'ativo' ? g.status : p.status) : 'ativo'].label], [category ? 'Categoria' : 'Âmbito', category ?? (g.scope ? g.scope[0].toUpperCase() + g.scope.slice(1) : '—')], ['Vigência', until ? `até ${date(until)}` : 'Indeterminada']].map(([k, v]) => (
          <div key={k} className="bg-brand px-3 py-2.5"><div className="uppercase tracking-wider text-brand-ink/55">{k}</div><div className="mt-0.5 text-[13px] font-semibold">{v}</div></div>
        ))}
      </div>
      <div className={cx('relative flex items-center gap-4 p-4 transition', bright ? 'bg-white' : 'bg-[#F4F6FA]')}>
        <div className="size-[116px] shrink-0 rounded-lg bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR code de conferência" role="img" />
        <div className="min-w-0 text-[#0E1A2E]">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[#56647B]">Conferência</div>
          <div className="mt-1 font-mono text-[12.5px] [overflow-wrap:anywhere]">{code}</div>
          <div className="mt-2 text-[12px] leading-snug text-[#56647B]">Aponte a câmera ou digite o código em app.cblp.org.br/verificar</div>
        </div>
      </div>
      {blocked && (
        <div className="absolute inset-0 grid place-items-center bg-[rgb(120_20_20/.82)] p-6 text-center text-white">
          <div><CircleAlert className="mx-auto" size={32} /><div className="mt-2 font-display text-[22px] font-bold">Identificação não válida</div><p className="text-[13px] opacity-85">Situação: {SITUACAO[p.status === 'ativo' ? g.status : p.status].label}</p></div>
        </div>
      )}
    </div>
  )
}

/** Conferência de autenticidade de carteirinha ou certificado — mostra apenas o mínimo. */
export function Verificar({ code: initial, onClose }: { code?: string; onClose?: () => void }) {
  const db = useApp((s) => s.db)
  const online = useApp((s) => s.online)
  const [code, setCode] = useState(initial ?? '')
  const [checked, setChecked] = useState(initial ?? '')
  const server = useApp((s) => s.mode === 'server')
  const [remote, setRemote] = useState<ReturnType<typeof verifyRemoteShape> | null>(null)
  useEffect(() => {
    if (!server || !checked.trim()) { setRemote(null); return }
    let alive = true
    api.verifyPublic(checked.trim()).then((r) => { if (alive) setRemote(r as never) }, () => { if (alive) setRemote({ ok: false } as never) })
    return () => { alive = false }
  }, [checked, server])
  const local = useMemo(() => {
    const q = checked.trim().toUpperCase()
    if (!q) return null
    if (q.startsWith('CBLP-CERT-')) {
      const cert = db.certificates.find((x) => x.code === q)
      if (!cert) return { ok: false as const }
      const person = db.people.find((x) => x.id === cert.personId)!
      const course = db.courses.find((x) => x.id === cert.courseId)!
      return { ok: cert.status !== 'invalidado', kind: 'Certificado', rows: [['Titular', abbrev(person.name)], ['Curso', course.title], ['Carga horária', `${cert.hours} h`], ['Emitido em', date(cert.issuedAt)], ['Situação', cert.status === 'valido' ? 'Válido' : cert.status === 'corrigido' ? 'Válido (corrigido)' : 'Invalidado']] as [string, string][], note: cert.statusNote }
    }
    const m = q.match(/^(CBLP-\d{6})-(\d)([A-Z]{2})$/)
    if (!m) return { ok: false as const }
    const person = db.people.find((x) => x.cblpId === m[1])
    const g = person && db.grants.find((x) => x.personId === person.id && x.profile === Number(m[2]))
    if (!person || !g) return { ok: false as const }
    const current = verifyCode(person, g)
    const valid = person.status === 'ativo' && g.status === 'ativo'
    const inst = db.institutions.find((i) => i.id === g.institutionId)
    return { ok: valid, outdated: current !== q, kind: 'Carteirinha', rows: [['Titular', abbrev(person.name)], ['Função', PROFILES[g.profile].name], ['Instituição', inst?.shortName ?? '—'], ['Situação', SITUACAO[person.status === 'ativo' ? g.status : person.status].label], ['Vigência', validity(db, person, g) ? `até ${date(validity(db, person, g))}` : 'Indeterminada']] as [string, string][] }
  }, [checked, db])
  const result = server ? remote : local

  const body = (
    <>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setChecked(code) }}>
        <Field label="Código da carteirinha ou do certificado" htmlFor="verify-code"><div className="flex gap-2"><Input id="verify-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CBLP-024318-4AT" className="font-mono uppercase" /><Button type="submit">Conferir</Button></div></Field>
      </form>
      {!initial && <div className="flex flex-wrap gap-2 text-[12.5px]"><span className="text-muted">Exemplos:</span>{['CBLP-024318-4AT', 'CBLP-CERT-7Q2K-91XA', 'CBLP-000000-4AT'].map((x) => <button key={x} className="font-mono font-semibold text-primary" onClick={() => { setCode(x); setChecked(x) }}>{x}</button>)}</div>}
      {!online && <Banner tone="warn" title="Sem conexão">A conferência precisa de conexão para confirmar a situação atual. Nenhum resultado antigo é mostrado como verificação.</Banner>}
      {online && result && (result.ok === false && !('rows' in result) ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-danger/30 bg-danger-soft p-6 text-center"><XCircle size={34} className="text-danger" /><div className="font-display text-[20px] font-bold">Código não encontrado</div><p className="text-[13.5px] text-muted">Confira se o código foi digitado corretamente. Se o problema continuar, a identificação não é válida.</p></div>
      ) : 'rows' in result ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className={cx('flex items-center gap-3 p-4', result.ok && !('outdated' in result && result.outdated) ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger')}>
            {result.ok && !('outdated' in result && result.outdated) ? <CheckCircle2 size={28} /> : <XCircle size={28} />}
            <div><div className="font-display text-[19px] font-bold">{'outdated' in result && result.outdated ? 'Código desatualizado' : result.ok ? `${result.kind} autêntica` : `${result.kind} não válida`}</div><div className="text-[12.5px] text-ink/70">Conferido em {dateTime(new Date().toISOString())}</div></div>
          </div>
          <dl className="divide-y divide-line">{(result.rows ?? []).map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5 text-[14px]"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
          {'note' in result && result.note && <p className="border-t border-line px-4 py-2.5 text-[13px] text-muted">Observação: {result.note}</p>}
          {'outdated' in result && result.outdated && <p className="border-t border-line px-4 py-2.5 text-[13px] text-muted">A situação mudou depois que este código foi gerado. Peça ao titular para abrir a carteirinha atualizada.</p>}
        </div>
      ) : null)}
      <p className="text-[12.5px] text-muted">A conferência mostra só os dados necessários para validar a identificação. Documentos, contatos e dados de saúde nunca são exibidos.</p>
    </>
  )

  if (onClose) {
    return (
      <div className="scroll-area h-full">
        <div className="pad-x flex flex-col gap-4 pb-8" style={{ paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))' }}>
          <button onClick={onClose} aria-label="Voltar" className="-ml-2 grid size-10 place-items-center rounded-full hover:bg-surface-2"><ChevronLeft size={24} /></button>
          <h1 className="font-display text-[30px] font-bold leading-tight">Conferir autenticidade</h1>
          {body}
        </div>
      </div>
    )
  }
  return <Screen title="Conferir autenticidade" back>{body}</Screen>
}

const abbrev = (name: string) => {
  const parts = name.replace(/^(Dra?\.)\s+/, '').split(' ')
  return parts.map((x, i) => (i === 0 ? x : x.length <= 2 ? '' : x[0] + '.')).filter(Boolean).join(' ')
}
