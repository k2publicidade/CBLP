import { useMemo, useState } from 'react'
import { Users, Building2, Upload, Megaphone, BarChart3, ScrollText, GraduationCap, Download, Copy, AlertTriangle, Eye, Lock, MessageCircle, Network, Send, ShieldCheck, Plus, Info, SearchX, Trophy } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { activeGrants, allGrants, canImport, canReviewRegistrations, canSendAnnouncements, canSeeAccessLog, canSeeDocumentStatus, canViewPerson, has, isStaff, profilesOf, representedInstitutions, scopeInstitutionIds, canManageCourses, type Ctx } from '../../data/permissions'
import { INSTITUTION_TYPE, PROFILES, SITUACAO, UFS } from '../../data/labels'
import type { Person, ProfileId, Route, Situacao, DocumentRec } from '../../data/types'
import { Avatar, Banner, Button, Card, Checkbox, Chips, ConfirmSheet, Empty, Field, Grid, Input, KV, List, Pill, Row, Screen, Section, Segmented, Select, Sheet, Stat, Textarea, Table, Timeline, Search } from '../../ui'
import { useDesktop } from '../../ui/useDesktop'
import { DocPill, ProfileTag, SituacaoPill, personName, instName, PersonAvatar } from '../../ui/domain'
import { linkConfirmed } from '../../domain/cadastro'
import { CargoFields, cargoOk } from './Ficha'
import { NoAccess, dupOf } from './shared'
import { age, ago, bytes, cx, date, dateTime, daysUntil, downloadText, maskCpf, normalize, pct, similarity, toCsv } from '../../data/util'

export { PessoaView, InstituicaoView } from './Ficha'
export { Equipe } from './Equipe'
export { Acessos } from './Acessos'

function scopeLabel(c: Ctx) {
  const s = scopeInstitutionIds(c)
  if (s === 'all') return 'Visão nacional · CBLP'
  const own = c.actingInstitutionId ?? representedInstitutions(c.db, c.userId)[0]?.id
  return `Âmbito: ${instName(own)}${s.length > 1 ? ` e ${s.length - 1} entidade(s) filiada(s)` : ''}`
}

function inScope(c: Ctx, p: Person) {
  const s = scopeInstitutionIds(c)
  if (s === 'all') return true
  return c.db.vinculos.some((v) => v.personId === p.id && s.includes(v.institutionId)) || c.db.representations.some((r) => r.personId === p.id && s.includes(r.institutionId))
}

// ---------------- Hub ----------------

export function Gestao() {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  if (!isStaff(c) && !has(c, 8, 9)) return <NoAccess title="Gestão" />
  const people = c.db.people.filter((p) => inScope(c, p))
  const scope = scopeInstitutionIds(c)
  const pendingPeople = people.filter((p) => p.status === 'pendente' || p.status === 'em_analise')
  const pendingI = c.db.institutions.filter((i) => (i.status === 'pendente' || i.status === 'em_analise') && (scope === 'all' || scope.includes(i.id)))
  const pendingV = c.db.vinculos.filter((v) => v.status === 'pendente' && (scope === 'all' || scope.includes(v.institutionId)))
  const docs = c.db.documents.filter((d) => d.status === 'em_analise' && canSeeDocumentStatus(c, d) && (d.ownerKind === 'pessoa' ? people.some((p) => p.id === d.ownerId) : scope === 'all' || scope.includes(d.ownerId)))
  const open = c.db.demands.filter((d) => d.status !== 'concluida' && d.status !== 'cancelada' && !(d.flow === 'gestao' && !d.recipientId) && (isStaff(c) || (d.actingInstitutionId && scope !== 'all' && scope.includes(d.actingInstitutionId))))
  const late = open.filter((d) => daysUntil(d.dueAt) < 0 && !d.slaPaused)
  const areas: { ok: boolean; icon: typeof Users; title: string; sub: string; to: Route; n?: number }[] = [
    { ok: true, icon: Users, title: 'Cadastros e vínculos', sub: 'Busca, análise, duplicidades e exportação', to: { name: 'cadastros' } },
    { ok: true, icon: Building2, title: 'Instituições', sub: 'Federações, clubes, associações e núcleos', to: { name: 'instituicoes' }, n: pendingI.length },
    { ok: true, icon: Trophy, title: 'Competições', sub: 'Inscrições, convocação, escala e resultados', to: { name: 'competicoes' } },
    { ok: true, icon: MessageCircle, title: 'Mensagens', sub: 'Conversas com filiados, setores e instituições', to: { name: 'mensagens' } },
    { ok: isStaff(c), icon: Network, title: 'Equipe e setores', sub: 'Organograma, cargos e responsáveis', to: { name: 'equipe' } },
    { ok: canImport(c), icon: Upload, title: 'Importação em lote', sub: 'Planilha com prévia e relatório', to: { name: 'importacao' } },
    { ok: canSendAnnouncements(c), icon: Megaphone, title: 'Comunicados', sub: 'Envio segmentado com confirmação de leitura', to: { name: 'comunicados' } },
    { ok: true, icon: BarChart3, title: 'Indicadores', sub: 'Solicitações, prazos e conclusões', to: { name: 'indicadores' } },
    { ok: canManageCourses(c), icon: GraduationCap, title: 'Cursos', sub: 'Publicação, matrículas e relatórios', to: { name: 'gestao-cursos' } },
    { ok: true, icon: ScrollText, title: 'Auditoria', sub: 'Quem fez o quê, quando e em qual contexto', to: { name: 'auditoria' } },
    { ok: canSeeAccessLog(c), icon: Eye, title: 'Acessos a documentos', sub: 'Quem abriu, enviou ou conferiu cada documento', to: { name: 'acessos' } },
  ].filter((x) => x.ok) as never
  return (
    <Screen title="Gestão" subtitle={scopeLabel(c)}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
        <Stat label="Cadastros para analisar" value={pendingPeople.length} onClick={() => go({ name: 'cadastros' })} />
        <Stat label="Vínculos pendentes" value={pendingV.length} onClick={() => go({ name: 'cadastros' })} />
        <Stat label="Documentos em análise" value={docs.length} onClick={() => go({ name: 'cadastros' })} />
        <Stat label="Demandas vencidas" value={late.length} tone={late.length ? 'danger' : undefined} sub={`${open.length} em aberto`} onClick={() => useNav.getState().reset({ name: 'demandas', tab: 'todas' })} />
      </div>
      <Section title="Áreas">
        {desktop ? (
          <Grid cols={3}>{areas.map((x) => (
            <Card key={x.title} onClick={() => go(x.to)} className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><x.icon size={21} /></span>
              <span className="min-w-0 flex-1"><span className="block font-display text-[19px] font-semibold leading-tight">{x.title}</span><span className="mt-1 block text-[13.5px] leading-snug text-muted">{x.sub}</span>{!!x.n && <Pill tone="warn" className="mt-2">{x.n} para analisar</Pill>}</span>
            </Card>
          ))}</Grid>
        ) : <List>{areas.map((x) => <Row key={x.title} icon={<x.icon size={18} />} title={x.title} subtitle={x.sub} trailing={x.n ? <Pill tone="warn">{x.n} para analisar</Pill> : undefined} onClick={() => go(x.to)} />)}</List>}
      </Section>
      {!isStaff(c) && <p className="text-[12.5px] text-muted">A federação vê os registros do seu âmbito. Informações individuais restritas, como saúde e treinos, não ficam disponíveis por padrão.</p>}
    </Screen>
  )
}

// ---------------- Cadastros ----------------

export function Cadastros() {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  const toast = useApp((s) => s.toast)
  const log = useApp((s) => s.log)
  const [tab, setTab] = useState<'analisar' | 'vinculo' | 'exigencia' | 'vencido' | 'todos'>(canReviewRegistrations(c) ? 'analisar' : isStaff(c) ? 'todos' : 'vinculo')
  const [q, setQ] = useState('')
  const [profile, setProfile] = useState('')
  const [inst, setInst] = useState('')
  const [uf, setUf] = useState('')
  const [sit, setSit] = useState('')
  const [csv, setCsv] = useState<string | null>(null)
  const [convite, setConvite] = useState(false)
  if (!isStaff(c) && !has(c, 8, 9)) return <NoAccess title="Cadastros" />
  const podeConvidar = has(c, 1) || canReviewRegistrations(c)
  const scope = scopeInstitutionIds(c)
  const insts = c.db.institutions.filter((i) => scope === 'all' || scope.includes(i.id))
  const base = c.db.people.filter((p) => inScope(c, p) && canViewPerson(c, p.id))
  const docsOf = (p: Person) => c.db.documents.filter((d) => d.ownerId === p.id && d.status === 'em_analise').length
  const groups = {
    // Prontos para a Secretaria: vínculo confirmado, em análise ou com documento novo para conferir.
    analisar: base.filter((p) => p.status === 'em_analise' || (p.status === 'pendente' && linkConfirmed(c.db, p.id)) || ((p.status === 'ativo' || p.status === 'vencido') && docsOf(p) > 0)),
    vinculo: base.filter((p) => c.db.vinculos.some((v) => v.personId === p.id && v.status === 'pendente')),
    exigencia: base.filter((p) => p.status === 'complementacao'),
    vencido: base.filter((p) => p.status === 'vencido' || p.status === 'suspenso'),
    todos: base,
  }
  const list = groups[tab].filter((p) => {
    if (q && !normalize(`${p.name} ${p.cblpId} ${p.email}`).includes(normalize(q))) return false
    if (profile && !allGrants(c.db, p.id).some((g) => g.profile === Number(profile))) return false
    if (inst && !c.db.vinculos.some((v) => v.personId === p.id && v.institutionId === inst) && !c.db.grants.some((g) => g.personId === p.id && g.institutionId === inst)) return false
    if (uf && p.uf !== uf) return false
    if (sit && p.status !== sit) return false
    return true
  })
  const exportCsv = () => {
    const rows = list.map((p) => ({ matricula: p.cblpId, nome: p.name, situacao: SITUACAO[p.status].label, perfis: profilesOf(c.db, p.id).join(','), uf: p.uf, municipio: p.city, instituicoes: [...new Set(c.db.vinculos.filter((v) => v.personId === p.id && v.status === 'ativo').map((v) => instName(v.institutionId)))].join(', ') }))
    const text = toCsv(rows)
    log('Exportou cadastros (CSV)', `${rows.length} registros`, 'Campos: matrícula, nome, situação, perfis, UF, município, instituições')
    if (!downloadText(`cadastros-cblp-${new Date().toISOString().slice(0, 10)}.csv`, text)) setCsv(text)
    else { setCsv(text); toast(`${rows.length} registros exportados`) }
  }
  return (
    <Screen title="Cadastros" back subtitle={scopeLabel(c)} actions={<Button variant="ghost" size="sm" icon={<Download size={16} />} onClick={exportCsv}>CSV</Button>}
      footer={podeConvidar ? <Button full variant="secondary" icon={<Plus size={18} />} onClick={() => setConvite(true)}>Convidar pessoa</Button> : undefined}>
      <ConvidarSheet open={convite} onClose={() => setConvite(false)} />
      <Chips value={tab} onChange={setTab} options={[{ value: 'analisar', label: 'Para analisar', count: groups.analisar.length }, { value: 'vinculo', label: 'Vínculo a confirmar', count: groups.vinculo.length }, { value: 'exigencia', label: 'Com exigência', count: groups.exigencia.length }, { value: 'vencido', label: 'Vencidos e suspensos', count: groups.vencido.length }, { value: 'todos', label: 'Todos', count: base.length }]} />
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center [&>:first-child]:xl:w-[340px]">
      <Search value={q} onChange={setQ} placeholder="Buscar por nome, matrícula ou e-mail" />
      <div className="grid grid-cols-2 gap-2 xl:flex-1 lg:grid-cols-4">
        <Select aria-label="Perfil" value={profile} onChange={(e) => setProfile(e.target.value)} className="!h-10 lg:!h-11 !text-[14px]"><option value="">Todos os perfis</option>{Object.entries(PROFILES).map(([k, v]) => <option key={k} value={k}>{k} · {v.short}</option>)}</Select>
        <Select aria-label="Situação" value={sit} onChange={(e) => setSit(e.target.value)} className="!h-10 lg:!h-11 !text-[14px]"><option value="">Toda situação</option>{Object.entries(SITUACAO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
        <Select aria-label="Instituição" value={inst} onChange={(e) => setInst(e.target.value)} className="!h-10 lg:!h-11 !text-[14px]"><option value="">Toda instituição</option>{insts.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select>
        <Select aria-label="UF" value={uf} onChange={(e) => setUf(e.target.value)} className="!h-10 lg:!h-11 !text-[14px]"><option value="">Todas as UFs</option>{UFS.map((u) => <option key={u}>{u}</option>)}</Select>
      </div>
      </div>
      <div className="text-[13px] text-muted tnum">{list.length} resultado(s)</div>
      {list.length && desktop ? (
        <Table label="Cadastros" rows={list} rowKey={(p) => p.id} onRow={(p) => go({ name: 'pessoa', id: p.id })} columns={[
          { head: 'Nome', cell: (p) => <div className="flex items-center gap-3"><Avatar name={p.name} hue={p.avatarHue} photo={p.photo} size={38} /><div className="min-w-0"><div className="font-semibold leading-snug">{p.name}</div><div className="font-mono text-[12px] text-muted">{p.cblpId}</div></div></div> },
          { head: 'Perfil', cell: (p) => { const on = profilesOf(c.db, p.id), ask = allGrants(c.db, p.id)[0]; return on.length ? <div className="flex flex-wrap gap-1">{on.map((x) => <ProfileTag key={x} p={x} muted />)}</div> : <span className="text-[13px] text-muted">{ask ? `Pediu ${PROFILES[ask.profile].short}` : 'Responsável legal'}</span> } },
          { head: 'Instituição', cell: (p) => <span className="text-[13.5px]">{[...new Set(c.db.vinculos.filter((v) => v.personId === p.id && v.status !== 'inativo' && v.status !== 'rejeitado').map((v) => instName(v.institutionId)))].join(', ') || '—'}</span> },
          { head: 'Município', cell: (p) => <span className="whitespace-nowrap text-[13.5px]">{p.city ? `${p.city}/${p.uf}` : '—'}</span> },
          { head: 'Situação', cell: (p) => <SituacaoPill s={p.status} /> },
          { head: 'Pendências', cell: (p) => {
            const pv = c.db.vinculos.filter((v) => v.personId === p.id && v.status === 'pendente').length, pd = docsOf(p)
            const dup = isStaff(c) && dupOf(c.db, p)
            return pv || pd || dup ? <div className="flex flex-wrap gap-1">{pv > 0 && <Pill tone="info">{pv} vínculo(s)</Pill>}{pd > 0 && <Pill tone="info">{pd} documento(s)</Pill>}{dup && <Pill tone="warn"><AlertTriangle size={12} />Possível duplicidade</Pill>}</div> : <span className="text-muted">—</span>
          } },
        ]} />
      ) : list.length ? (
        <List>{list.map((p) => {
          const dup = isStaff(c) ? dupOf(c.db, p) : undefined
          const pv = c.db.vinculos.filter((v) => v.personId === p.id && v.status === 'pendente').length
          const pd = c.db.documents.filter((d) => d.ownerId === p.id && d.status === 'em_analise').length
          return (
            <Row key={p.id} leading={<Avatar name={p.name} hue={p.avatarHue} photo={p.photo} size={40} />} title={p.name} subtitle={[p.cblpId, p.city && `${p.city}/${p.uf}`, !profilesOf(c.db, p.id).length && allGrants(c.db, p.id)[0] && `pediu ${PROFILES[allGrants(c.db, p.id)[0].profile].short}`].filter(Boolean).join(' · ')} onClick={() => go({ name: 'pessoa', id: p.id })}
              meta={<>
                <SituacaoPill s={p.status} />
                {profilesOf(c.db, p.id).map((x) => <ProfileTag key={x} p={x} muted />)}
                {pv > 0 && <Pill tone="info">{pv} vínculo(s)</Pill>}
                {pd > 0 && <Pill tone="info">{pd} documento(s)</Pill>}
                {dup && <Pill tone="warn"><AlertTriangle size={12} />Possível duplicidade</Pill>}
              </>} />
          )
        })}</List>
      ) : <Empty icon={<SearchX />} title="Nenhum cadastro encontrado" text="Ajuste a busca ou os filtros." />}
      <Sheet open={csv != null} onClose={() => setCsv(null)} title="Exportação em formato aberto" description="Arquivo CSV (separado por ponto e vírgula). A operação foi registrada na auditoria. Se o download não iniciar, copie o conteúdo abaixo.">
        <textarea readOnly value={csv ?? ''} className="h-56 w-full rounded-xl border border-line bg-surface-2 p-3 font-mono text-[11.5px]" aria-label="Conteúdo CSV" />
        <Button variant="secondary" icon={<Copy size={16} />} onClick={() => navigator.clipboard?.writeText(csv ?? '').then(() => toast('Copiado'), () => toast('Selecione o texto e copie manualmente', 'info'))}>Copiar</Button>
      </Sheet>
    </Screen>
  )
}

function ConvidarSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useCtx()
  const s = useApp()
  const go = useGo()
  const gestor = has(c, 1)
  const [f, setF] = useState({ name: '', email: '', profile: (gestor ? 2 : 5) as ProfileId, institutionId: '', sector: 's_sec', cargo: '', data: {} as Record<string, string>, role: '' })
  const set = (k: keyof typeof f, v: string | number) => setF((x) => ({ ...x, [k]: v }))
  const profiles = (Object.keys(PROFILES).map(Number) as ProfileId[]).filter((p) => gestor || (p !== 1 && p !== 2))
  const cblp = c.db.institutions.find((i) => i.type === 'confederacao')?.id ?? ''
  const insts = c.db.institutions.filter((i) => i.status === 'ativo' && i.type !== 'confederacao' && (f.profile === 8 || f.profile === 6 ? i.type === 'federacao' : f.profile === 7 || i.type !== 'federacao'))
  const inst = f.profile <= 2 ? cblp : insts.some((i) => i.id === f.institutionId) ? f.institutionId : ''
  const ok = f.name.trim().split(' ').length >= 2 && /^\S+@\S+\.\S+$/.test(f.email) && !!inst && cargoOk(f.profile, f.cargo, f.data)
  return (
    <Sheet open={open} onClose={onClose} title="Convidar pessoa" description="A pessoa entra com o código enviado ao e-mail e completa os próprios dados e documentos. A Secretaria confere antes de aprovar."
      footer={<Button full disabled={!ok} onClick={() => { const id = s.invitePerson({ name: f.name, email: f.email, profile: f.profile, institutionId: inst, sectorId: f.profile === 2 ? f.sector : undefined, cargo: f.cargo || undefined, data: f.data, role: f.role || undefined }); if (id) { s.toast('Convite registrado. A pessoa já pode entrar com o e-mail.'); onClose(); go({ name: 'pessoa', id }) } }}>Convidar</Button>}>
      <Field label="Nome completo" htmlFor="cv-name"><Input id="cv-name" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <Field label="E-mail" htmlFor="cv-email"><Input id="cv-email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
      <Field label="Perfil" htmlFor="cv-prof"><Select id="cv-prof" value={f.profile} onChange={(e) => setF({ ...f, profile: Number(e.target.value) as ProfileId, data: {}, cargo: '' })}>{profiles.map((p) => <option key={p} value={p}>{p} · {PROFILES[p].name}</option>)}</Select></Field>
      {f.profile > 2 && <Field label="Instituição" htmlFor="cv-inst"><Select id="cv-inst" value={inst} onChange={(e) => set('institutionId', e.target.value)}><option value="">Escolha</option>{insts.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select></Field>}
      <CargoFields id="cv" profile={f.profile} sector={f.sector} cargo={f.cargo} data={f.data} set={(x) => setF((o) => ({ ...o, ...x }))} />
      {(f.profile === 8 || f.profile === 9) && <Field label="Cargo na instituição" htmlFor="cv-role" optional><Input id="cv-role" value={f.role} onChange={(e) => set('role', e.target.value)} placeholder="Ex.: Presidente" /></Field>}
    </Sheet>
  )
}

// ---------------- Instituições ----------------

function NovaInstituicaoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useCtx()
  const s = useApp()
  const go = useGo()
  const gestor = has(c, 1) || canReviewRegistrations(c)
  const scope = scopeInstitutionIds(c)
  const feds = c.db.institutions.filter((i) => i.type === 'federacao' && (scope === 'all' || scope.includes(i.id)))
  const [f, setF] = useState({ type: (gestor ? 'federacao' : 'clube') as 'federacao' | 'clube' | 'associacao' | 'nucleo', name: '', shortName: '', cnpj: '', uf: 'RJ', city: '', parentId: feds[0]?.id ?? '', email: '', phone: '', affiliationUntil: '' })
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  const ok = f.name.trim().length >= 3 && f.shortName.trim().length >= 2 && f.city.trim() && (f.type === 'federacao' || f.parentId)
  return (
    <Sheet open={open} onClose={onClose} title="Nova instituição" description={gestor ? 'Instituições cadastradas pela CBLP já entram ativas.' : 'A entidade entra pendente e a CBLP confirma a filiação.'}
      footer={<Button full disabled={!ok} onClick={() => { const id = s.createInstitution({ ...f, cnpj: f.cnpj || undefined, email: f.email || undefined, phone: f.phone || undefined, parentId: f.type === 'federacao' ? undefined : f.parentId, affiliationUntil: f.affiliationUntil || undefined }); if (id) { s.toast('Instituição cadastrada'); onClose(); go({ name: 'instituicao', id }) } }}>Cadastrar</Button>}>
      <Field label="Tipo" htmlFor="ni-type"><Select id="ni-type" value={f.type} onChange={(e) => set('type', e.target.value)}>{gestor && <option value="federacao">Federação</option>}<option value="clube">Clube</option><option value="associacao">Associação</option><option value="nucleo">Núcleo</option></Select></Field>
      <Field label="Nome completo" htmlFor="ni-name"><Input id="ni-name" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Sigla ou nome curto" htmlFor="ni-short"><Input id="ni-short" value={f.shortName} onChange={(e) => set('shortName', e.target.value)} /></Field>
        <Field label="CNPJ" htmlFor="ni-cnpj" optional><Input id="ni-cnpj" inputMode="numeric" value={f.cnpj} onChange={(e) => set('cnpj', e.target.value)} /></Field>
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-3">
        <Field label="Município" htmlFor="ni-city"><Input id="ni-city" value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="UF" htmlFor="ni-uf"><Select id="ni-uf" value={f.uf} onChange={(e) => set('uf', e.target.value)}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
      </div>
      {f.type !== 'federacao' && <Field label="Federação" htmlFor="ni-fed"><Select id="ni-fed" value={f.parentId} onChange={(e) => set('parentId', e.target.value)}><option value="">Escolha</option>{feds.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select></Field>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="E-mail" htmlFor="ni-email" optional><Input id="ni-email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Telefone" htmlFor="ni-phone" optional><Input id="ni-phone" type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
      </div>
      {gestor && <Field label="Filiação válida até" htmlFor="ni-aff" optional><Input id="ni-aff" type="date" value={f.affiliationUntil} onChange={(e) => set('affiliationUntil', e.target.value)} /></Field>}
    </Sheet>
  )
}

export function Instituicoes() {
  const desktop = useDesktop()
  const c = useCtx()
  const go = useGo()
  const [type, setType] = useState('todas')
  const [q, setQ] = useState('')
  const [nova, setNova] = useState(false)
  const scope = scopeInstitutionIds(c)
  const podeCriar = has(c, 1) || canReviewRegistrations(c) || has(c, 8)
  const list = c.db.institutions.filter((i) => (scope === 'all' || scope.includes(i.id)) && (type === 'todas' || i.type === type) && (!q || normalize(i.name + i.shortName + i.city).includes(normalize(q))))
  return (
    <Screen title="Instituições" back subtitle={scopeLabel(c)} footer={podeCriar ? <Button full icon={<Plus size={18} />} onClick={() => setNova(true)}>Nova instituição</Button> : undefined}>
      <NovaInstituicaoSheet open={nova} onClose={() => setNova(false)} />
      <div className="lg:w-[420px]"><Search value={q} onChange={setQ} placeholder="Buscar instituição ou município" /></div>
      <Chips value={type} onChange={setType} options={[{ value: 'todas', label: 'Todas' }, ...(['federacao', 'clube', 'associacao', 'nucleo'] as const).map((t) => ({ value: t, label: INSTITUTION_TYPE[t], count: c.db.institutions.filter((i) => i.type === t && (scope === 'all' || scope.includes(i.id))).length }))]} />
      {!list.length ? <Empty icon={<SearchX />} title="Nenhuma instituição encontrada" text="Ajuste a busca ou os filtros." /> : desktop ? <Table label="Instituições" rows={list} rowKey={(i) => i.id} onRow={(i) => go({ name: 'instituicao', id: i.id })} columns={[
        { head: 'Instituição', cell: (i) => <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary-soft text-primary">{i.photo ? <img src={i.photo} alt="" className="size-full object-contain" /> : <Building2 size={19} />}</span><div className="min-w-0"><div className="font-semibold leading-snug">{i.shortName}</div><div className="text-[12.5px] text-muted">{i.name}</div></div></div> },
        { head: 'Tipo', cell: (i) => INSTITUTION_TYPE[i.type] },
        { head: 'Município', cell: (i) => <span className="whitespace-nowrap">{i.city}/{i.uf}</span> },
        { head: 'Filiada a', cell: (i) => (i.parentId ? instName(i.parentId) : '—') },
        { head: 'Vínculos', align: 'right', cell: (i) => c.db.vinculos.filter((v) => v.institutionId === i.id && v.status === 'ativo').length },
        { head: 'Filiação', cell: (i) => { if (!i.affiliation) return '—'; const left = daysUntil(i.affiliation.validUntil); return <span className={cx('whitespace-nowrap', left <= 30 && 'font-semibold text-warn')}>{left < 0 ? 'Vencida em' : 'Até'} {date(i.affiliation.validUntil)}</span> } },
        { head: 'Situação', cell: (i) => <SituacaoPill s={i.status} /> },
      ]} /> : <List>{list.map((i) => {
        const left = i.affiliation ? daysUntil(i.affiliation.validUntil) : null
        return <Row key={i.id} icon={<Building2 size={18} />} title={i.shortName} subtitle={`${INSTITUTION_TYPE[i.type]} · ${i.city}/${i.uf}${i.parentId ? ' · ' + instName(i.parentId) : ''}`} onClick={() => go({ name: 'instituicao', id: i.id })}
          meta={<><SituacaoPill s={i.status} />{left != null && left <= 30 && <Pill tone="warn">Filiação vence em {left} dias</Pill>}<span className="text-[12px] text-muted tnum">{c.db.vinculos.filter((v) => v.institutionId === i.id && v.status === 'ativo').length} vínculos</span></>} />
      })}</List>}
    </Screen>
  )
}

// ---------------- Importação em lote ----------------

const SAMPLE_CSV = `nome;nascimento;email;categoria;responsavel
Gabriel Rocha Lima;2003-02-11;gabriel.rocha@email.com;75 kg;
Isabela Martins;2009-06-30;isa.martins@email.com;49 kg;Patrícia Martins
Thiago Pires;2001-12-05;;85 kg;
Camila Souza Reis;2004-04-11;camila.sr@email.com;57 kg;
Larissa Gomes;2010-03-18;larissa.g@email.com;49 kg;
;;sem.nome@email.com;;`

type ParsedRow = { line: number; name: string; birth: string; email: string; category: string; guardian: string; result: 'aceito' | 'rejeitado' | 'revisao'; reasons: string[] }

export function Importacao() {
  const c = useCtx()
  const s = useApp()
  const scope = scopeInstitutionIds(c)
  const insts = c.db.institutions.filter((i) => i.type !== 'confederacao' && (scope === 'all' || scope.includes(i.id)))
  const [inst, setInst] = useState(c.actingInstitutionId ?? insts[0]?.id ?? '')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('planilha.csv')
  const [step, setStep] = useState<'entrada' | 'previa' | 'relatorio'>('entrada')
  const [report, setReport] = useState<ParsedRow[] | null>(null)

  const parsed = useMemo<{ cols: string[]; rows: ParsedRow[] }>(() => {
    const lines = text.trim().split(/\r?\n/).filter(Boolean)
    if (lines.length < 2) return { cols: [], rows: [] }
    const sep = lines[0].includes(';') ? ';' : ','
    const cols = lines[0].split(sep).map((x) => normalize(x.trim()))
    const idx = (k: string[]) => cols.findIndex((x) => k.some((kk) => x.includes(kk)))
    const iN = idx(['nome']), iB = idx(['nasc']), iE = idx(['mail']), iC = idx(['categ']), iG = idx(['respons'])
    const rows = lines.slice(1).map((l, n) => {
      const v = l.split(sep).map((x) => x.trim())
      const r: ParsedRow = { line: n + 2, name: v[iN] ?? '', birth: v[iB] ?? '', email: v[iE] ?? '', category: v[iC] ?? '', guardian: iG >= 0 ? v[iG] ?? '' : '', result: 'aceito', reasons: [] }
      if (!r.name || !/^\d{4}-\d{2}-\d{2}$/.test(r.birth)) { r.result = 'rejeitado'; r.reasons.push(!r.name ? 'Nome ausente' : 'Data de nascimento inválida') }
      else {
        if (!r.email) { r.result = 'revisao'; r.reasons.push('Linha incompleta: sem e-mail') }
        const dup = c.db.people.find((p) => similarity(p.name, r.name) >= 0.66 && (p.birth === r.birth || similarity(p.name, r.name) === 1))
        if (dup) { r.result = 'revisao'; r.reasons.push(`Possível duplicidade com ${dup.cblpId}`) }
        if (age(r.birth) < 18) { r.reasons.push(r.guardian ? `Menor: responsável ${r.guardian} precisa confirmar` : 'Menor sem responsável: exige complementação'); if (!r.guardian) r.result = 'revisao' }
      }
      return r
    })
    return { cols: [iN, iB, iE, iC, iG].map((i, k) => (i >= 0 ? ['Nome', 'Nascimento', 'E-mail', 'Categoria', 'Responsável'][k] : '')).filter(Boolean), rows }
  }, [text, c.db.people])

  if (!canImport(c)) return <NoAccess title="Importação em lote" />
  const counts = { aceito: parsed.rows.filter((r) => r.result === 'aceito').length, revisao: parsed.rows.filter((r) => r.result === 'revisao').length, rejeitado: parsed.rows.filter((r) => r.result === 'rejeitado').length }

  const confirm = () => {
    s.importBatch({ institutionId: inst, fileName, accepted: counts.aceito, rejected: counts.rejeitado, review: counts.revisao, rows: parsed.rows.map((r) => ({ line: r.line, name: r.name || '(sem nome)', result: r.result, reason: r.reasons.join('; ') || undefined })) },
      parsed.rows.filter((r) => r.result !== 'rejeitado').map((r) => ({ name: r.name, birth: r.birth, email: r.email, category: r.category || undefined })))
    setReport(parsed.rows); setStep('relatorio'); s.toast('Importação registrada')
  }
  const tone = (r: ParsedRow['result']) => (r === 'aceito' ? 'ok' : r === 'revisao' ? 'warn' : 'danger') as 'ok' | 'warn' | 'danger'
  const label = { aceito: 'Aceito', revisao: 'Revisão', rejeitado: 'Rejeitado' }
  return (
    <Screen title="Importação em lote" back subtitle="Inclua participantes por planilha. Nada é gravado antes da sua confirmação." layout="narrow" footerAt="bottom"
      footer={step === 'previa' ? <div className="flex gap-2"><Button variant="secondary" full onClick={() => setStep('entrada')}>Voltar</Button><Button full disabled={!counts.aceito && !counts.revisao} onClick={confirm}>Importar {counts.aceito + counts.revisao}</Button></div> : step === 'entrada' ? <Button full disabled={!parsed.rows.length || !inst} onClick={() => setStep('previa')}>Ver prévia</Button> : <Button full variant="secondary" onClick={() => { setStep('entrada'); setText(''); setReport(null) }}>Nova importação</Button>}>
      {step === 'entrada' && (<>
        <Field label="Instituição de destino" htmlFor="imp-inst"><Select id="imp-inst" value={inst} onChange={(e) => setInst(e.target.value)}>{insts.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select></Field>
        <Field label="Planilha (CSV)" htmlFor="imp-file" hint="Colunas reconhecidas: nome, nascimento (AAAA-MM-DD), e-mail, categoria, responsável.">
          <div className="flex flex-wrap gap-2">
            <label htmlFor="imp-file" className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-semibold text-primary-ink"><Upload size={16} />Escolher arquivo</label>
            <input id="imp-file" type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFileName(f.name); f.text().then(setText) } }} />
            <Button variant="secondary" size="md" className="!h-10" onClick={() => { setText(SAMPLE_CSV); setFileName('importacao-exemplo.csv') }}>Usar planilha de exemplo</Button>
          </div>
        </Field>
        <Field label="Ou cole o conteúdo" htmlFor="imp-text"><Textarea id="imp-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-40 font-mono text-[12.5px]" placeholder={'nome;nascimento;email;categoria\nMaria Silva;2002-05-10;maria@email.com;61 kg'} /></Field>
        <Banner tone="info" title="Regras da importação">A importação nunca ativa funções privilegiadas nem representações. Cada pessoa importada completa os dados, envia os documentos e aceita os termos antes da análise da Secretaria. Menores de idade exigem a confirmação do responsável.</Banner>
        {c.db.imports.length > 0 && <Section title="Importações anteriores"><List>{c.db.imports.filter((r) => scope === 'all' || scope.includes(r.institutionId)).map((r) => <Row key={r.id} icon={<Upload size={17} />} title={r.fileName} subtitle={`${instName(r.institutionId)} · ${dateTime(r.at)} · ${personName(r.by)}`} meta={<><Pill tone="ok">{r.accepted} aceitos</Pill><Pill tone="warn">{r.review} revisão</Pill><Pill tone="danger">{r.rejected} rejeitados</Pill></>} />)}</List></Section>}
      </>)}
      {(step === 'previa' || step === 'relatorio') && (<>
        {step === 'relatorio' && <Banner tone="ok" title="Relatório da importação">{counts.aceito} aceitos e {counts.revisao} em revisão entraram com exigência: cada pessoa completa os dados, envia os documentos e aceita os termos. {counts.rejeitado} linha(s) rejeitada(s) não foram gravadas. A Secretaria foi avisada.</Banner>}
        <div className="grid grid-cols-3 gap-2"><Stat label="Aceitos" value={counts.aceito} tone="ok" /><Stat label="Para revisão" value={counts.revisao} tone="warn" /><Stat label="Rejeitados" value={counts.rejeitado} tone="danger" /></div>
        <div className="flex flex-wrap items-center gap-1.5 text-[13px]"><span className="text-muted">Campos reconhecidos:</span>{parsed.cols.map((x) => <Pill key={x} tone="primary">{x}</Pill>)}</div>
        <div className="text-[13px] text-muted">Destino: <b className="text-ink">{instName(inst)}</b> · vínculo pretendido: atleta (pendente)</div>
        <List>{(report ?? parsed.rows).map((r) => (
          <Row key={r.line} leading={<span className="w-7 shrink-0 text-center font-mono text-[12px] text-muted">{r.line}</span>} title={r.name || '(sem nome)'} subtitle={[r.birth && date(r.birth), r.category, r.email].filter(Boolean).join(' · ') || 'Linha incompleta'}
            meta={<><Pill tone={tone(r.result)}>{label[r.result]}</Pill>{r.reasons.map((x) => <span key={x} className="text-[12px] text-muted">{x}</span>)}</>} />
        ))}</List>
      </>)}
    </Screen>
  )
}

// ---------------- Comunicados ----------------

export function Comunicados() {
  const c = useCtx()
  const go = useGo()
  const [open, setOpen] = useState<string | null>(null)
  if (!canSendAnnouncements(c)) return <NoAccess title="Comunicados" />
  const scope = scopeInstitutionIds(c)
  const list = c.db.announcements.filter((a) => scope === 'all' || (a.institutionId && scope.includes(a.institutionId)))
  const a = list.find((x) => x.id === open)
  return (
    <Screen title="Comunicados" back subtitle="Envio segmentado. Leitura confirma que a pessoa viu, não que executou algo." footer={<Button full icon={<Plus size={18} />} onClick={() => go({ name: 'novo-comunicado' })}>Novo comunicado</Button>}>
      {list.length ? <Grid>{list.map((x) => (
        <Card key={x.id} onClick={() => setOpen(x.id)}>
          <div className="text-[12px] text-muted">{instName(x.institutionId)} · {dateTime(x.at)} · {x.channels.map((ch) => (ch === 'app' ? 'App' : 'E-mail')).join(' + ')}</div>
          <div className="mt-0.5 font-semibold leading-snug">{x.title}</div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
            {[['Enviados', x.recipients.length], ['Entregues', x.delivered.length], ['Lidos', `${pct(x.read.length, x.recipients.length)}%`]].map(([k, v]) => <div key={k} className="rounded-lg bg-surface-2 py-1.5"><div className="font-display text-[19px] font-bold tnum">{v}</div><div className="text-muted">{k}</div></div>)}
          </div>
        </Card>
      ))}</Grid> : <Empty icon={<Megaphone />} title="Nenhum comunicado enviado" />}
      <Sheet open={!!a} onClose={() => setOpen(null)} title={a?.title ?? ''} description={a ? `${personName(a.authorId)} · ${dateTime(a.at)}` : ''}>
        {a && <>
          <p className="text-[14.5px] leading-relaxed">{a.body}</p>
          <div className="flex flex-wrap gap-1.5">{a.segment.profiles?.map((p) => <ProfileTag key={p} p={p} />)}{a.segment.ufs?.map((u) => <Pill key={u}>{u}</Pill>)}{a.segment.institutionIds?.map((i) => <Pill key={i}>{instName(i)}</Pill>)}</div>
          <Section title="Destinatários"><List>{a.recipients.map((r) => <Row key={r} leading={<PersonAvatar id={r} size={32} />} title={personName(r)} trailing={a.read.includes(r) ? <Pill tone="ok">Lido</Pill> : a.delivered.includes(r) ? <Pill tone="info">Entregue</Pill> : <Pill>Enviado</Pill>} />)}</List></Section>
        </>}
      </Sheet>
    </Screen>
  )
}

export function NovoComunicado() {
  const c = useCtx()
  const s = useApp()
  const back = useNav((x) => x.back)
  const scope = scopeInstitutionIds(c)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [profiles, setProfiles] = useState<ProfileId[]>([4])
  const [insts, setInsts] = useState<string[]>([])
  const [ufs, setUfs] = useState<string[]>([])
  const [email, setEmail] = useState(false)
  if (!canSendAnnouncements(c)) return <NoAccess title="Novo comunicado" />
  const allowedInsts = c.db.institutions.filter((i) => scope === 'all' || scope.includes(i.id))
  const recipients = c.db.people.filter((p) => {
    if (p.status !== 'ativo' || p.id === c.userId) return false
    const gs = activeGrants(c.db, p.id)
    if (profiles.length && !gs.some((g) => profiles.includes(g.profile))) return false
    const pi = [...gs.map((g) => g.institutionId), ...c.db.vinculos.filter((v) => v.personId === p.id && v.status === 'ativo').map((v) => v.institutionId)]
    if (scope !== 'all' && !pi.some((i) => i && scope.includes(i))) return false
    if (insts.length && !pi.some((i) => i && insts.includes(i))) return false
    if (ufs.length && !ufs.includes(p.uf)) return false
    return true
  }).map((p) => p.id)
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  return (
    <Screen title="Novo comunicado" back layout="narrow" footerAt="bottom" footer={<Button full disabled={!title.trim() || !body.trim() || !recipients.length} icon={<Send size={17} />} onClick={() => { s.sendAnnouncement({ title, body, segment: { profiles, institutionIds: insts.length ? insts : undefined, ufs: ufs.length ? ufs : undefined }, recipients, channels: email ? ['app', 'email'] : ['app'] }); s.toast(`Comunicado enviado a ${recipients.length} pessoa(s)`); back() }}>Enviar para {recipients.length} pessoa(s)</Button>}>
      <Field label="Título" htmlFor="nc-title"><Input id="nc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Inscrições abertas para o Estadual" /></Field>
      <Field label="Mensagem" htmlFor="nc-body"><Textarea id="nc-body" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-32" /></Field>
      <Section title="Público" hint="Só aparecem pessoas do seu âmbito com cadastro ativo.">
        <div className="flex flex-wrap gap-2">{(Object.keys(PROFILES).map(Number) as ProfileId[]).map((p) => <button key={p} onClick={() => setProfiles(toggle(profiles, p))} className={cx('rounded-full border px-3 py-1.5 text-[13px] font-semibold', profiles.includes(p) ? 'border-primary bg-primary text-primary-ink' : 'border-line bg-surface')}>{p} · {PROFILES[p].short}</button>)}</div>
        <Field label="Instituições" htmlFor="nc-inst" optional><div className="flex flex-wrap gap-2">{allowedInsts.map((i) => <button id={i.id === allowedInsts[0].id ? 'nc-inst' : undefined} key={i.id} onClick={() => setInsts(toggle(insts, i.id))} className={cx('rounded-full border px-3 py-1.5 text-[13px] font-semibold', insts.includes(i.id) ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface')}>{i.shortName}</button>)}</div></Field>
        {scope === 'all' && <Field label="UF" htmlFor="nc-uf" optional><div className="flex flex-wrap gap-2">{['RJ', 'SP', 'MG'].map((u) => <button id={u === 'RJ' ? 'nc-uf' : undefined} key={u} onClick={() => setUfs(toggle(ufs, u))} className={cx('rounded-full border px-3 py-1.5 text-[13px] font-semibold', ufs.includes(u) ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface')}>{u}</button>)}</div></Field>}
      </Section>
      <Checkbox id="nc-email" checked={email} onChange={setEmail} label="Enviar também por e-mail" description="Respeita a preferência de cada pessoa." />
      <div className="flex -space-x-2">{recipients.slice(0, 8).map((r) => <PersonAvatar key={r} id={r} size={30} />)}{recipients.length > 8 && <span className="grid size-[30px] place-items-center rounded-full bg-surface-2 text-[11px] font-semibold">+{recipients.length - 8}</span>}</div>
    </Screen>
  )
}

// ---------------- Auditoria ----------------

export function Auditoria() {
  const desktop = useDesktop()
  const c = useCtx()
  const [q, setQ] = useState('')
  const scope = scopeInstitutionIds(c)
  if (!isStaff(c) && !has(c, 8, 9)) return <NoAccess title="Auditoria" />
  const list = c.db.audit.filter((a) => (scope === 'all' || (a.actingInstitutionId && scope.includes(a.actingInstitutionId)) || a.actorId === c.userId) && (!q || normalize(`${a.action} ${a.target} ${a.detail} ${personName(a.actorId)}`).includes(normalize(q))))
  return (
    <Screen title="Auditoria" back subtitle="Registro protegido: ninguém edita ou apaga entradas pelo app.">
      <div className="lg:w-[420px]"><Search value={q} onChange={setQ} placeholder="Buscar ação, pessoa ou alvo" /></div>
      {desktop && list.length > 0 ? <Table label="Auditoria" rows={list.slice(0, 150)} rowKey={(a) => a.id} columns={[
        { head: 'Quando', cell: (a) => <span className="whitespace-nowrap text-[13px] text-muted tnum">{dateTime(a.at)}</span> },
        { head: 'Quem', cell: (a) => <div className="flex items-center gap-2.5"><PersonAvatar id={a.actorId} size={28} /><span className="whitespace-nowrap font-medium">{personName(a.actorId)}</span></div> },
        { head: 'Ação', cell: (a) => <span className={cx('font-medium', /Revog|Invalid/.test(a.action) && 'text-danger')}>{a.action}</span> },
        { head: 'Alvo e detalhe', cell: (a) => <><div>{a.target}</div>{a.detail && <div className="text-[12.5px] text-muted">{a.detail}</div>}</> },
        { head: 'Em nome de', cell: (a) => (a.actingInstitutionId ? instName(a.actingInstitutionId) : <span className="text-muted">—</span>) },
      ]} /> : <Timeline items={list.slice(0, 80).map((a) => ({ id: a.id, title: <span><b className="font-semibold">{personName(a.actorId)}</b> · {a.action}</span>, text: [a.target, a.detail, a.actingInstitutionId && `em nome de ${instName(a.actingInstitutionId)}`].filter(Boolean).join(' · '), at: dateTime(a.at), tone: a.action.includes('Revog') || a.action.includes('Invalid') ? 'internal' : 'default' }))} />}
      {!list.length && <Empty icon={<ScrollText />} title="Nada encontrado" />}
    </Screen>
  )
}

// ---------------- Indicadores ----------------

function Bars({ data, unit = '' }: { data: { label: string; value: number; tone?: 'danger' }[]; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex flex-col gap-2.5" role="table" aria-label="Gráfico de barras">
      {data.map((d) => (
        <div key={d.label} role="row" className="grid grid-cols-[minmax(0,118px)_1fr_auto] lg:grid-cols-[190px_1fr_auto] items-center gap-3" title={`${d.label}: ${d.value}${unit}`}>
          <span role="rowheader" className="truncate text-[13px] text-muted">{d.label}</span>
          <span className="h-3 rounded-r-[4px] bg-surface-2"><span className={cx('block h-full rounded-r-[4px] transition-[width] duration-500', d.tone === 'danger' ? 'bg-danger' : 'bg-primary')} style={{ width: `${(d.value / max) * 100}%`, minWidth: d.value ? 4 : 0 }} /></span>
          <span role="cell" className="w-10 text-right text-[13px] font-semibold tnum">{d.value}{unit}</span>
        </div>
      ))}
    </div>
  )
}

export function Indicadores() {
  const c = useCtx()
  const [period, setPeriod] = useState<'7' | '30' | '90'>('30')
  const [rules, setRules] = useState(false)
  if (!isStaff(c) && !has(c, 8, 9)) return <NoAccess title="Indicadores" />
  const scope = scopeInstitutionIds(c)
  const since = Date.now() - Number(period) * 86400000
  const ds = c.db.demands.filter((d) => !(d.flow === 'gestao' && !d.recipientId) && new Date(d.createdAt).getTime() >= since && (scope === 'all' || (d.actingInstitutionId && scope.includes(d.actingInstitutionId)) || c.db.vinculos.some((v) => v.personId === d.authorId && scope.includes(v.institutionId))))
  const responded = ds.filter((d) => d.firstResponseAt)
  const firstResp = responded.length ? responded.map((d) => (new Date(d.firstResponseAt!).getTime() - new Date(d.createdAt).getTime()) / 3600000).sort((a, b) => a - b)[Math.floor(responded.length / 2)] : 0
  const closed = ds.filter((d) => d.status === 'concluida' && d.closedAt)
  const handling = closed.length ? closed.reduce((s, d) => s + (new Date(d.closedAt!).getTime() - new Date(d.createdAt).getTime()) / 86400000, 0) / closed.length : 0
  const open = ds.filter((d) => d.status !== 'concluida' && d.status !== 'cancelada')
  const late = open.filter((d) => daysUntil(d.dueAt) < 0 && !d.slaPaused)
  const bySector = c.db.sectors.map((s) => ({ label: s.name, value: open.filter((d) => d.sectorId === s.id).length })).filter((x) => x.value > 0)
  const noSector = open.filter((d) => !d.sectorId).length
  const people = c.db.people.filter((p) => inScope(c, p))
  const bySit = (Object.keys(SITUACAO) as Situacao[]).map((k) => ({ label: SITUACAO[k].label, value: people.filter((p) => p.status === k).length })).filter((x) => x.value)
  const byUf = Object.entries(people.reduce<Record<string, number>>((a, p) => ({ ...a, [p.uf]: (a[p.uf] ?? 0) + 1 }), {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
  return (
    <Screen title="Indicadores" back subtitle={scopeLabel(c)} actions={<Button variant="ghost" size="sm" icon={<Info size={16} />} onClick={() => setRules(true)}>Regras</Button>}>
      <Segmented value={period} onChange={setPeriod} options={[{ value: '7', label: '7 dias' }, { value: '30', label: '30 dias' }, { value: '90', label: '90 dias' }]} />
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
        <Stat label="Solicitações" value={ds.length} sub={`no período`} />
        <Stat label="1ª resposta (mediana)" value={firstResp < 24 ? `${Math.round(firstResp)} h` : `${(firstResp / 24).toFixed(1).replace('.', ',')} d`} sub={`${responded.length} respondidas`} />
        <Stat label="Tempo de atendimento" value={`${handling.toFixed(1).replace('.', ',')} d`} sub="média das concluídas" />
        <Stat label="Conclusões" value={`${pct(closed.length, ds.length)}%`} sub={`${closed.length} de ${ds.length}`} tone="ok" />
      </div>
      <Grid>
      <Card>
        <div className="flex items-baseline justify-between"><h2 className="font-display text-[18px] font-semibold">Pendências por setor</h2><span className="text-[12.5px] font-semibold text-danger tnum">{late.length} vencida(s)</span></div>
        <div className="mt-3"><Bars data={[...bySector, ...(noSector ? [{ label: 'Sem setor (triagem)', value: noSector }] : [])]} /></div>
      </Card>
      <Card>
        <h2 className="font-display text-[18px] font-semibold">Cadastros por situação</h2>
        <div className="mt-3"><Bars data={bySit} /></div>
      </Card>
      {byUf.length > 1 && <Card><h2 className="font-display text-[18px] font-semibold">Cadastros por UF</h2><div className="mt-3"><Bars data={byUf} /></div></Card>}
      </Grid>
      <p className="text-[12.5px] text-muted">Atualizado em {dateTime(new Date().toISOString())}. {isStaff(c) ? 'Os números consolidados preservam as restrições dos registros de origem.' : 'Acesso individual aos registros somente quando permitido.'}</p>
      <Sheet open={rules} onClose={() => setRules(false)} title="Regras de cálculo">
        <KV items={[['Solicitações', 'Demandas criadas no período, por destinatário individual'], ['1ª resposta', 'Mediana entre a abertura e a primeira mensagem pública da equipe'], ['Atendimento', 'Média entre a abertura e a conclusão'], ['Vencidas', 'Em aberto, com prazo passado e sem suspensão'], ['Conclusões', 'Concluídas ÷ criadas no período']]} />
      </Sheet>
    </Screen>
  )
}

export type { DocumentRec }
export { ShieldCheck, ago }
