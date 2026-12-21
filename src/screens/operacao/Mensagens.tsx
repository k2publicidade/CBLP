// Mensagens entre pessoas, setores e instituições. Com quem cada perfil fala está em data/permissions.ts.
import { useEffect, useRef, useState } from 'react'
import { Building2, Landmark, MessageCircle, Plus, SendHorizontal } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { contactsFor, partyLabel, sidesOf, wardsOf, canSeeThread, type Ctx } from '../../data/permissions'
import type { Message } from '../../data/types'
import { uid, ago, cx, dateTime, firstName, normalize } from '../../data/util'
import { Banner, Button, Chips, Empty, List, Row, Screen, Search, Sheet } from '../../ui'
import { useDesktop } from '../../ui/useDesktop'
import { PersonAvatar, personName } from '../../ui/domain'

const PartyIcon = ({ k, size = 40 }: { k: string; size?: number }) => k.startsWith('pessoa:') ? <PersonAvatar id={k.slice(7)} size={size} /> : <span className="grid shrink-0 place-items-center rounded-full bg-primary-soft text-primary" style={{ width: size, height: size }}>{k.startsWith('setor:') ? <Landmark size={size * 0.45} /> : <Building2 size={size * 0.45} />}</span>

/** Lados que a pessoa pode ler: os seus e, como responsável, os do menor. */
const readSides = (c: Ctx) => [...new Set([...sidesOf(c), ...wardsOf(c).map((w) => `pessoa:${w}`)])]
export const unreadMessages = (c: Ctx) => { const sides = readSides(c); return c.db.messages.filter((m) => m.from !== c.userId && !m.readBy.includes(c.userId) && m.parties.some((p) => sides.includes(p) && p !== m.side)).length }

/** `abrir`: conversa já aberta ao entrar (computador). */
export function Mensagens({ abrir }: { abrir?: { with: string; as: string } }) {
  const c = useCtx()
  const go = useGo()
  const desktop = useDesktop()
  const sides = readSides(c)
  const [side, setSide] = useState(abrir?.as ?? sides.find((s) => c.db.messages.some((m) => m.parties.includes(s))) ?? sides[0])
  const [atual, setAtual] = useState(abrir?.with)
  const [pick, setPick] = useState(false)
  const [q, setQ] = useState('')
  const threads = new Map<string, Message[]>()
  c.db.messages.filter((m) => m.parties.includes(side)).forEach((m) => { const o = m.parties[0] === side ? m.parties[1] : m.parties[0]; threads.set(o, [...(threads.get(o) ?? []), m]) })
  const rows = [...threads].map(([key, ms]) => ({ key, last: ms.reduce((a, b) => (a.at > b.at ? a : b)), unread: ms.filter((m) => m.side !== side && !m.readBy.includes(c.userId)).length })).sort((a, b) => b.last.at.localeCompare(a.last.at))
  const own = sidesOf(c).includes(side)
  const contacts = own ? contactsFor(c, side).filter((k) => !q || normalize(`${k.label} ${k.hint}`).includes(normalize(q))) : []
  const abrirConversa = (k: string) => { setPick(false); if (desktop) setAtual(k); else go({ name: 'conversa', with: k, as: side }) }
  const lados = sides.length > 1 && <Chips value={side} onChange={(s) => { setSide(s); setAtual(undefined) }} options={sides.map((s) => ({ value: s, label: s === `pessoa:${c.userId}` ? 'Eu' : s.startsWith('pessoa:') ? firstName(partyLabel(c.db, s)) : partyLabel(c.db, s) }))} />
  const novo = (
    <Sheet open={pick} onClose={() => setPick(false)} title="Nova mensagem" description="Aparecem os contatos liberados para o seu perfil.">
      <Search value={q} onChange={setQ} placeholder="Buscar contato" />
      {contacts.length ? <List>{contacts.slice(0, 80).map((k) => <Row key={k.key} leading={<PartyIcon k={k.key} size={36} />} title={k.label} subtitle={k.hint} onClick={() => abrirConversa(k.key)} />)}</List> : <Empty icon={<MessageCircle />} title="Nenhum contato" text="Os contatos aparecem quando o vínculo é confirmado." />}
    </Sheet>
  )
  const previa = (r: (typeof rows)[number]) => <span className="line-clamp-1">{r.last.side === side ? 'Você: ' : ''}{r.last.text}</span>
  const contador = (n: number) => n > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-5 text-primary-ink tnum">{n}</span>

  if (desktop) return (
    <div className="flex h-full anim-fade">
      <section aria-label="Conversas" className="flex w-[360px] shrink-0 flex-col border-r border-line bg-surface">
        <header className="flex flex-col gap-3 px-5 pb-4 pt-6">
          <div className="flex items-center justify-between gap-3"><h1 className="font-display text-[28px] font-bold leading-tight tracking-tight">Mensagens</h1>{own && <Button size="sm" icon={<Plus size={16} />} onClick={() => setPick(true)}>Nova mensagem</Button>}</div>
          {lados}
        </header>
        <ul className="scroll-area min-h-0 flex-1 px-2 pb-3">
          {rows.map((r) => (
            <li key={r.key}><button onClick={() => setAtual(r.key)} aria-current={r.key === atual || undefined} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', r.key === atual ? 'bg-primary-soft' : 'hover:bg-surface-2')}>
              <PartyIcon k={r.key} size={44} />
              <span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className={cx('min-w-0 flex-1 truncate text-[15px]', r.unread ? 'font-bold' : 'font-medium')}>{partyLabel(c.db, r.key)}</span><span className="shrink-0 text-[12px] text-muted">{ago(r.last.at)}</span></span>
                <span className="flex items-center gap-2 text-[13px] text-muted"><span className="min-w-0 flex-1">{previa(r)}</span>{contador(r.unread)}</span></span>
            </button></li>
          ))}
          {!rows.length && <li className="px-3 py-6 text-[14px] text-muted">Nenhuma conversa ainda.</li>}
        </ul>
      </section>
      <section aria-label="Conversa" className="flex min-w-0 flex-1 flex-col">
        {atual ? <PainelConversa key={side + atual} other={atual} side={side} /> : <div className="m-auto w-[380px]"><Empty icon={<MessageCircle />} title="Escolha uma conversa" text="Conversas do dia a dia. Pedidos com prazo e protocolo vão em Demandas." /></div>}
      </section>
      {novo}
    </div>
  )

  return (
    <Screen title="Mensagens" back subtitle="Conversas do dia a dia. Pedidos com prazo e protocolo vão em Demandas."
      footer={own ? <Button full icon={<Plus size={18} />} onClick={() => setPick(true)}>Nova mensagem</Button> : undefined}>
      {lados}
      {rows.length ? <List>{rows.map((r) => <Row key={r.key} leading={<PartyIcon k={r.key} />} title={<span className={cx(r.unread > 0 && 'font-bold')}>{partyLabel(c.db, r.key)}</span>} subtitle={previa(r)} trailing={<span className="flex flex-col items-end gap-1 text-[12px] text-muted">{ago(r.last.at)}{contador(r.unread)}</span>} onClick={() => abrirConversa(r.key)} chevron={false} />)}</List>
        : <Empty icon={<MessageCircle />} title="Nenhuma conversa" text={own ? 'Toque em Nova mensagem para começar.' : 'As conversas do atleta aparecem aqui.'} />}
      {novo}
    </Screen>
  )
}

export function Conversa(x: { with: string; as: string }) {
  return useDesktop() ? <Mensagens abrir={x} /> : <PainelConversa other={x.with} side={x.as} />
}

/** Uma conversa: tela própria no telefone, coluna da direita no computador. */
function PainelConversa({ other, side }: { other: string; side: string }) {
  const desktop = useDesktop()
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
  const campo = canSend ? (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
          <textarea aria-label="Mensagem" value={text} rows={1} maxLength={2000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} placeholder="Escreva uma mensagem" className="max-h-32 min-h-12 w-full flex-1 resize-none rounded-2xl border border-line bg-surface px-4 py-3 text-[16px]" />
          <button type="submit" aria-label="Enviar" disabled={!text.trim()} className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-ink disabled:opacity-40"><SendHorizontal size={20} /></button>
        </form>
      ) : undefined
  const corpo = <>

      {!canSend && <Banner tone="info">{mine ? 'Este contato não está disponível para o seu perfil.' : 'Você acompanha esta conversa como responsável.'}</Banner>}
      <div className="flex flex-col gap-2.5" aria-live="polite">
        {!list.length && <Empty icon={<MessageCircle />} title="Comece a conversa" />}
        {list.map((m) => {
          const me = m.side === side
          return (
            <div key={m.id} className={cx('max-w-[84%] lg:max-w-[68%] rounded-2xl px-3.5 py-2.5', me ? 'self-end rounded-br-md bg-primary text-primary-ink' : 'self-start rounded-bl-md border border-line bg-surface')}>
              {(!m.side.startsWith('pessoa:') || `pessoa:${m.from}` !== m.side) && <div className={cx('text-[12px] font-semibold', me ? 'opacity-80' : 'text-muted')}>{personName(m.from)}</div>}
              <p className="whitespace-pre-wrap text-[15px] leading-snug [overflow-wrap:anywhere]">{m.text}</p>
              <div className={cx('mt-1 text-[11px] tnum', me ? 'opacity-75' : 'text-muted')}>{dateTime(m.at)}</div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
  </>
  if (desktop) return (<>
    <header className="flex h-[76px] shrink-0 items-center gap-3 border-b border-line bg-surface px-7"><PartyIcon k={other} size={42} /><div className="min-w-0"><h2 className="truncate font-display text-[20px] font-semibold leading-tight">{partyLabel(c.db, other)}</h2>{!side.startsWith('pessoa:') && <p className="text-[13px] text-muted">Você fala por {partyLabel(c.db, side)}</p>}</div></header>
    <div className="scroll-area min-h-0 flex-1"><div className="mx-auto flex max-w-[860px] flex-col gap-4 px-7 py-6">{corpo}</div></div>
    {campo && <div className="shrink-0 border-t border-line bg-surface"><div className="mx-auto max-w-[860px] px-7 py-4">{campo}</div></div>}
  </>)
  return <Screen title={partyLabel(c.db, other)} back subtitle={side.startsWith('pessoa:') ? undefined : `Você fala por ${partyLabel(c.db, side)}`} footer={campo}>{corpo}</Screen>
}
