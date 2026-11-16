import { useMemo, useState } from 'react'
import { Users, Building2, Upload, Megaphone, BarChart3, ScrollText, GraduationCap, Download, Copy, AlertTriangle, CheckCircle2, XCircle, FileWarning, Lock, Send, ArrowRightLeft, ShieldCheck, Plus, Info, SearchX } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { activeGrants, allGrants, canGrantRoles, canImport, canReviewRegistrations, canSendAnnouncements, canViewDocument, canViewPerson, has, isStaff, profilesOf, representedInstitutions, scopeInstitutionIds, canManageCourses, type Ctx } from '../../data/permissions'
import { INSTITUTION_TYPE, PROFILES, SITUACAO, UFS } from '../../data/labels'
import type { Person, ProfileId, Situacao, DocumentRec } from '../../data/types'
import { Avatar, Banner, Button, Card, Checkbox, Chips, ConfirmSheet, Empty, Field, Input, KV, List, Pill, Row, Screen, Section, Segmented, Select, Sheet, Stat, Textarea, Timeline, Search } from '../../ui'
import { DocPill, ProfileTag, SituacaoPill, personName, instName, PersonAvatar } from '../../ui/domain'
import { DocRow, KIND_LABEL, VinculoCard } from '../cadastro'
import { age, ago, bytes, cx, date, dateTime, daysUntil, downloadText, maskCpf, normalize, pct, similarity, toCsv } from '../../data/util'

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

function NoAccess({ title }: { title: string }) {
  return <Screen title={title} back><Empty icon={<Lock />} title="Acesso restrito" text="Esta área é liberada conforme o perfil e a instituição. Fale com a gestão se precisar de acesso." /></Screen>
}

// ---------------- Hub ----------------

export function Gestao() {
  const c = useCtx()
  const go = useGo()
  if (!isStaff(c) && !has(c, 8, 9)) return <NoAccess title="Gestão" />
  const people = c.db.people.filter((p) => inScope(c, p))
  const scope = scopeInstitutionIds(c)
  const pendingPeople = people.filter((p) => p.status === 'pendente' || p.status === 'complementacao')
  const pendingV = c.db.vinculos.filter((v) => v.status === 'pendente' && (scope === 'all' || scope.includes(v.institutionId)))
  const docs = c.db.documents.filter((d) => d.status === 'em_analise' && canViewDocument(c, d) && (d.ownerKind === 'pessoa' ? people.some((p) => p.id === d.ownerId) : scope === 'all' || scope.includes(d.ownerId)))
  const open = c.db.demands.filter((d) => d.status !== 'concluida' && d.status !== 'cancelada' && !(d.flow === 'gestao' && !d.recipientId) && (isStaff(c) || (d.actingInstitutionId && scope !== 'all' && scope.includes(d.actingInstitutionId))))
  const late = open.filter((d) => daysUntil(d.dueAt) < 0 && !d.slaPaused)
  return (
    <Screen title="Gestão" subtitle={scopeLabel(c)}>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Cadastros para analisar" value={pendingPeople.length} onClick={() => go({ name: 'cadastros' })} />
        <Stat label="Vínculos pendentes" value={pendingV.length} onClick={() => go({ name: 'cadastros' })} />
        <Stat label="Documentos em análise" value={docs.length} onClick={() => go({ name: 'cadastros' })} />
        <Stat label="Demandas vencidas" value={late.length} tone={late.length ? 'danger' : undefined} sub={`${open.length} em aberto`} onClick={() => useNav.getState().reset({ name: 'demandas', tab: 'todas' })} />
      </div>
      <Section title="Áreas">
        <List>
          <Row icon={<Users size={18} />} title="Cadastros e vínculos" subtitle="Busca, análise, duplicidades e exportação" onClick={() => go({ name: 'cadastros' })} />
          <Row icon={<Building2 size={18} />} title="Instituições" subtitle="Federações, clubes, associações e núcleos" onClick={() => go({ name: 'instituicoes' })} />
          {canImport(c) && <Row icon={<Upload size={18} />} title="Importação em lote" subtitle="Planilha com prévia e relatório" onClick={() => go({ name: 'importacao' })} />}
          {canSendAnnouncements(c) && <Row icon={<Megaphone size={18} />} title="Comunicados" subtitle="Envio segmentado com confirmação de leitura" onClick={() => go({ name: 'comunicados' })} />}
          <Row icon={<BarChart3 size={18} />} title="Indicadores" subtitle="Solicitações, prazos e conclusões" onClick={() => go({ name: 'indicadores' })} />
          {canManageCourses(c) && <Row icon={<GraduationCap size={18} />} title="Cursos" subtitle="Publicação, matrículas e relatórios" onClick={() => go({ name: 'gestao-cursos' })} />}
          <Row icon={<ScrollText size={18} />} title="Auditoria" subtitle="Quem fez o quê, quando e em qual contexto" onClick={() => go({ name: 'auditoria' })} />
        </List>
      </Section>
      {!isStaff(c) && <p className="text-[12.5px] text-muted">A federação vê os registros do seu âmbito. Informações individuais restritas, como saúde e treinos, não ficam disponíveis por padrão.</p>}
    </Screen>
  )
}

// ---------------- Cadastros ----------------

export function Cadastros() {
  const c = useCtx()
  const go = useGo()
  const toast = useApp((s) => s.toast)
  const log = useApp((s) => s.log)
  const [tab, setTab] = useState<'analisar' | 'todos'>('analisar')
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
  const review = base.filter((p) => p.status === 'pendente' || p.status === 'complementacao' || c.db.vinculos.some((v) => v.personId === p.id && v.status === 'pendente') || c.db.documents.some((d) => d.ownerId === p.id && d.status === 'em_analise'))
  const list = (tab === 'analisar' ? review : base).filter((p) => {
    if (q && !normalize(`${p.name} ${p.cblpId} ${p.email}`).includes(normalize(q))) return false
    if (profile && !allGrants(c.db, p.id).some((g) => g.profile === Number(profile))) return false
    if (inst && !c.db.vinculos.some((v) => v.personId === p.id && v.institutionId === inst) && !c.db.grants.some((g) => g.personId === p.id && g.institutionId === inst)) return false
    if (uf && p.uf !== uf) return false
    if (sit && p.status !== sit) return false
    return true
  })
  const dupOf = (p: Person) => c.db.people.find((o) => o.id !== p.id && (similarity(o.name, p.name) >= 0.66 || (o.birth === p.birth && o.phone === p.phone)))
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
      <Segmented value={tab} onChange={setTab} options={[{ value: 'analisar', label: `Para analisar · ${review.length}` }, { value: 'todos', label: `Todos · ${base.length}` }]} />
      <Search value={q} onChange={setQ} placeholder="Buscar por nome, matrícula ou e-mail" />
      <div className="grid grid-cols-2 gap-2">
        <Select aria-label="Perfil" value={profile} onChange={(e) => setProfile(e.target.value)} className="!h-10 !text-[14px]"><option value="">Todos os perfis</option>{Object.entries(PROFILES).map(([k, v]) => <option key={k} value={k}>{k} · {v.short}</option>)}</Select>
        <Select aria-label="Situação" value={sit} onChange={(e) => setSit(e.target.value)} className="!h-10 !text-[14px]"><option value="">Toda situação</option>{Object.entries(SITUACAO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
        <Select aria-label="Instituição" value={inst} onChange={(e) => setInst(e.target.value)} className="!h-10 !text-[14px]"><option value="">Toda instituição</option>{insts.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select>
        <Select aria-label="UF" value={uf} onChange={(e) => setUf(e.target.value)} className="!h-10 !text-[14px]"><option value="">Todas as UFs</option>{UFS.map((u) => <option key={u}>{u}</option>)}</Select>
      </div>
      <div className="text-[13px] text-muted tnum">{list.length} resultado(s)</div>
      {list.length ? (
        <List>{list.map((p) => {
          const dup = dupOf(p)
          const pv = c.db.vinculos.filter((v) => v.personId === p.id && v.status === 'pendente').length
          const pd = c.db.documents.filter((d) => d.ownerId === p.id && d.status === 'em_analise').length
          return (
            <Row key={p.id} leading={<Avatar name={p.name} hue={p.avatarHue} size={40} />} title={p.name} subtitle={`${p.cblpId} · ${p.city || '—'}/${p.uf}`} onClick={() => go({ name: 'pessoa', id: p.id })}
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
  const [f, setF] = useState({ name: '', email: '', profile: (gestor ? 2 : 5) as ProfileId, institutionId: c.db.institutions.find((i) => i.type === 'confederacao')?.id ?? '', sectorId: 's_atend', role: '' })
  const set = (k: keyof typeof f, v: string | number) => setF((x) => ({ ...x, [k]: v }))
  const profiles = (Object.keys(PROFILES).map(Number) as ProfileId[]).filter((p) => gestor || (p !== 1 && p !== 2))
  return (
    <Sheet open={open} onClose={onClose} title="Convidar pessoa" description="A conta é criada ativa com a função escolhida. A pessoa entra com o código enviado ao e-mail informado."
      footer={<Button full disabled={f.name.trim().split(' ').length < 2 || !/^\S+@\S+\.\S+$/.test(f.email)} onClick={() => { const id = s.invitePerson({ ...f, sectorId: f.profile === 2 ? f.sectorId : undefined, role: f.role || undefined }); if (id) { s.toast('Convite registrado. A pessoa já pode entrar com o e-mail.'); onClose(); go({ name: 'pessoa', id }) } }}>Convidar</Button>}>
      <Field label="Nome completo" htmlFor="cv-name"><Input id="cv-name" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <Field label="E-mail" htmlFor="cv-email"><Input id="cv-email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
      <Field label="Função" htmlFor="cv-prof"><Select id="cv-prof" value={f.profile} onChange={(e) => set('profile', Number(e.target.value))}>{profiles.map((p) => <option key={p} value={p}>{p} · {PROFILES[p].name}</option>)}</Select></Field>
      <Field label="Instituição" htmlFor="cv-inst"><Select id="cv-inst" value={f.institutionId} onChange={(e) => set('institutionId', e.target.value)}>{c.db.institutions.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select></Field>
      {f.profile === 2 && <Field label="Setor" htmlFor="cv-sector"><Select id="cv-sector" value={f.sectorId} onChange={(e) => set('sectorId', e.target.value)}>{c.db.sectors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>}
      {(f.profile === 8 || f.profile === 9) && <Field label="Cargo na instituição" htmlFor="cv-role" optional><Input id="cv-role" value={f.role} onChange={(e) => set('role', e.target.value)} placeholder="Ex.: Presidente" /></Field>}
    </Sheet>
  )
}

// ---------------- Ficha da pessoa ----------------

export function PessoaView({ id }: { id: string }) {
  const c = useCtx()
  const go = useGo()
  const s = useApp()
  const p = c.db.people.find((x) => x.id === id)
  const [action, setAction] = useState<null | { kind: 'status'; to: Situacao } | { kind: 'vinc'; vid: string; to: Situacao } | { kind: 'doc'; docId: string; to: 'aprovado' | 'rejeitado' } | { kind: 'revoke'; gid: string }>(null)
  const [grantOpen, setGrantOpen] = useState(false)
  const [dupOpen, setDupOpen] = useState(false)
  const [g, setG] = useState({ profile: 2 as ProfileId, inst: 'i_cblp', sector: 's_atend' })
  if (!p || !canViewPerson(c, p.id) || !(isStaff(c) || has(c, 8, 9))) return <NoAccess title="Cadastro" />
  const review = canReviewRegistrations(c)
  const scope = scopeInstitutionIds(c)
  const canManageV = (instId: string) => review || (scope !== 'all' && scope.includes(instId) && c.db.representations.some((r) => r.personId === c.userId && r.powers.includes('gerir_vinculos')))
  const grants = allGrants(c.db, p.id)
  const vincs = c.db.vinculos.filter((v) => v.personId === p.id)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'pessoa' && d.ownerId === p.id)
  const dup = c.db.people.find((o) => o.id !== p.id && (similarity(o.name, p.name) >= 0.66 || (o.birth === p.birth && o.phone === p.phone)))
  const guardians = c.db.guardianships.filter((x) => x.subjectId === p.id && x.kind === 'responsavel')
  const minor = age(p.birth) < 18

  const statusActions: { to: Situacao; label: string; tone?: 'danger' }[] = p.status === 'ativo' ? [{ to: 'suspenso', label: 'Suspender', tone: 'danger' }, { to: 'inativo', label: 'Inativar', tone: 'danger' }]
    : p.status === 'suspenso' || p.status === 'inativo' ? [{ to: 'ativo', label: 'Reativar' }]
    : [{ to: 'ativo', label: 'Aprovar cadastro' }, { to: 'complementacao', label: 'Pedir complemento' }, { to: 'rejeitado', label: 'Rejeitar', tone: 'danger' }]

  return (
    <Screen title={p.name} back eyebrow={p.cblpId}
      footer={review && statusActions.length ? <div className="flex gap-2">{statusActions.map((a, i) => <Button key={a.to} full variant={a.tone === 'danger' ? 'secondary' : i === 0 ? 'primary' : 'secondary'} className={a.tone === 'danger' ? '!text-danger' : ''} onClick={() => setAction({ kind: 'status', to: a.to })}>{a.label}</Button>)}</div> : undefined}>
      <div className="flex items-center gap-3">
        <Avatar name={p.name} hue={p.avatarHue} size={56} />
        <div className="min-w-0 flex-1"><SituacaoPill s={p.status} /><div className="mt-1 flex flex-wrap gap-1">{profilesOf(c.db, p.id).map((x) => <ProfileTag key={x} p={x} />)}</div></div>
      </div>
      {dup && (
        <Banner tone="warn" title="Possível duplicidade" action={<Button size="sm" variant="secondary" onClick={() => setDupOpen(true)}>Comparar cadastros</Button>}>
          Parecido com {dup.name} ({dup.cblpId}, {SITUACAO[dup.status].label.toLowerCase()}). Cadastros nunca são unidos automaticamente.
        </Banner>
      )}
      {minor && <Banner tone={guardians.length ? 'info' : 'warn'} title={`Menor de idade · ${age(p.birth)} anos`}>{guardians.length ? `Responsável: ${guardians.map((x) => `${personName(x.holderId)} (${x.relation})`).join(', ')}` : 'Sem responsável identificado. A ativação exige a autorização do responsável.'}</Banner>}

      <Section title="Dados">
        <KV items={[['Nascimento', `${date(p.birth)} · ${age(p.birth)} anos`], ['CPF', maskCpf(p.cpf)], ['Município', `${p.city || '—'}/${p.uf}`], ['Contato', isStaff(c) ? `${p.email} · ${p.phone || '—'}` : 'Restrito à CBLP'], ['Conta criada', date(p.createdAt)], ['Consentimento LGPD', p.lgpdConsentAt ? date(p.lgpdConsentAt) : 'Pendente']]} />
      </Section>

      <Section title="Funções" action={canGrantRoles(c) ? <Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => setGrantOpen(true)}>Conceder</Button> : undefined} hint={canGrantRoles(c) ? 'Perfis 1 e 2 só são concedidos pela gestão.' : undefined}>
        <List>{grants.length ? grants.map((x) => (
          <Row key={x.id} leading={<span className="grid size-9 place-items-center rounded-xl bg-primary-soft font-display text-[17px] font-bold text-primary">{x.profile}</span>}
            title={PROFILES[x.profile].name} subtitle={[instName(x.institutionId), x.sectorId && c.db.sectors.find((k) => k.id === x.sectorId)?.name, `desde ${date(x.start)}`].filter(Boolean).join(' · ')}
            trailing={<div className="flex flex-col items-end gap-1"><SituacaoPill s={x.status} />{canGrantRoles(c) && x.status === 'ativo' && x.personId !== c.userId && <button className="text-[12.5px] font-semibold text-danger" onClick={() => setAction({ kind: 'revoke', gid: x.id })}>Revogar</button>}</div>} />
        )) : <Row title="Sem funções principais" subtitle="Conta de responsável legal" />}</List>
      </Section>

      <Section title="Vínculos" hint="Transferências encerram o vínculo anterior e revogam o acesso do treinador antigo.">
        {vincs.map((v) => (
          <VinculoCard key={v.id} v={v} actions={canManageV(v.institutionId) ? (
            v.status === 'pendente' || v.status === 'complementacao' ? <>
              <Button size="sm" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'ativo' })}>{v.originVinculoId ? 'Aprovar transferência' : 'Aprovar'}</Button>
              <Button size="sm" variant="secondary" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'complementacao' })}>Pedir complemento</Button>
              <Button size="sm" variant="secondary" className="!text-danger" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'rejeitado' })}>Rejeitar</Button>
            </> : v.status === 'ativo' ? <Button size="sm" variant="secondary" className="!text-danger" onClick={() => setAction({ kind: 'vinc', vid: v.id, to: 'inativo' })}>Encerrar vínculo</Button> : undefined
          ) : undefined} />
        ))}
        {!vincs.length && <Empty icon={<ArrowRightLeft />} title="Sem vínculos" />}
      </Section>

      <Section title="Documentos">
        <List>{docs.length ? docs.map((d) => canViewDocument(c, d) ? (
          <Row key={d.id} icon={d.restricted ? <Lock size={17} /> : <FileWarning size={17} />} title={d.type} subtitle={d.versions.length ? `${d.versions.at(-1)!.fileName} · v${d.versions.at(-1)!.v} · ${bytes(d.versions.at(-1)!.size)}` : 'Não enviado'}
            meta={<><DocPill s={d.status} />{d.validUntil && <span className="text-[12px] text-muted">até {date(d.validUntil)}</span>}</>}
            trailing={review && d.status === 'em_analise' ? <div className="flex gap-1"><button aria-label="Aprovar documento" className="grid size-9 place-items-center rounded-lg bg-ok-soft text-ok" onClick={() => setAction({ kind: 'doc', docId: d.id, to: 'aprovado' })}><CheckCircle2 size={18} /></button><button aria-label="Rejeitar documento" className="grid size-9 place-items-center rounded-lg bg-danger-soft text-danger" onClick={() => setAction({ kind: 'doc', docId: d.id, to: 'rejeitado' })}><XCircle size={18} /></button></div> : undefined} />
        ) : <Row key={d.id} icon={<Lock size={17} />} title={d.type} subtitle="Documento restrito — sem permissão para visualizar" meta={<DocPill s={d.status} />} />) : <Row title="Nenhum documento" />}</List>
      </Section>

      <Section title="Histórico da situação">
        <Timeline items={[...p.statusHistory].reverse().map((h, i) => ({ id: String(i), title: SITUACAO[h.to].label, text: [h.reason, `por ${personName(h.by)}`].filter(Boolean).join(' · '), at: dateTime(h.at) }))} />
      </Section>

      {isStaff(c) && <Button variant="secondary" icon={<Send size={17} />} onClick={() => go({ name: 'nova-demanda', flow: 'gestao', recipientId: p.id })}>Enviar pedido a esta pessoa</Button>}

      <ConfirmSheet open={action?.kind === 'status'} onClose={() => setAction(null)}
        title={action?.kind === 'status' ? ({ ativo: 'Aprovar cadastro?', complementacao: 'Pedir complemento', rejeitado: 'Rejeitar cadastro', suspenso: 'Suspender cadastro', inativo: 'Inativar cadastro', pendente: '' } as Record<Situacao, string>)[action.to] : ''}
        description={action?.kind === 'status' && action.to === 'ativo' ? 'As funções e vínculos pendentes desta pessoa serão ativados. A carteirinha é liberada.' : 'A pessoa é avisada pelo app. A carteirinha reflete a nova situação.'}
        confirmLabel="Confirmar" tone={action?.kind === 'status' && action.to !== 'ativo' && action.to !== 'complementacao' ? 'danger' : 'primary'}
        reason={action?.kind === 'status' && action.to !== 'ativo' ? { label: action.to === 'complementacao' ? 'O que falta' : 'Motivo', required: true, placeholder: action.to === 'complementacao' ? 'Ex.: enviar atestado médico com data legível.' : '' } : { label: 'Observação' }}
        onConfirm={(r) => { if (action?.kind === 'status') { s.setPersonStatus(p.id, action.to, r || undefined); s.toast('Situação atualizada') } }} />
      <ConfirmSheet open={action?.kind === 'vinc'} onClose={() => setAction(null)} title={action?.kind === 'vinc' ? (action.to === 'ativo' ? 'Aprovar vínculo?' : action.to === 'inativo' ? 'Encerrar vínculo?' : action.to === 'rejeitado' ? 'Rejeitar vínculo' : 'Pedir complemento') : ''}
        description={action?.kind === 'vinc' && action.to === 'inativo' ? 'O vínculo vai para o histórico. O treinador perde o acesso aos treinos, inclusive os dados guardados no aparelho.' : undefined}
        confirmLabel="Confirmar" tone={action?.kind === 'vinc' && (action.to === 'inativo' || action.to === 'rejeitado') ? 'danger' : 'primary'}
        reason={action?.kind === 'vinc' && action.to !== 'ativo' ? { label: 'Motivo', required: true } : undefined}
        onConfirm={(r) => { if (action?.kind === 'vinc') { s.setVinculoStatus(action.vid, action.to, r || undefined); s.toast('Vínculo atualizado') } }} />
      <ConfirmSheet open={action?.kind === 'doc'} onClose={() => setAction(null)} title={action?.kind === 'doc' && action.to === 'aprovado' ? 'Aprovar documento?' : 'Rejeitar documento'} confirmLabel="Confirmar" tone={action?.kind === 'doc' && action.to === 'rejeitado' ? 'danger' : 'primary'}
        reason={action?.kind === 'doc' && action.to === 'rejeitado' ? { label: 'O que precisa ser corrigido', required: true, placeholder: 'Ex.: imagem ilegível, documento vencido.' } : { label: 'Observação' }}
        onConfirm={(r) => { if (action?.kind === 'doc') { s.reviewDocument(action.docId, action.to, r || undefined); s.toast(action.to === 'aprovado' ? 'Documento aprovado' : 'Documento rejeitado') } }} />
      <ConfirmSheet open={action?.kind === 'revoke'} onClose={() => setAction(null)} title="Revogar função?" description="O acesso correspondente é encerrado imediatamente. O histórico é mantido." confirmLabel="Revogar" tone="danger" reason={{ label: 'Motivo', required: true }}
        onConfirm={(r) => { if (action?.kind === 'revoke') { s.setGrantStatus(action.gid, 'inativo', r); s.toast('Função revogada') } }} />

      <Sheet open={grantOpen} onClose={() => setGrantOpen(false)} title="Conceder função" description="A concessão fica registrada com seu nome. Contas administrativas exigem verificação em duas etapas."
        footer={<Button full onClick={() => { s.grantRole(p.id, g.profile, g.inst, g.profile === 2 ? g.sector : undefined); setGrantOpen(false); s.toast('Função concedida') }}>Conceder</Button>}>
        <Field label="Perfil" htmlFor="gr-prof"><Select id="gr-prof" value={g.profile} onChange={(e) => setG({ ...g, profile: Number(e.target.value) as ProfileId })}>{Object.entries(PROFILES).map(([k, v]) => <option key={k} value={k}>{k} · {v.name}</option>)}</Select></Field>
        <Field label="Instituição" htmlFor="gr-inst"><Select id="gr-inst" value={g.inst} onChange={(e) => setG({ ...g, inst: e.target.value })}>{c.db.institutions.map((i) => <option key={i.id} value={i.id}>{i.shortName}</option>)}</Select></Field>
        {g.profile === 2 && <Field label="Setor" htmlFor="gr-sector"><Select id="gr-sector" value={g.sector} onChange={(e) => setG({ ...g, sector: e.target.value })}>{c.db.sectors.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>}
      </Sheet>

      <Sheet open={dupOpen} onClose={() => setDupOpen(false)} title="Comparar cadastros" description="Confira os dados lado a lado. A decisão é registrada; nenhum dado é apagado.">
        {dup && (
          <>
            <div className="grid grid-cols-2 gap-2 text-[13px]">
              {[p, dup].map((x) => (
                <div key={x.id} className="rounded-xl border border-line p-3">
                  <div className="font-semibold leading-snug">{x.name}</div><div className="font-mono text-[11.5px] text-muted">{x.cblpId}</div>
                  <dl className="mt-2 space-y-1.5">{[['Nascimento', date(x.birth)], ['Celular', x.phone || '—'], ['E-mail', x.email], ['Município', `${x.city}/${x.uf}`], ['Situação', SITUACAO[x.status].label], ['Criado', date(x.createdAt)]].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className={cx('font-medium [overflow-wrap:anywhere]', k !== 'Situação' && k !== 'Criado' && k !== 'E-mail' && (x === p ? dup : p)[k === 'Nascimento' ? 'birth' : k === 'Celular' ? 'phone' : 'city'] === (x as Person)[k === 'Nascimento' ? 'birth' : k === 'Celular' ? 'phone' : 'city'] && 'text-warn')}>{v}</dd></div>)}</dl>
                </div>
              ))}
            </div>
            <p className="text-[12.5px] text-muted">Campos em destaque são iguais nos dois cadastros.</p>
            <Button full onClick={() => { s.setPersonStatus(p.id, 'rejeitado', `Duplicidade confirmada com ${dup.cblpId}; reativar o cadastro original`); s.setPersonStatus(dup.id, 'pendente', `Reativação solicitada a partir do novo cadastro ${p.cblpId}`); setDupOpen(false); s.toast('Duplicidade registrada: cadastro original enviado para reativação') }}>É a mesma pessoa: reativar o cadastro original</Button>
            <Button full variant="secondary" onClick={() => { s.log('Marcou como não duplicado', p.name, `Comparado com ${dup.cblpId}`); setDupOpen(false); s.toast('Registrado: não é duplicidade') }}>Não é a mesma pessoa</Button>
          </>
        )}
      </Sheet>
    </Screen>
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
      <Search value={q} onChange={setQ} placeholder="Buscar instituição ou município" />
      <Chips value={type} onChange={setType} options={[{ value: 'todas', label: 'Todas' }, ...(['federacao', 'clube', 'associacao', 'nucleo'] as const).map((t) => ({ value: t, label: INSTITUTION_TYPE[t], count: c.db.institutions.filter((i) => i.type === t && (scope === 'all' || scope.includes(i.id))).length }))]} />
      <List>{list.map((i) => {
        const left = i.affiliation ? daysUntil(i.affiliation.validUntil) : null
        return <Row key={i.id} icon={<Building2 size={18} />} title={i.shortName} subtitle={`${INSTITUTION_TYPE[i.type]} · ${i.city}/${i.uf}${i.parentId ? ' · ' + instName(i.parentId) : ''}`} onClick={() => go({ name: 'instituicao', id: i.id })}
          meta={<><SituacaoPill s={i.status} />{left != null && left <= 30 && <Pill tone="warn">Filiação vence em {left} dias</Pill>}<span className="text-[12px] text-muted tnum">{c.db.vinculos.filter((v) => v.institutionId === i.id && v.status === 'ativo').length} vínculos</span></>} />
      })}</List>
    </Screen>
  )
}

export function InstituicaoView({ id }: { id: string }) {
  const c = useCtx()
  const go = useGo()
  const [open, setOpen] = useState<string | null>(null)
  const review = useApp((s) => s.reviewDocument)
  const toast = useApp((s) => s.toast)
  const [instAction, setInstAction] = useState<null | 'ativo' | 'suspenso'>(null)
  const scope = scopeInstitutionIds(c)
  const i = c.db.institutions.find((x) => x.id === id)
  if (!i || (scope !== 'all' && !scope.includes(id))) return <NoAccess title="Instituição" />
  const vincs = c.db.vinculos.filter((v) => v.institutionId === id)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'instituicao' && d.ownerId === id)
  const reps = c.db.representations.filter((r) => r.institutionId === id)
  const kids = c.db.institutions.filter((x) => x.parentId === id)
  const byKind = Object.entries(KIND_LABEL).map(([k, l]) => [l, vincs.filter((v) => v.kind === k && v.status === 'ativo').length] as const).filter(([, n]) => n > 0)
  return (
    <Screen title={i.shortName} back eyebrow={INSTITUTION_TYPE[i.type]} subtitle={i.name}
      footer={canReviewRegistrations(c) && i.type !== 'confederacao' ? (i.status === 'ativo'
        ? <Button full variant="secondary" className="!text-danger" onClick={() => setInstAction('suspenso')}>Suspender instituição</Button>
        : <Button full onClick={() => setInstAction('ativo')}>{i.status === 'pendente' ? 'Aprovar filiação' : 'Reativar instituição'}</Button>) : undefined}>
      <ConfirmSheet open={!!instAction} onClose={() => setInstAction(null)} title={instAction === 'ativo' ? 'Aprovar instituição?' : 'Suspender instituição?'} description={instAction === 'ativo' ? 'A instituição passa a aparecer no cadastro e pode receber vínculos.' : 'Novos vínculos ficam bloqueados. O histórico é mantido.'} confirmLabel="Confirmar" tone={instAction === 'ativo' ? 'primary' : 'danger'} reason={instAction === 'ativo' ? undefined : { label: 'Motivo', required: true }} onConfirm={(r) => { if (instAction) { useApp.getState().setInstitutionStatus(i.id, instAction, r || undefined); toast('Situação atualizada') } }} />
      <KV items={[['Situação', <SituacaoPill key="s" s={i.status} />], ['CNPJ', i.cnpj ?? 'Não se aplica'], ['Sede', `${i.address ?? i.city}/${i.uf}`], ['Filiada a', i.parentId ? instName(i.parentId) : '—'], ['Filiação', i.affiliation ? `${SITUACAO[i.affiliation.status].label} até ${date(i.affiliation.validUntil)}` : '—'], ['Contato', i.email ?? '—']]} />
      <Section title="Vínculos ativos">
        <div className="flex flex-wrap gap-2">{byKind.length ? byKind.map(([l, n]) => <span key={l} className="rounded-xl border border-line bg-surface px-3 py-2 text-[13px]"><b className="font-display text-[18px] tnum">{n}</b> {l}</span>) : <span className="text-[13px] text-muted">Nenhum</span>}</div>
        <List>{vincs.slice(0, 12).map((v) => <Row key={v.id} leading={<PersonAvatar id={v.personId} size={34} />} title={personName(v.personId)} subtitle={`${KIND_LABEL[v.kind]}${v.category ? ' · ' + v.category : ''}`} trailing={<SituacaoPill s={v.status} />} onClick={canViewPerson(c, v.personId) ? () => go({ name: 'pessoa', id: v.personId }) : undefined} />)}</List>
      </Section>
      {kids.length > 0 && <Section title="Entidades filiadas"><List>{kids.map((k) => <Row key={k.id} icon={<Building2 size={18} />} title={k.shortName} subtitle={`${INSTITUTION_TYPE[k.type]} · ${k.city}/${k.uf}`} onClick={() => go({ name: 'instituicao', id: k.id })} />)}</List></Section>}
      <Section title="Representantes"><List>{reps.length ? reps.map((r) => <Row key={r.id} leading={<PersonAvatar id={r.personId} size={34} />} title={personName(r.personId)} subtitle={`${r.role} · desde ${date(r.start)}`} trailing={<SituacaoPill s={r.status} />} />) : <Row title="Nenhum representante identificado" />}</List></Section>
      <Section title="Documentos">
        <List>{docs.length ? docs.map((d) => <DocRow key={d.id} d={d} onOpen={() => setOpen(d.id)} />) : <Row title="Nenhum documento" />}</List>
      </Section>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={docs.find((d) => d.id === open)?.type ?? ''}>
        {(() => { const d = docs.find((x) => x.id === open); if (!d) return null; return <>
          <div className="flex items-center gap-2"><DocPill s={d.status} /><span className="text-[13px] text-muted">{d.versions.at(-1)?.fileName}</span></div>
          <List>{[...d.versions].reverse().map((v) => <Row key={v.v} title={`Versão ${v.v} · ${v.fileName}`} subtitle={`${bytes(v.size)} · ${dateTime(v.at)} · ${personName(v.by)}`} />)}</List>
          {canReviewRegistrations(c) && d.status === 'em_analise' && <div className="flex gap-2"><Button full onClick={() => { review(d.id, 'aprovado'); setOpen(null); toast('Documento aprovado') }}>Aprovar</Button><Button full variant="secondary" className="!text-danger" onClick={() => { review(d.id, 'rejeitado', 'Reenviar documento completo e legível'); setOpen(null); toast('Documento rejeitado') }}>Rejeitar</Button></div>}
        </> })()}
      </Sheet>
    </Screen>
  )
}

// ---------------- Importação em lote ----------------

const SAMPLE_CSV = `nome;nascimento;email;categoria;responsavel
Gabriel Rocha Lima;2003-02-11;gabriel.rocha@email.com;73 kg;
Isabela Martins;2009-06-30;isa.martins@email.com;45 kg;Patrícia Martins
Thiago Pires;2001-12-05;;81 kg;
Camila Souza Reis;2004-04-11;camila.sr@email.com;55 kg;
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
    <Screen title="Importação em lote" back subtitle="Inclua participantes por planilha. Nada é gravado antes da sua confirmação."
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
        <Field label="Ou cole o conteúdo" htmlFor="imp-text"><Textarea id="imp-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-40 font-mono text-[12.5px]" placeholder={'nome;nascimento;email;categoria\nMaria Silva;2002-05-10;maria@email.com;59 kg'} /></Field>
        <Banner tone="info" title="Regras da importação">A importação nunca ativa funções privilegiadas nem representações. Os cadastros entram como pendentes de análise. Menores de idade exigem a confirmação do responsável.</Banner>
        {c.db.imports.length > 0 && <Section title="Importações anteriores"><List>{c.db.imports.filter((r) => scope === 'all' || scope.includes(r.institutionId)).map((r) => <Row key={r.id} icon={<Upload size={17} />} title={r.fileName} subtitle={`${instName(r.institutionId)} · ${dateTime(r.at)} · ${personName(r.by)}`} meta={<><Pill tone="ok">{r.accepted} aceitos</Pill><Pill tone="warn">{r.review} revisão</Pill><Pill tone="danger">{r.rejected} rejeitados</Pill></>} />)}</List></Section>}
      </>)}
      {(step === 'previa' || step === 'relatorio') && (<>
        {step === 'relatorio' && <Banner tone="ok" title="Relatório da importação">{counts.aceito} aceitos e {counts.revisao} em revisão entraram como pendentes de análise. {counts.rejeitado} linha(s) rejeitada(s) não foram gravadas. A equipe de Registro foi avisada.</Banner>}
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
      {list.length ? list.map((x) => (
        <Card key={x.id} onClick={() => setOpen(x.id)}>
          <div className="text-[12px] text-muted">{instName(x.institutionId)} · {dateTime(x.at)} · {x.channels.map((ch) => (ch === 'app' ? 'App' : 'E-mail')).join(' + ')}</div>
          <div className="mt-0.5 font-semibold leading-snug">{x.title}</div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
            {[['Enviados', x.recipients.length], ['Entregues', x.delivered.length], ['Lidos', `${pct(x.read.length, x.recipients.length)}%`]].map(([k, v]) => <div key={k} className="rounded-lg bg-surface-2 py-1.5"><div className="font-display text-[19px] font-bold tnum">{v}</div><div className="text-muted">{k}</div></div>)}
          </div>
        </Card>
      )) : <Empty icon={<Megaphone />} title="Nenhum comunicado enviado" />}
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
    <Screen title="Novo comunicado" back footer={<Button full disabled={!title.trim() || !body.trim() || !recipients.length} icon={<Send size={17} />} onClick={() => { s.sendAnnouncement({ title, body, segment: { profiles, institutionIds: insts.length ? insts : undefined, ufs: ufs.length ? ufs : undefined }, recipients, channels: email ? ['app', 'email'] : ['app'] }); s.toast(`Comunicado enviado a ${recipients.length} pessoa(s)`); back() }}>Enviar para {recipients.length} pessoa(s)</Button>}>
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
  const c = useCtx()
  const [q, setQ] = useState('')
  const scope = scopeInstitutionIds(c)
  if (!isStaff(c) && !has(c, 8, 9)) return <NoAccess title="Auditoria" />
  const list = c.db.audit.filter((a) => (scope === 'all' || (a.actingInstitutionId && scope.includes(a.actingInstitutionId)) || a.actorId === c.userId) && (!q || normalize(`${a.action} ${a.target} ${a.detail} ${personName(a.actorId)}`).includes(normalize(q))))
  return (
    <Screen title="Auditoria" back subtitle="Registro protegido: ninguém edita ou apaga entradas pelo app.">
      <Search value={q} onChange={setQ} placeholder="Buscar ação, pessoa ou alvo" />
      <Timeline items={list.slice(0, 80).map((a) => ({ id: a.id, title: <span><b className="font-semibold">{personName(a.actorId)}</b> · {a.action}</span>, text: [a.target, a.detail, a.actingInstitutionId && `em nome de ${instName(a.actingInstitutionId)}`].filter(Boolean).join(' · '), at: dateTime(a.at), tone: a.action.includes('Revog') || a.action.includes('Invalid') ? 'internal' : 'default' }))} />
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
        <div key={d.label} role="row" className="grid grid-cols-[minmax(0,118px)_1fr_auto] items-center gap-3" title={`${d.label}: ${d.value}${unit}`}>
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
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Solicitações" value={ds.length} sub={`no período`} />
        <Stat label="1ª resposta (mediana)" value={firstResp < 24 ? `${Math.round(firstResp)} h` : `${(firstResp / 24).toFixed(1).replace('.', ',')} d`} sub={`${responded.length} respondidas`} />
        <Stat label="Tempo de atendimento" value={`${handling.toFixed(1).replace('.', ',')} d`} sub="média das concluídas" />
        <Stat label="Conclusões" value={`${pct(closed.length, ds.length)}%`} sub={`${closed.length} de ${ds.length}`} tone="ok" />
      </div>
      <Card>
        <div className="flex items-baseline justify-between"><h2 className="font-display text-[18px] font-semibold">Pendências por setor</h2><span className="text-[12.5px] font-semibold text-danger tnum">{late.length} vencida(s)</span></div>
        <div className="mt-3"><Bars data={[...bySector, ...(noSector ? [{ label: 'Sem setor (triagem)', value: noSector }] : [])]} /></div>
      </Card>
      <Card>
        <h2 className="font-display text-[18px] font-semibold">Cadastros por situação</h2>
        <div className="mt-3"><Bars data={bySit} /></div>
      </Card>
      {byUf.length > 1 && <Card><h2 className="font-display text-[18px] font-semibold">Cadastros por UF</h2><div className="mt-3"><Bars data={byUf} /></div></Card>}
      <p className="text-[12.5px] text-muted">Atualizado em {dateTime(new Date().toISOString())}. {isStaff(c) ? 'Os números consolidados preservam as restrições dos registros de origem.' : 'Acesso individual aos registros somente quando permitido.'}</p>
      <Sheet open={rules} onClose={() => setRules(false)} title="Regras de cálculo">
        <KV items={[['Solicitações', 'Demandas criadas no período, por destinatário individual'], ['1ª resposta', 'Mediana entre a abertura e a primeira mensagem pública da equipe'], ['Atendimento', 'Média entre a abertura e a conclusão'], ['Vencidas', 'Em aberto, com prazo passado e sem suspensão'], ['Conclusões', 'Concluídas ÷ criadas no período']]} />
      </Sheet>
    </Screen>
  )
}

export type { DocumentRec }
export { ShieldCheck, ago }
