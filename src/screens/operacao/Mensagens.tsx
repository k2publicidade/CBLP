// Mensagens entre pessoas, setores e instituições. Com quem cada perfil fala está em data/permissions.ts.
import { useEffect, useRef, useState } from 'react'
import { Building2, Landmark, MessageCircle, Plus, SendHorizontal } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { contactsFor, partyLabel, sidesOf, wardsOf, canSeeThread, type Ctx } from '../../data/permissions'
import type { Message } from '../../data/types'
import { uid, ago, cx, dateTime, firstName, normalize } from '../../data/util'
import { Banner, Button, Chips, Empty, List, Row, Screen, Search, Sheet } from '../../ui'
import { PersonAvatar, personName } from '../../ui/domain'

const PartyIcon = ({ k, size = 40 }: { k: string; size?: number }) => k.startsWith('pessoa:') ? <PersonAvatar id={k.slice(7)} size={size} /> : <span className="grid shrink-0 place-items-center rounded-full bg-primary-soft text-primary" style={{ width: size, height: size }}>{k.startsWith('setor:') ? <Landmark size={size * 0.45} /> : <Building2 size={size * 0.45} />}</span>

/** Lados que a pessoa pode ler: os seus e, como responsável, os do menor. */
const readSides = (c: Ctx) => [...new Set([...sidesOf(c), ...wardsOf(c).map((w) => `pessoa:${w}`)])]
export const unreadMessages = (c: Ctx) => { const sides = readSides(c); return c.db.messages.filter((m) => m.from !== c.userId && !m.readBy.includes(c.userId) && m.parties.some((p) => sides.includes(p) && p !== m.side)).length }

export function Mensagens() {
  const c = useCtx()
  const go = useGo()
  const sides = readSides(c)
  const [side, setSide] = useState(sides.find((s) => c.db.messages.some((m) => m.parties.includes(s))) ?? sides[0])
  const [pick, setPick] = useState(false)
  const [q, setQ] = useState('')
  const threads = new Map<string, Message[]>()
  c.db.messages.filter((m) => m.parties.includes(side)).forEach((m) => { const o = m.parties[0] === side ? m.parties[1] : m.parties[0]; threads.set(o, [...(threads.get(o) ?? []), m]) })
  const rows = [...threads].map(([key, ms]) => ({ key, last: ms.reduce((a, b) => (a.at > b.at ? a : b)), unread: ms.filter((m) => m.side !== side && !m.readBy.includes(c.userId)).length })).sort((a, b) => b.last.at.localeCompare(a.last.at))
  const own = sidesOf(c).includes(side)
  const contacts = own ? contactsFor(c, side).filter((k) => !q || normalize(`${k.label} ${k.hint}`).includes(normalize(q))) : []
  return (
    <Screen title="Mensagens" back subtitle="Conversas do dia a dia. Pedidos com prazo e protocolo vão em Demandas."
      footer={own ? <Button full icon={<Plus size={18} />} onClick={() => setPick(true)}>Nova mensagem</Button> : undefined}>
      {sides.length > 1 && <Chips value={side} onChange={setSide} options={sides.map((s) => ({ value: s, label: s === `pessoa:${c.userId}` ? 'Eu' : s.startsWith('pessoa:') ? firstName(partyLabel(c.db, s)) : partyLabel(c.db, s) }))} />}
      {rows.length ? <List>{rows.map((r) => <Row key={r.key} leading={<PartyIcon k={r.key} />} title={<span className={cx(r.unread > 0 && 'font-bold')}>{partyLabel(c.db, r.key)}</span>} subtitle={<span className="line-clamp-1">{r.last.side === side ? 'Você: ' : ''}{r.last.text}</span>} trailing={<span className="flex flex-col items-end gap-1 text-[12px] text-muted">{ago(r.last.at)}{r.unread > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-ink">{r.unread}</span>}</span>} onClick={() => go({ name: 'conversa', with: r.key, as: side })} chevron={false} />)}</List>
        : <Empty icon={<MessageCircle />} title="Nenhuma conversa" text={own ? 'Toque em Nova mensagem para começar.' : 'As conversas do atleta aparecem aqui.'} />}
      <Sheet open={pick} onClose={() => setPick(false)} title="Nova mensagem" description="Aparecem os contatos liberados para o seu perfil.">
        <Search value={q} onChange={setQ} placeholder="Buscar contato" />
        {contacts.length ? <List>{contacts.slice(0, 80).map((k) => <Row key={k.key} leading={<PartyIcon k={k.key} size={36} />} title={k.label} subtitle={k.hint} onClick={() => { setPick(false); go({ name: 'conversa', with: k.key, as: side }) }} />)}</List> : <Empty icon={<MessageCircle />} title="Nenhum contato" text="Os contatos aparecem quando o vínculo é confirmado." />}
      </Sheet>
    </Screen>
  )
}

export function Conversa({ with: other, as: side }: { with: string; as: string }) {
  const c = useCtx()
  const act = useApp((s) => s.act)
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const parties = [side, other].sort()
  const allowed = canSeeThread(c, parties)
  const list = allowed ? c.db.messages.filter((m) => m.parties[0] === parties[0] && m.parties[1] === parties[1]).sort((a, b) => a.at.localeCompare(b.at)) : []
  const unread = list.some((m) => m.from !== c.userId && !m.readBy.includes(c.userId))
  const mine = sidesOf(c).includes(side)
  const canSend = mine && contactsFor(c, side).some((k) => k.key === other)
  useEffect(() => { if (unread) act('readThread', { side, with: other }) }, [unread, side, other])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [list.length])
  const send = () => {
    const t = text.trim()
    if (t && act('sendMessage', { id: uid('m'), side, to: other, text: t }) !== false) setText('')
  }
  return (
    <Screen title={partyLabel(c.db, other)} back subtitle={side.startsWith('pessoa:') ? undefined : `Você fala por ${partyLabel(c.db, side)}`}
      footer={canSend ? (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
          <textarea aria-label="Mensagem" value={text} rows={1} maxLength={2000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} placeholder="Escreva uma mensagem" className="max-h-32 min-h-12 w-full flex-1 resize-none rounded-2xl border border-line bg-surface px-4 py-3 text-[16px]" />
          <button type="submit" aria-label="Enviar" disabled={!text.trim()} className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-ink disabled:opacity-40"><SendHorizontal size={20} /></button>
        </form>
      ) : undefined}>
      {!canSend && <Banner tone="info">{mine ? 'Este contato não está disponível para o seu perfil.' : 'Você acompanha esta conversa como responsável.'}</Banner>}
      <div className="flex flex-col gap-2.5" aria-live="polite">
        {!list.length && <Empty icon={<MessageCircle />} title="Comece a conversa" />}
        {list.map((m) => {
          const me = m.side === side
          return (
            <div key={m.id} className={cx('max-w-[84%] rounded-2xl px-3.5 py-2.5', me ? 'self-end rounded-br-md bg-primary text-primary-ink' : 'self-start rounded-bl-md border border-line bg-surface')}>
              {(!m.side.startsWith('pessoa:') || `pessoa:${m.from}` !== m.side) && <div className={cx('text-[12px] font-semibold', me ? 'opacity-80' : 'text-muted')}>{personName(m.from)}</div>}
              <p className="whitespace-pre-wrap text-[15px] leading-snug [overflow-wrap:anywhere]">{m.text}</p>
              <div className={cx('mt-1 text-[11px] tnum', me ? 'opacity-75' : 'text-muted')}>{dateTime(m.at)}</div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
    </Screen>
  )
}
