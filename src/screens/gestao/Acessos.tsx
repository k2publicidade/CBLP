// Registro de acessos a documentos: Gestor, Presidência e Integridade. Só leitura.
import { useState } from 'react'
import { Download, Eye, FileCheck, Upload, SearchX } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx } from '../../nav'
import { canSeeAccessLog } from '../../data/permissions'
import type { AccessEntry } from '../../data/types'
import { Button, Chips, Empty, List, Row, Screen, Search, Table } from '../../ui'
import { useDesktop } from '../../ui/useDesktop'
import { PersonAvatar, instName, personName } from '../../ui/domain'
import { dateTime, downloadText, normalize, toCsv } from '../../data/util'
import { NoAccess } from './shared'

const ICON: Record<AccessEntry['action'], React.ReactNode> = { visualizou: <Eye size={17} />, baixou: <Download size={17} />, enviou: <Upload size={17} />, conferiu: <FileCheck size={17} /> }

export function Acessos() {
  const desktop = useDesktop()
  const c = useCtx()
  const log = useApp((s) => s.log)
  const toast = useApp((s) => s.toast)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'todos' | AccessEntry['action']>('todos')
  if (!canSeeAccessLog(c)) return <NoAccess title="Acessos a documentos" />
  const owner = (a: AccessEntry) => (a.ownerKind === 'instituicao' ? instName(a.ownerId) : a.ownerKind === 'pessoa' ? personName(a.ownerId) : '—')
  const list = c.db.accessLog.filter((a) => (kind === 'todos' || a.action === kind) && (!q || normalize(`${personName(a.actorId)} ${a.docType} ${owner(a)}`).includes(normalize(q)))).sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Screen title="Acessos a documentos" back subtitle="Quem abriu, enviou ou conferiu, quando e de qual endereço. O registro não pode ser alterado."
      actions={<Button variant="ghost" size="sm" icon={<Download size={16} />} onClick={() => { log('Exportou registro de acessos (CSV)', `${list.length} registros`); if (downloadText('acessos-documentos.csv', toCsv(list.map((a) => ({ quando: dateTime(a.at), quem: personName(a.actorId), acao: a.action, documento: a.docType, titular: owner(a), ip: a.ip ?? '' }))))) toast(`${list.length} registros exportados`) }}>CSV</Button>}>
      <div className="lg:w-[420px]"><Search value={q} onChange={setQ} placeholder="Buscar pessoa ou documento" /></div>
      <Chips value={kind} onChange={setKind} options={[{ value: 'todos', label: 'Todos' }, { value: 'visualizou', label: 'Aberturas' }, { value: 'baixou', label: 'Downloads' }, { value: 'enviou', label: 'Envios' }, { value: 'conferiu', label: 'Conferências' }]} />
      {list.length && desktop ? <Table label="Acessos a documentos" rows={list.slice(0, 300)} rowKey={(a) => a.id} columns={[
        { head: 'Quando', cell: (a) => <span className="whitespace-nowrap text-[13px] text-muted tnum">{dateTime(a.at)}</span> },
        { head: 'Quem', cell: (a) => <div className="flex items-center gap-2.5"><PersonAvatar id={a.actorId} size={28} /><span className="font-medium">{personName(a.actorId)}</span></div> },
        { head: 'Ação', cell: (a) => <span className="flex items-center gap-2 capitalize text-ink [&>svg]:text-muted">{ICON[a.action]}{a.action}</span> },
        { head: 'Documento', cell: (a) => a.docType }, { head: 'Titular', cell: owner },
        { head: 'IP', cell: (a) => <span className="font-mono text-[12.5px] text-muted">{a.ip ?? '—'}</span> },
      ]} /> : list.length ? <List>{list.slice(0, 200).map((a) => <Row key={a.id} icon={ICON[a.action]} title={`${personName(a.actorId)} ${a.action}`} subtitle={`${a.docType} · ${owner(a)}`} meta={<span className="text-[12px] text-muted tnum">{dateTime(a.at)}{a.ip ? ` · IP ${a.ip}` : ''}</span>} />)}</List> : <Empty icon={<SearchX />} title="Nenhum acesso encontrado" />}
    </Screen>
  )
}
