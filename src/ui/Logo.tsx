// Símbolo do App CBLP: atleta no topo do arranco, dentro do losango. Para trocar a marca, altere logo-path.json
// e rode `node scripts/gerar-icones.mjs` (ícones do app instalado e logo animada para outros sites).
import { useEffect, useId, useState } from 'react'
import path from './logo-path.json'
import './logo-anim.css'
import { cx } from '../data/util'

/** A figura usa a cor do texto; a barra é sempre dourada. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox={path.viewBox.join(' ')} className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path fill="currentColor" d={path.frame} />
      <path fill="currentColor" d={path.athlete} />
      <path fill="var(--gold)" d={path.barbell} />
    </svg>
  )
}

/** O mesmo símbolo fazendo o arranco (logo-anim.css). Termina igual a LogoMark. */
export function LogoAnimada({ className, seconds = 1.7 }: { className?: string; seconds?: number }) {
  const clip = useId()
  return (
    <svg viewBox={path.viewBox.join(' ')} className={cx('lg', className)} style={{ '--lg-t': `${seconds}s` } as React.CSSProperties} aria-hidden>
      <clipPath id={clip}><path d={path.frame} /></clipPath>
      <path className="lg-ring" d={path.ring} />
      <g clipPath={`url(#${clip})`}>
        {path.lineLow.map((d) => <path key={d} className="lg-line lg-low" pathLength={1} d={d} />)}
        {path.lineTop.map((d) => <path key={d} className="lg-line lg-top" pathLength={1} d={d} />)}
      </g>
      <g fill="currentColor">
        <path className="lg-p lg-legs" d={path.legs} />
        <path className="lg-p lg-arms" d={path.arms} />
        <path className="lg-p lg-head" d={path.head} />
      </g>
      <g className="lg-p lg-bar" fill="var(--gold)">
        <path d={path.rod} />
        <path className="lg-p lg-plates" d={path.plates} />
      </g>
    </svg>
  )
}

/** Nome que sobe letra a letra no fim do levantamento. */
export function NomeAnimado({ className, delay }: { className?: string; delay: number }) {
  return <span className={cx('lg-word font-display font-bold leading-none', className)} role="img" aria-label="CBLP">{[...'CBLP'].map((l, i) => <span key={l} aria-hidden style={{ animationDelay: `${delay + i * 0.05}s` }}>{l}</span>)}</span>
}

/** Símbolo com o nome ao lado. */
export function Lockup({ className, size = 'md' }: { className?: string; size?: 'md' | 'lg' }) {
  return (
    <span className={cx('flex items-center', size === 'lg' ? 'gap-4' : 'gap-3', className)}>
      <LogoMark className={size === 'lg' ? 'h-[60px] w-16' : 'h-10 w-[42px]'} />
      <span className="min-w-0">
        <span className={cx('block font-display font-bold leading-none tracking-wide', size === 'lg' ? 'text-[34px]' : 'text-[24px]')}>CBLP</span>
        <span className={cx('mt-1 block font-medium leading-none opacity-70', size === 'lg' ? 'text-[13.5px]' : 'text-[11.5px]')}>Levantamento de Pesos</span>
      </span>
    </span>
  )
}

const KEY = 'cblp-abertura'
/** A abertura aparece uma vez por sessão do navegador, e não aparece para quem pediu menos movimento no aparelho. */
const devePassar = () => {
  try {
    if (sessionStorage.getItem(KEY) || matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    sessionStorage.setItem(KEY, '1')
    return true
  } catch { return false }
}

let decidido: boolean | undefined
/** Abertura do app para quem já está na conta. Um toque ou tecla pula. */
export function Abertura() {
  const [fase, setFase] = useState<'on' | 'off' | 'fim'>(() => ((decidido ??= devePassar()) ? 'on' : 'fim'))
  useEffect(() => {
    if (fase === 'fim') return
    const t = setTimeout(() => { decidido = false; setFase(fase === 'on' ? 'off' : 'fim') }, fase === 'on' ? 1950 : 260)
    const pular = () => setFase((f) => (f === 'on' ? 'off' : f))
    window.addEventListener('keydown', pular)
    return () => { clearTimeout(t); window.removeEventListener('keydown', pular) }
  }, [fase])
  if (fase === 'fim') return null
  return (
    <div onPointerDown={() => setFase('off')} data-testid="abertura" aria-hidden
      className={cx('fixed inset-0 z-[90] flex flex-col items-center justify-center gap-7 bg-brand text-brand-ink transition-opacity duration-[250ms]', fase === 'off' && 'pointer-events-none opacity-0')}>
      <LogoAnimada className="h-[150px] w-[159px] lg:h-[190px] lg:w-[201px]" seconds={1.35} />
      <div className="flex flex-col items-center">
        <NomeAnimado className="text-[46px] tracking-wide lg:text-[54px]" delay={1.15} />
        <span className="lg-after mt-2 text-[14px] text-brand-ink/70" style={{ animationDelay: '1.4s' }}>Levantamento de Pesos</span>
      </div>
    </div>
  )
}
