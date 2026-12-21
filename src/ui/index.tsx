import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight, X, Upload, FileText, Check, Info, AlertTriangle, CircleAlert, CheckCircle2 } from 'lucide-react'
import { cx, initials, bytes } from '../data/util'
import { useNav } from '../nav'
import { useApp } from '../data/store'
import { api } from '../data/backend'
import type { Tone } from '../data/labels'

// ---------- Estrutura de tela ----------

export function Screen({ title, subtitle, back, actions, children, footer, eyebrow, hero }: {
  title: string; subtitle?: ReactNode; back?: boolean; actions?: ReactNode; children: ReactNode; footer?: ReactNode; eyebrow?: string; hero?: ReactNode
}) {
  const goBack = useNav((s) => s.back)
  const scroller = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  return (
    <div className="flex h-full min-h-0 flex-col anim-screen">
      <header className={cx('relative z-10 shrink-0 bg-bg/95 backdrop-blur transition-shadow', scrolled && 'shadow-[0_1px_0_var(--line)]')} style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <div className="pad-x flex min-h-14 items-center gap-2">
          {back && (
            <button onClick={goBack} aria-label="Voltar" className="-ml-2 grid size-10 place-items-center rounded-full text-ink hover:bg-surface-2">
              <ChevronLeft size={24} />
            </button>
          )}
          <div className={cx('min-w-0 flex-1 transition-opacity', !scrolled && !back && 'opacity-0')}>
            <div className="truncate font-display text-[19px] font-semibold">{title}</div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      </header>
      <div ref={scroller} onScroll={(e) => setScrolled((e.target as HTMLDivElement).scrollTop > 24)} className="scroll-area min-h-0 flex-1">
        {hero}
        <div className="pad-x pb-8">
          {!back || eyebrow || subtitle ? (
            <div className={cx('pb-4', hero ? 'pt-4' : 'pt-1')}>
              {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
              <h1 className="font-display text-[30px] font-bold leading-[1.05] tracking-tight">{title}</h1>
              {subtitle && <div className="mt-1.5 text-[14px] text-muted">{subtitle}</div>}
            </div>
          ) : (
            <h1 className="pb-4 pt-1 font-display text-[26px] font-bold leading-tight">{title}</h1>
          )}
          <div className="flex flex-col gap-5">{children}</div>
        </div>
      </div>
      {footer && (
        <div className="pad-x shrink-0 border-t border-line bg-surface pt-3" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
          {footer}
        </div>
      )}
    </div>
  )
}

export function Section({ title, action, children, hint }: { title?: string; action?: ReactNode; children: ReactNode; hint?: string }) {
  return (
    <section className="flex flex-col gap-2.5">
      {(title || action) && (
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[18px] font-semibold leading-tight">{title}</h2>}
            {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Card({ children, className, onClick, pad = true }: { children: ReactNode; className?: string; onClick?: () => void; pad?: boolean }) {
  const C = onClick ? 'button' : 'div'
  return (
    <C onClick={onClick} className={cx('block w-full rounded-2xl border border-line bg-surface text-left', pad && 'p-4', onClick && 'transition active:scale-[.99] hover:border-primary/40', className)}>
      {children}
    </C>
  )
}

/** Lista agrupada estilo iOS/Android. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line', className)}>{children}</div>
}

export function Row({ icon, leading, title, subtitle, meta, trailing, onClick, chevron = true, danger }: {
  icon?: ReactNode; leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; meta?: ReactNode; trailing?: ReactNode; onClick?: () => void; chevron?: boolean; danger?: boolean
}) {
  const C = onClick ? 'button' : 'div'
  return (
    <C onClick={onClick} className={cx('flex w-full items-center gap-3 px-4 py-3 text-left', onClick && 'hover:bg-surface-2/60 active:bg-surface-2')}>
      {icon && <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', danger ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary')}>{icon}</span>}
      {leading}
      <span className="min-w-0 flex-1">
        <span className={cx('block text-[15px] font-medium leading-snug', danger && 'text-danger')}>{title}</span>
        {subtitle && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{subtitle}</span>}
        {meta && <span className="mt-1.5 flex flex-wrap items-center gap-1.5">{meta}</span>}
      </span>
      {trailing}
      {onClick && chevron && <ChevronRight size={18} className="shrink-0 text-muted" />}
    </C>
  )
}

// ---------- Botões ----------

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' | 'soft'

export function Button({ variant = 'primary', size = 'md', full, icon, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; full?: boolean; icon?: ReactNode }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-primary text-primary-ink hover:brightness-110',
    secondary: 'bg-surface text-ink border border-line hover:bg-surface-2',
    ghost: 'text-primary hover:bg-primary-soft',
    danger: 'bg-danger text-white hover:brightness-110',
    gold: 'bg-gold text-gold-ink hover:brightness-105',
    soft: 'bg-primary-soft text-primary hover:brightness-95',
  }
  const s = { sm: 'h-9 px-3 text-[13px] rounded-lg gap-1.5', md: 'h-11 px-4 text-[15px] rounded-xl gap-2', lg: 'h-[52px] px-5 text-[16px] rounded-xl gap-2' }[size]
  return (
    <button {...rest} className={cx('inline-flex items-center justify-center font-semibold transition active:scale-[.98] disabled:opacity-45 disabled:active:scale-100', v[variant], s, full ? 'w-full' : 'shrink-0', className)}>
      {icon}
      {children}
    </button>
  )
}

export function IconButton({ label, children, onClick, badge, className }: { label: string; children: ReactNode; onClick?: () => void; badge?: number; className?: string }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className={cx('relative grid size-10 place-items-center rounded-full text-ink hover:bg-surface-2', className)}>
      {children}
      {!!badge && <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-[18px] text-white tnum">{badge > 9 ? '9+' : badge}</span>}
    </button>
  )
}

// ---------- Pílulas e avatares ----------

const toneCls: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger', info: 'bg-info-soft text-info',
  neutral: 'bg-surface-2 text-muted', primary: 'bg-primary-soft text-primary', gold: 'bg-gold-soft text-[color:var(--warn)]',
}

export function Pill({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-semibold leading-5', toneCls[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Avatar({ name, hue = 210, size = 40, ring, photo }: { name: string; hue?: number; size?: number; ring?: boolean; photo?: string }) {
  if (photo) return <img src={photo} alt="" className={cx('inline-block shrink-0 rounded-full object-cover', ring && 'ring-2 ring-surface')} style={{ width: size, height: size }} />
  return (
    <span
      className={cx('inline-grid shrink-0 place-items-center rounded-full font-display font-semibold text-white', ring && 'ring-2 ring-surface')}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(140deg, hsl(${hue} 55% 46%), hsl(${(hue + 30) % 360} 60% 34%))` }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

// ---------- Formulários ----------

export function Field({ label, hint, error, children, htmlFor, optional }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string; optional?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-ink">
        {label} {optional && <span className="font-normal text-muted">(opcional)</span>}
      </label>
      {children}
      {error ? <p className="flex items-center gap-1 text-[12.5px] text-danger"><CircleAlert size={14} />{error}</p> : hint ? <p className="text-[12.5px] text-muted">{hint}</p> : null}
    </div>
  )
}

const inputCls = 'w-full rounded-xl border border-line bg-surface px-3.5 text-[16px] text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, 'h-12', props.className)} />
}
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, 'min-h-24 py-3 leading-snug', props.className)} />
}
export function Select({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cx(inputCls, 'h-12 appearance-none bg-[length:16px] bg-[right_14px_center] bg-no-repeat pr-10', props.className)}
      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2378859b' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")` }}>
      {children}
    </select>
  )
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: 'sm' | 'md' }) {
  return (
    <div role="tablist" className="flex rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cx('flex-1 rounded-lg font-semibold transition', size === 'sm' ? 'h-8 text-[13px]' : 'h-9 text-[14px]', value === o.value ? 'bg-surface text-ink shadow-card' : 'text-muted')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Filtros em chips roláveis. */
export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold transition', value === o.value ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink')}>
          {o.label}
          {o.count != null && <span className={cx('tnum text-[12px]', value === o.value ? 'opacity-70' : 'text-muted')}>{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, description, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; id: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {description && <span className="block text-[13px] text-muted">{description}</span>}
      </span>
      <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-ok peer-focus-visible:ring-2 peer-focus-visible:ring-primary after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

export function Checkbox({ checked, onChange, label, id, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; id: string; description?: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
      <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={cx('mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-md border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-primary', checked ? 'border-primary bg-primary text-primary-ink' : 'border-line bg-surface')}>
        {checked && <Check size={14} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1 text-[14.5px] leading-snug">
        {label}
        {description && <span className="block text-[13px] text-muted">{description}</span>}
      </span>
    </label>
  )
}

/** Seleção de arquivo. No modo servidor o arquivo é enviado na hora e volta com `fileId`; na demonstração também há um arquivo de exemplo. */
export type PickedFile = { name: string; size: number; fileId?: string }
export function FilePick({ onFile, onRaw, value, accept, label = 'Escolher arquivo', sample = 'documento-exemplo.pdf', id }: { onFile: (f: PickedFile) => void; /** Recebe o arquivo original (ex.: gerar a miniatura da foto). */ onRaw?: (f: File) => void; value?: PickedFile | null; accept?: string; label?: string; sample?: string; id: string }) {
  const [file, setFile] = useState<PickedFile | null>(value ?? null)
  useEffect(() => { if (value) setFile(value) }, [value])
  const [busy, setBusy] = useState(false)
  const server = useApp((s) => s.mode === 'server')
  const toast = useApp((s) => s.toast)
  const pick = (f: PickedFile) => { setFile(f); onFile(f) }
  const choose = async (f: File) => {
    onRaw?.(f)
    if (!server) return pick({ name: f.name, size: f.size })
    setBusy(true)
    try { const r = await api.upload(f); pick({ name: r.fileName, size: r.size, fileId: r.fileId }) }
    catch (e) { toast(e instanceof Error ? e.message : 'Falha no envio do arquivo.', 'danger') }
    finally { setBusy(false) }
  }
  return (
    <div className="rounded-2xl border-2 border-dashed border-line bg-surface p-4">
      {file ? (
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><FileText size={20} /></span>
          <div className="min-w-0 flex-1"><div className="truncate text-[14.5px] font-medium">{file.name}</div><div className="text-[12.5px] text-muted">{bytes(file.size)} · {file.fileId ? 'enviado' : 'pronto para enviar'}</div></div>
          <button className="text-[13px] font-semibold text-primary" onClick={() => setFile(null)}>Trocar</button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <Upload size={22} className="text-muted" />
          <div className="flex flex-wrap justify-center gap-2">
            <label htmlFor={id} className={cx('inline-flex h-10 cursor-pointer items-center rounded-xl bg-primary px-4 text-[14px] font-semibold text-primary-ink', busy && 'pointer-events-none opacity-60')}>{busy ? 'Enviando…' : label}</label>
            <input id={id} type="file" accept={accept} className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); e.target.value = '' }} />
            {!server && <button type="button" className="h-10 rounded-xl border border-line px-3 text-[13.5px] font-semibold" onClick={() => pick({ name: sample, size: 240000 + Math.round(Math.random() * 400000) })}>Usar exemplo</button>}
          </div>
          <p className="text-[12px] text-muted">{accept?.includes('video') ? 'Vídeo MP4 de até 60 s e 100 MB' : accept?.startsWith('image/') ? 'JPG ou PNG até 10 MB' : 'PDF, JPG ou PNG até 10 MB'}</p>
        </div>
      )}
    </div>
  )
}

// ---------- Overlays ----------

export function Sheet({ open, onClose, title, children, footer, description }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; description?: string }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-[rgb(5_12_24/.5)]" onClick={onClose} />
      <div className="anim-sheet relative flex max-h-[88%] flex-col rounded-t-[22px] bg-surface shadow-2xl">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" />
        <div className="pad-x flex items-start gap-3 pb-2 pt-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[21px] font-bold leading-tight">{title}</h2>
            {description && <p className="mt-1 text-[13.5px] text-muted">{description}</p>}
          </div>
          <IconButton label="Fechar" onClick={onClose} className="-mr-2 -mt-1"><X size={20} /></IconButton>
        </div>
        <div className="scroll-area pad-x flex min-h-0 flex-col gap-4 pb-4 pt-1">{children}</div>
        {footer && <div className="pad-x border-t border-line pt-3" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>{footer}</div>}
      </div>
    </div>
  )
}

/** Confirmação dentro da página (sem confirm() do navegador), com motivo opcional/obrigatório. */
export function ConfirmSheet({ open, onClose, title, description, confirmLabel, onConfirm, tone = 'primary', reason }: {
  open: boolean; onClose: () => void; title: string; description?: string; confirmLabel: string; onConfirm: (reason: string) => void; tone?: 'primary' | 'danger'; reason?: { label: string; required?: boolean; placeholder?: string }
}) {
  const [text, setText] = useState('')
  useEffect(() => { if (open) setText('') }, [open])
  const disabled = !!reason?.required && text.trim().length < 3
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description}
      footer={<div className="flex gap-2"><Button variant="secondary" full onClick={onClose}>Voltar</Button><Button variant={tone === 'danger' ? 'danger' : 'primary'} full disabled={disabled} onClick={() => { onConfirm(text.trim()); onClose() }}>{confirmLabel}</Button></div>}>
      {reason && (
        <Field label={reason.label} htmlFor="confirm-reason" hint={reason.required ? 'Obrigatório. Fica registrado no histórico.' : 'Fica registrado no histórico.'}>
          <Textarea id="confirm-reason" value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} autoFocus />
        </Field>
      )}
    </Sheet>
  )
}

export function Toaster() {
  const toasts = useApp((s) => s.toasts)
  const dismiss = useApp((s) => s.dismissToast)
  return (
    <div className="pointer-events-none absolute inset-x-0 z-[60] flex flex-col items-center gap-2 px-4" style={{ bottom: 'calc(88px + env(safe-area-inset-bottom, 0px))' }} aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} onClick={() => dismiss(t.id)} className="anim-toast pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-left text-[14px] font-medium text-bg shadow-xl">
          {t.tone === 'danger' ? <CircleAlert size={18} className="shrink-0 text-[#F7877C]" /> : t.tone === 'info' ? <Info size={18} className="shrink-0" /> : <CheckCircle2 size={18} className="shrink-0 text-[#5FD08E]" />}
          {t.text}
        </button>
      ))}
    </div>
  )
}

// ---------- Estados e dados ----------

export function Banner({ tone = 'info', title, children, action, icon }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; title?: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  const map = { info: 'bg-info-soft text-info', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger', ok: 'bg-ok-soft text-ok' }
  const Ico = tone === 'ok' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle
  return (
    <div className={cx('flex gap-3 rounded-2xl p-3.5', map[tone])}>
      <span className="mt-0.5 shrink-0">{icon ?? <Ico size={19} />}</span>
      <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className="text-ink/80">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-9 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-muted">{icon}</span>
      <div className="font-display text-[18px] font-semibold">{title}</div>
      {text && <p className="max-w-[30ch] text-[13.5px] text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Progress({ value, tone = 'primary', className }: { value: number; tone?: 'primary' | 'ok' | 'gold' | 'warn'; className?: string }) {
  const c = { primary: 'bg-primary', ok: 'bg-ok', gold: 'bg-gold', warn: 'bg-warn' }[tone]
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Ring({ value, size = 56, stroke = 6, label }: { value: number; size?: number; stroke?: number; label?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--primary)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: 'stroke-dashoffset .5s' }} />
      </svg>
      <span className="absolute font-display text-[14px] font-semibold tnum">{label ?? `${value}%`}</span>
    </span>
  )
}

export function Stat({ label, value, sub, tone, onClick }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'danger' | 'warn' | 'ok'; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div'
  return (
    <C onClick={onClick} className={cx('flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3.5 text-left', onClick && 'hover:border-primary/40')}>
      <span className="text-[12.5px] font-medium leading-tight text-muted">{label}</span>
      <span className={cx('mt-1 font-display text-[28px] font-bold leading-none tnum', tone === 'danger' && 'text-danger', tone === 'warn' && 'text-warn', tone === 'ok' && 'text-ok')}>{value}</span>
      {sub && <span className="mt-1 text-[12px] text-muted">{sub}</span>}
    </C>
  )
}

export function KV({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {items.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 px-4 py-3">
          <dt className="shrink-0 text-[13.5px] text-muted">{k}</dt>
          <dd className="min-w-0 text-right text-[14px] font-medium [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Timeline({ items }: { items: { id: string; icon?: ReactNode; title: ReactNode; text?: ReactNode; at: string; tone?: 'internal' | 'default' | 'accent' }[] }) {
  return (
    <ol className="relative flex flex-col gap-4 pl-7">
      <span className="absolute bottom-2 left-[11px] top-2 w-px bg-line" aria-hidden />
      {items.map((i) => (
        <li key={i.id} className="relative">
          <span className={cx('absolute -left-7 top-0.5 grid size-[23px] place-items-center rounded-full border-2 border-bg', i.tone === 'internal' ? 'bg-warn-soft text-warn' : i.tone === 'accent' ? 'bg-primary text-primary-ink' : 'bg-surface-2 text-muted')}>
            {i.icon ?? <span className="size-1.5 rounded-full bg-current" />}
          </span>
          <div className="text-[14px] font-medium leading-snug">{i.title}</div>
          {i.text && <div className="mt-0.5 text-[13.5px] leading-snug text-muted">{i.text}</div>}
          <div className="mt-0.5 text-[12px] text-muted">{i.at}</div>
        </li>
      ))}
    </ol>
  )
}

export function Divider({ label }: { label?: string }) {
  return label ? <div className="flex items-center gap-3 text-[12px] font-semibold uppercase tracking-wider text-muted"><span className="h-px flex-1 bg-line" />{label}<span className="h-px flex-1 bg-line" /></div> : <hr className="border-line" />
}

export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-[15px] placeholder:text-muted/80 focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15" />
    </div>
  )
}
