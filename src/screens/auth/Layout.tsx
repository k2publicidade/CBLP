// Moldura das telas de entrada: no computador, painel da marca à esquerda e formulário à direita.
import type { ReactNode } from 'react'
import { LogoAnimada, Lockup, NomeAnimado } from '../../ui/Logo'
import logo from '../../ui/logo-path.json'

/** Losangos da logo em tamanho grande, como textura do fundo azul. */
export function Textura({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 640 656" fill="none" stroke="currentColor" aria-hidden>
      {[1, 0.78, 0.56, 0.34].map((k) => <path key={k} d={logo.ring} strokeWidth={26 * k} transform={`translate(${320 * (1 - k)} ${328 * (1 - k)}) scale(${k})`} />)}
    </svg>
  )
}

/** Painel da marca com a logo animada (só no computador). `children` troca o texto de apresentação. */
export function PainelMarca({ children, compact }: { children?: ReactNode; compact?: boolean }) {
  return (
    <div className="relative flex w-[44%] max-w-[640px] shrink-0 flex-col justify-between overflow-hidden bg-brand p-12 text-brand-ink xl:p-14">
      <Textura className="pointer-events-none absolute -bottom-[26%] -right-[38%] w-[118%] opacity-[.055]" />
      {compact ? <Lockup size="lg" className="relative" /> : (
        <div className="relative flex items-center gap-6">
          <LogoAnimada className="h-[104px] w-[110px]" />
          <span>
            <NomeAnimado className="text-[52px] tracking-wide" delay={1.45} />
            <span className="lg-after mt-1.5 block text-[14.5px] text-brand-ink/70" style={{ animationDelay: '1.7s' }}>Confederação Brasileira de<br />Levantamento de Pesos</span>
          </span>
        </div>
      )}
      <div className="relative">{children ?? (<>
        <h1 className="max-w-[12ch] font-display text-[56px] font-bold leading-[1] xl:text-[64px]">Sua vida esportiva em um só lugar.</h1>
        <p className="mt-5 max-w-[42ch] text-[17px] leading-relaxed text-brand-ink/75">Cadastro, carteirinha, demandas, treinos e cursos com a mesma conta, do iniciante à gestão nacional.</p>
      </>)}</div>
    </div>
  )
}
