// Organograma: Presidência e os setores do perfil Interno, com cargos e responsáveis.
import { useState } from 'react'
import { ChevronDown, Plus, UserPlus } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { SETOR, isGestor, isStaff } from '../../data/permissions'
import type { Sector } from '../../data/types'
import { Button, Card, Field, Input, List, Pill, Row, Screen, Section, Sheet } from '../../ui'
import { useDesktop } from '../../ui/useDesktop'
import { PersonAvatar, personName } from '../../ui/domain'
import { cx } from '../../data/util'
import { NoAccess } from './shared'

export function Equipe() {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [open, setOpen] = useState<string | null>(null)
  const [cargo, setCargo] = useState<{ sector: Sector; name: string } | null>(null)
  if (!isStaff(c)) return <NoAccess title="Equipe e setores" />
  const gestor = isGestor(c)
  const team = (id: string) => c.db.grants.filter((g) => g.profile === 2 && g.status === 'ativo' && g.sectorId === id).sort((a, b) => (a.cargo === 'Supervisor' ? -1 : b.cargo === 'Supervisor' ? 1 : (a.cargo ?? '').localeCompare(b.cargo ?? '')))
  const gestores = c.db.grants.filter((g) => g.profile === 1 && g.status === 'ativo')
  const card = (s: Sector, top?: boolean) => {
    const t = team(s.id), on = desktop || open === s.id
    return (
      <Card key={s.id} className={cx(top && '!border-primary')}>
        <button className="flex w-full items-center gap-3 text-left" aria-expanded={on} disabled={desktop} onClick={() => setOpen(on ? null : s.id)}>
          <span className="min-w-0 flex-1"><span className="block font-display text-[18px] font-semibold leading-tight">{s.name}</span><span className="block text-[13px] leading-snug text-muted">{s.description}</span></span>
          <Pill tone={t.length ? 'ok' : 'neutral'}>{t.length} {t.length === 1 ? 'pessoa' : 'pessoas'}</Pill>{!desktop && <ChevronDown size={18} className={cx('shrink-0 text-muted transition', on && 'rotate-180')} />}
        </button>
        {on && (
          <div className="mt-3 flex flex-col gap-3">
            <List>{t.length ? t.map((g) => <Row key={g.id} leading={<PersonAvatar id={g.personId} size={36} />} title={personName(g.personId)} subtitle={[g.cargo ?? 'Sem cargo definido', g.data?.tipoVinculo].filter(Boolean).join(' · ')} onClick={() => go({ name: 'pessoa', id: g.personId })} />) : <Row title="Ninguém neste setor" subtitle="O Gestor inclui pessoas em Cadastros, Convidar pessoa." />}</List>
            <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12.5px] text-muted">Cargos:</span>{[...new Set(['Supervisor', 'Auxiliar', ...(s.cargos ?? [])])].map((x) => <Pill key={x} tone={t.some((g) => g.cargo === x) ? 'primary' : 'neutral'}>{x}</Pill>)}</div>
            {gestor && <Button size="sm" variant="secondary" className="lg:self-start" icon={<Plus size={15} />} onClick={() => setCargo({ sector: s, name: '' })}>Criar cargo</Button>}
          </div>
        )}
      </Card>
    )
  }
  const pres = c.db.sectors.find((s) => s.id === SETOR.presidencia)
  return (
    <Screen title="Equipe e setores" back subtitle="Quem responde por cada setor da CBLP."
      footer={gestor ? <Button full variant="secondary" icon={<UserPlus size={17} />} onClick={() => go({ name: 'cadastros' })}>Incluir pessoa na equipe</Button> : undefined}>
      <Section title="Gestão"><List>{gestores.map((g) => <Row key={g.id} leading={<PersonAvatar id={g.personId} size={36} />} title={personName(g.personId)} subtitle={g.data?.cargo ?? 'Gestor'} onClick={() => go({ name: 'pessoa', id: g.personId })} />)}</List></Section>
      {pres && card(pres, true)}
      <Section title="Setores ligados à Presidência"><div className="flex flex-col gap-2 border-l-2 border-line pl-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:border-0 lg:pl-0">{c.db.sectors.filter((s) => s.id !== SETOR.presidencia).map((s) => card(s))}</div></Section>
      <Sheet open={!!cargo} onClose={() => setCargo(null)} title="Criar cargo" description={cargo?.sector.name}
        footer={<Button full disabled={(cargo?.name.trim().length ?? 0) < 3} onClick={() => { if (cargo && act('addCargo', { sectorId: cargo.sector.id, name: cargo.name }) !== false) { toast('Cargo criado'); setCargo(null) } }}>Criar</Button>}>
        <Field label="Nome do cargo" htmlFor="eq-cargo"><Input id="eq-cargo" value={cargo?.name ?? ''} onChange={(e) => setCargo((x) => x && { ...x, name: e.target.value })} placeholder="Ex.: Analista de competições" /></Field>
      </Sheet>
    </Screen>
  )
}
