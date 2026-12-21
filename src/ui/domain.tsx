import { useApp } from '../data/store'
import { DEMAND_STATUS, DOC_STATUS, PRIORITY, PROFILES, SITUACAO } from '../data/labels'
import type { DemandStatus, DocStatus, Priority, ProfileId, Situacao } from '../data/types'
import { profilesOf } from '../data/permissions'
import { Avatar, Pill } from './index'
import { cx } from '../data/util'

export const SituacaoPill = ({ s }: { s: Situacao }) => <Pill tone={SITUACAO[s].tone} dot>{SITUACAO[s].label}</Pill>
export const DemandPill = ({ s }: { s: DemandStatus }) => <Pill tone={DEMAND_STATUS[s].tone} dot>{DEMAND_STATUS[s].label}</Pill>
export const DocPill = ({ s }: { s: DocStatus }) => <Pill tone={DOC_STATUS[s].tone}>{DOC_STATUS[s].label}</Pill>
export const PriorityPill = ({ p }: { p: Priority }) => (p === 'normal' || p === 'baixa' ? null : <Pill tone={PRIORITY[p].tone}>{PRIORITY[p].label}</Pill>)

export const ProfileTag = ({ p, muted }: { p: ProfileId; muted?: boolean }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold', muted ? 'bg-surface-2 text-muted' : 'bg-primary-soft text-primary')}>
    <span className="font-display tnum">{p}</span>
    {PROFILES[p].short}
  </span>
)

export function usePerson(id?: string) {
  return useApp((s) => s.db.people.find((p) => p.id === id))
}
export function useInstitution(id?: string) {
  return useApp((s) => s.db.institutions.find((i) => i.id === id))
}
export function personName(id?: string) {
  return useApp.getState().db.people.find((p) => p.id === id)?.name ?? '—'
}
export function instName(id?: string) {
  return useApp.getState().db.institutions.find((i) => i.id === id)?.shortName ?? '—'
}

export function PersonAvatar({ id, size = 40 }: { id?: string; size?: number }) {
  const p = usePerson(id)
  return <Avatar name={p?.name ?? '?'} hue={p?.avatarHue} photo={p?.photo} size={size} />
}

/** Linha compacta de pessoa com perfis ativos. */
export function PersonInline({ id, sub }: { id: string; sub?: string }) {
  const p = usePerson(id)
  const db = useApp((s) => s.db)
  if (!p) return null
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={p.name} hue={p.avatarHue} photo={p.photo} size={34} />
      <span className="min-w-0">
        <span className="block truncate text-[14.5px] font-medium">{p.name}</span>
        <span className="block truncate text-[12.5px] text-muted">{sub ?? profilesOf(db, p.id).map((x) => PROFILES[x].short).join(' · ')}</span>
      </span>
    </span>
  )
}
