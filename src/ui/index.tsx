import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight, X, Upload, FileText, Check, Info, AlertTriangle, CircleAlert, CheckCircle2 } from 'lucide-react'
import { createPortal } from 'react-dom'
import { cx, initials, bytes } from '../data/util'
import { useDesktop } from './useDesktop'
import { useNav } from '../nav'
import { useApp } from '../data/store'
import { api } from '../data/backend'
import type { Tone } from '../data/labels'

// ---------- Estrutura de tela ----------

/**
 * Tela. No telefone: barra de topo, conteúdo em coluna e ações no rodapé. No computador: título com as ações ao lado
 * e o conteúdo conforme `layout`: 'wide' (listas e tabelas), 'columns' (blocos em duas colunas) ou 'narrow' (formulários e leitura).
 * `aside`: coluna lateral no computador; no telefone, vem depois do conteúdo.
 */
export function Screen(props: {
  title: string; subtitle?: ReactNode; back?: boolean; actions?: ReactNode; children: ReactNode; footer?: ReactNode; eyebrow?: string; hero?: ReactNode
  layout?: 'wide' | 'columns' | 'narrow'; aside?: ReactNode
  /** Onde o rodapé fica no computador: junto do título (padrão) ou fixo embaixo (formulários e conversas). */
  footerAt?: 'header' | 'bottom'
}) {
  return useDesktop() ? <DesktopScreen {...props} /> : <MobileScreen {...props} />
}

function DesktopScreen({ title, subtitle, actions, children, footer, eyebrow, hero, layout = 'wide', aside, footerAt = 'header' }: Parameters<typeof Screen>[0]) {
  const inner = layout === 'narrow' && !aside && 'max-w-[760px]'
  const top = footerAt === 'header' ? footer : undefined
  return (
    <div className="flex h-full min-h-0 flex-col anim-fade">
      <div className="scroll-area min-h-0 flex-1">
        <div className="mx-auto w-full max-w-[1240px] px-8 pb-12"><div className={cx(inner)}>
          <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-6 pt-8">
            <div className="min-w-0 max-w-[720px]">
              {eyebrow && <div className="mb-1 text-[13.5px] font-semibold text-muted">{eyebrow}</div>}
              <h1 className="font-display text-[34px] font-bold leading-[1.08] tracking-tight">{title}</h1>
              {subtitle && <div className="mt-1.5 text-[14.5px] text-muted">{subtitle}</div>}
            </div>
            {(actions || top) && <div className="pc-actions flex shrink-0 flex-wrap items-center gap-2">{actions}{top}</div>}
          </header>
          {hero && <div className="mb-6 overflow-hidden rounded-2xl">{hero}</div>}
          {aside ? (
            <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-8 max-xl:grid-cols-[minmax(0,1fr)_300px] max-xl:gap-6">
              <div className="flex min-w-0 flex-col gap-6">{children}</div>
              <aside className="flex min-w-0 flex-col gap-6">{aside}</aside>
            </div>
          ) : layout === 'columns' ? <div className="pc-columns">{children}</div> : <div className="flex flex-col gap-6">{children}</div>}
        </div></div>
      </div>
      {footer && footerAt === 'bottom' && <div className="shrink-0 border-t border-line bg-surface"><div className="mx-auto w-full max-w-[1240px] px-8 py-3.5"><div className={cx('pc-footer', inner)}>{footer}</div></div></div>}
    </div>
  )
}

function MobileScreen({ title, subtitle, back, actions, children, footer, eyebrow, hero, aside }: Parameters<typeof Screen>[0]) {
  const goBack = useNav((s) => s.back)
  const [scrolled, setScrolled] = useState(false)
  const bar = back || hero
  return (
    <div className="flex h-full min-h-0 flex-col anim-screen">
      <header className={cx('relative z-10 shrink-0 bg-bg/95 backdrop-blur transition-shadow', scrolled && 'shadow-[0_1px_0_var(--line)]')} style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        {/* Abas: o título grande já fica no topo. Telas internas: barra com voltar e título ao rolar. */}
        <div className={cx('pad-x mx-auto flex w-full max-w-[760px] items-center gap-2', bar ? 'min-h-14' : 'min-h-[60px] pt-2')}>
          {back && (
            <button onClick={goBack} aria-label="Voltar" className="-ml-2 grid size-11 place-items-center rounded-full text-ink active:bg-surface-2">
              <ChevronLeft size={24} />
            </button>
          )}
          {bar ? <div className={cx('min-w-0 flex-1 truncate font-display text-[19px] font-semibold transition-opacity', !scrolled && 'opacity-0')} aria-hidden={!scrolled}>{title}</div>
            : <h1 className="min-w-0 flex-1 truncate font-display text-[30px] font-bold leading-tight tracking-tight">{title}</h1>}
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      </header>
      <div onScroll={(e) => setScrolled((e.target as HTMLDivElement).scrollTop > 24)} className="scroll-area min-h-0 flex-1">
        {hero}
        <div className="pad-x mx-auto w-full max-w-[760px] pb-8">
          {bar ? (
            <div className={cx('pb-4', hero ? 'pt-4' : 'pt-0.5')}>
              {eyebrow && <div className="mb-1 text-[13px] font-semibold text-muted">{eyebrow}</div>}
              <h1 className="font-display text-[28px] font-bold leading-[1.1] tracking-tight">{title}</h1>
              {subtitle && <div className="mt-1.5 text-[14px] text-muted">{subtitle}</div>}
            </div>
          ) : (subtitle || eyebrow) ? <div className="pb-4 text-[14px] text-muted">{eyebrow ? <>{eyebrow}{subtitle && ' · '}</> : null}{subtitle}</div> : <div className="h-2" />}
          <div className="flex flex-col gap-5">{children}{aside}</div>
        </div>
      </div>
      {footer && (
        <div className="shrink-0 border-t border-line bg-surface">
          <div className="pad-x mx-auto w-full max-w-[760px] pt-3" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>{footer}</div>
        </div>
      )}
    </div>
  )
}

/** Tabela do computador. No telefone use List e Row. A linha inteira abre o item. */
export function Table<T>({ rows, columns, rowKey, onRow, label }: {
  rows: T[]; label: string; rowKey: (r: T) => string; onRow?: (r: T) => void
  columns: { head: string; cell: (r: T) => ReactNode; className?: string; align?: 'right' }[]
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full border-collapse text-left text-[14px]" aria-label={label}>
        <thead><tr className="border-b border-line">{columns.map((k) => <th key={k.head} scope="col" className={cx('whitespace-nowrap px-4 py-3 text-[12.5px] font-semibold text-muted first:pl-5 last:pr-5', k.align === 'right' && 'text-right', k.className)}>{k.head}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={rowKey(r)} tabIndex={onRow ? 0 : undefined} onClick={onRow && (() => onRow(r))} onKeyDown={onRow && ((e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r) })}
              className={cx(onRow && 'cursor-pointer transition-colors hover:bg-surface-2/60 focus-visible:bg-primary-soft focus-visible:outline-none')}>
              {columns.map((k) => <td key={k.head} className={cx('px-4 py-3 align-middle first:pl-5 last:pr-5', k.align === 'right' && 'text-right tnum', k.className)}>{k.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Cartões lado a lado no computador, em coluna no telefone. */
export const Grid = ({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) => <div className={cx('grid gap-3 lg:gap-4', cols === 2 ? 'lg:grid-cols-2' : cols === 3 ? 'lg:grid-cols-2 xl:grid-cols-3' : 'lg:grid-cols-4')}>{children}</div>

export function Section({ title, action, children, hint }: { title?: string; action?: ReactNode; children: ReactNode; hint?: string }) {
  return (
    <section className="flex flex-col gap-2.5">
      {(title || action) && (
        <div className="flex items-center justify-between gap-3">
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
    <C onClick={onClick} className={cx('block w-full rounded-2xl border border-line bg-surface text-left', pad && 'p-4 lg:p-5', onClick && 'transition active:scale-[.99] hover:border-primary/40', className)}>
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
    <div role="tablist" className="flex rounded-xl bg-surface-2 p-1 lg:w-fit lg:min-w-[380px]">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cx('flex-1 rounded-lg font-semibold transition lg:whitespace-nowrap lg:px-4', size === 'sm' ? 'h-8 text-[13px]' : 'h-9 text-[14px]', value === o.value ? 'bg-surface text-ink shadow-card' : 'text-muted')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Filtros em chips roláveis. */
export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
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
  const desktop = useDesktop()
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    if (!box.current?.contains(document.activeElement)) box.current?.focus()
    const h = (e: KeyboardEvent) => {
      // Só o diálogo de cima responde ao teclado.
      const all = document.querySelectorAll('[data-sheet]')
      if (all[all.length - 1] !== box.current) return
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select, textarea, a[href]')].filter((x) => x.offsetParent !== null)
      if (!f.length) return
      const first = f[0], last = f[f.length - 1], now = document.activeElement
      if (e.shiftKey && (now === first || now === box.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', h)
    return () => { window.removeEventListener('keydown', h); before?.focus?.({ preventScroll: true }) }
  }, [open])
  if (!open) return null
  // Fica fora da árvore da tela: cobre tudo, inclusive o menu lateral.
  return createPortal(
    <div className={cx('fixed inset-0 z-50 flex', desktop ? 'items-center justify-center p-8' : 'flex-col justify-end')} role="dialog" aria-modal aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="anim-fade absolute inset-0 bg-[rgb(5_12_24/.5)]" onClick={onClose} />
      <div ref={box} data-sheet tabIndex={-1} className={cx('anim-sheet relative flex w-full flex-col bg-surface shadow-2xl outline-none', desktop ? 'max-h-full max-w-[560px] rounded-2xl' : 'mx-auto max-h-[88%] max-w-[640px] rounded-t-[22px]')}>
        {!desktop && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" />}
        <div className={cx('flex items-start gap-3', desktop ? 'px-6 pb-3 pt-5' : 'pad-x pb-2 pt-3')}>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[21px] font-bold leading-tight">{title}</h2>
            {description && <p className="mt-1 text-[13.5px] text-muted">{description}</p>}
          </div>
          <IconButton label="Fechar" onClick={onClose} className="-mr-2 -mt-1"><X size={20} /></IconButton>
        </div>
        <div className={cx('scroll-area flex min-h-0 flex-col gap-4 pt-1', desktop ? 'px-6 pb-6' : 'pad-x pb-4')}>{children}</div>
        {footer && <div className={cx('border-t border-line', desktop ? 'pc-footer px-6 py-4' : 'pad-x pt-3')} style={desktop ? undefined : { paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>{footer}</div>}
      </div>
    </div>, document.body)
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
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom,0px))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-8 lg:items-end lg:px-8" aria-live="polite">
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
    <C onClick={onClick} className={cx('flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3.5 text-left lg:p-5', onClick && 'hover:border-primary/40')}>
      <span className="text-[12.5px] font-medium leading-tight text-muted">{label}</span>
      <span className={cx('mt-1 font-display text-[28px] lg:mt-1.5 lg:text-[36px] font-bold leading-none tnum', tone === 'danger' && 'text-danger', tone === 'warn' && 'text-warn', tone === 'ok' && 'text-ok')}>{value}</span>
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
