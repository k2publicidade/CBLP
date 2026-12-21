// Textos LGPD e aceite. O mesmo bloco aparece ao criar a conta e quando um termo muda de versão.
import { useState } from 'react'
import { ChevronDown, ShieldCheck } from 'lucide-react'
import { TERMOS } from '../../data/termos'
import type { TermoId } from '../../data/types'
import { cx, date } from '../../data/util'
import { Checkbox, Field, Screen, Section, Select } from '../../ui'

export interface TermoVars { responsavel?: string; cpf?: string; parentesco?: string; menor?: string; nascimento?: string; anos?: number }
const fill = (s: string, v: TermoVars) => s
  .replace('{responsavel}', v.responsavel || '[nome do responsável]').replace('{cpf}', v.cpf || '[CPF]').replace('{parentesco}', v.parentesco || '[parentesco]')
  .replace('{menor}', v.menor || '[nome do menor]').replace('{nascimento}', v.nascimento ? date(v.nascimento) : '[data]').replace('pelo prazo de [ ] anos', v.anos ? `pelo prazo de ${v.anos} ${v.anos === 1 ? 'ano' : 'anos'}` : 'pelo prazo de [ ] anos')

export function TermoTexto({ id, vars = {} }: { id: TermoId; vars?: TermoVars }) {
  const t = TERMOS[id]
  return (
    <div className="flex flex-col gap-3 text-[13.5px] leading-relaxed text-ink/85">
      {t.intro && <p className="text-muted">{t.intro}</p>}
      {t.sections.map((s, i) => (
        <div key={i}>
          {s.h && <h3 className="font-semibold text-ink">{s.h}</h3>}
          {s.p && <p>{fill(s.p, vars)}</p>}
          {s.items && <ol className="mt-1 list-decimal space-y-1 pl-5">{s.items.map((x, n) => <li key={n}>{x}</li>)}</ol>}
        </div>
      ))}
    </div>
  )
}

function Bloco({ id, vars, checked, onChange, open: start, children }: { id: TermoId; vars: TermoVars; checked: boolean; onChange: (v: boolean) => void; open?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(!!start)
  const t = TERMOS[id]
  const strong = id === 'responsavel'
  return (
    <div className={cx('rounded-2xl border p-4', strong ? 'border-2 border-primary bg-primary-soft/40' : 'border-line bg-surface')} data-termo={id}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 text-left">
        <span className="min-w-0 flex-1"><span className="block font-display text-[17px] font-semibold leading-tight">{t.title}</span><span className="text-[12.5px] text-muted">Versão {t.version} · {t.required ? 'obrigatório' : 'opcional'}</span></span>
        <span className="text-[13px] font-semibold text-primary">{open ? 'Recolher' : 'Ler'}</span><ChevronDown size={18} className={cx('text-primary transition', open && 'rotate-180')} />
      </button>
      {open && <div className="scroll-area mt-3 max-h-72 rounded-xl border border-line bg-surface p-3.5"><TermoTexto id={id} vars={vars} /></div>}
      {children}
      <div className="mt-3.5 border-t border-line pt-3.5"><Checkbox id={`ac-${id}`} checked={checked} onChange={onChange} label={t.accept.replace(', de [data]', '')} /></div>
    </div>
  )
}

export type Aceite = Partial<Record<TermoId, boolean>>
/** Cada termo tem a própria caixa, sempre desmarcada. O consentimento do responsável vem primeiro e em destaque. */
export function AceiteTermos({ kinds, vars, value, onChange, years, onYears }: { kinds: TermoId[]; vars: TermoVars; value: Aceite; onChange: (v: Aceite) => void; years: number; onYears: (n: number) => void }) {
  const order = (['responsavel', 'privacidade', 'uso', 'imagem'] as const).filter((k) => kinds.includes(k))
  return (<>
    {order.map((k) => (
      <Bloco key={k} id={k} vars={{ ...vars, anos: years }} checked={!!value[k]} onChange={(v) => onChange({ ...value, [k]: v })} open={k === 'responsavel'}>
        {k === 'imagem' && <div className="mt-3"><Field label="Prazo da autorização" htmlFor="ac-anos"><Select id="ac-anos" value={String(years)} onChange={(e) => onYears(Number(e.target.value))}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'ano' : 'anos'}</option>)}</Select></Field></div>}
      </Bloco>
    ))}
    <p className="flex items-start gap-2 text-[12.5px] leading-snug text-muted"><ShieldCheck size={16} className="mt-px shrink-0" />Guardamos quem aceitou, a versão, a data, a hora e o endereço de IP. O registro não pode ser editado.</p>
  </>)
}

export const versionsOf = (v: Aceite) => Object.fromEntries((Object.keys(v) as TermoId[]).filter((k) => v[k]).map((k) => [k, TERMOS[k].version])) as Partial<Record<TermoId, string>>

export function Termo({ id }: { id: TermoId }) {
  const t = TERMOS[id]
  return <Screen title={t.title} back layout="narrow" subtitle={`Versão ${t.version}`}><Section><TermoTexto id={id} /></Section></Screen>
}
