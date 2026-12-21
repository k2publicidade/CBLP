import { useState } from 'react'
import { Baby, Building2, ChevronRight, Inbox, MessageCircle, Pencil, Send, ShieldCheck, Trophy, Upload, Users } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { has, ownInstitutions } from '../../data/permissions'
import { INSTITUTION_TYPE, SITUACAO_HINT } from '../../data/labels'
import { PROFILE_FIELDS, institutionDocs, institutionProfile } from '../../data/campos'
import { validCnpj, validPhone, validEmail, validZip } from '../../data/validacao'
import { canConfirmInstitution, docProblems, fieldProblems, type InstitutionData } from '../../domain/cadastro'
import type { Institution } from '../../data/types'
import { useDesktop } from '../../ui/useDesktop'
import { Banner, Button, Card, Empty, KV, List, Pill, Row, Screen, Section, Segmented, Sheet } from '../../ui'
import { PersonAvatar, SituacaoPill, instName, personName } from '../../ui/domain'
import { date, daysUntil, maskCpf } from '../../data/util'
import { DocRow, DocSheet } from './Documentos'
import { KIND_LABEL } from './Vinculos'
import { Etapas, StatusTimeline } from './MeuCadastro'
import { InstitutionFields, ProfileFields, badField } from './campos'

export const POWER: Record<string, string> = { gerir_vinculos: 'Vínculos', enviar_demandas: 'Demandas', ver_indicadores: 'Indicadores', importar_lote: 'Importação', enviar_comunicados: 'Comunicados', ver_cadastro: 'Ver cadastro', ver_treinos: 'Ver treinos', ver_execucoes: 'Ver execuções', abrir_demandas: 'Abrir demandas', assinar_documentos: 'Assinar documentos', ver_saude: 'Dados de saúde' }

export const institutionRows = (i: Institution, reveal = false): [string, React.ReactNode][] => [
  ['Razão social', i.name], ['CNPJ', i.cnpj ?? 'Não informado'], ['Endereço', [i.address, i.zip].filter(Boolean).join(' · ') || 'Não informado'], ['Município', `${i.city}/${i.uf}`], ['Contato', [i.email, i.phone].filter(Boolean).join(' · ') || 'Não informado'],
  ['Filiada a', i.parentId ? `${instName(i.parentId)}${i.linkConfirmed ? '' : ' (aguarda confirmação)'}` : '—'], ...(i.affiliation ? [['Filiação', `até ${date(i.affiliation.validUntil)}`] as [string, string]] : []),
  ...PROFILE_FIELDS[institutionProfile(i)].filter((f) => i.data?.[f.key]).map((f) => [f.label, f.kind === 'date' ? date(i.data![f.key]) : i.data![f.key]] as [string, string]),
  ...(i.legalRep ? [['Representante legal', `${i.legalRep.name} · CPF ${reveal ? i.legalRep.cpf : maskCpf(i.legalRep.cpf)}`], ['Contato do representante', `${i.legalRep.email} · ${i.legalRep.phone}`]] as [string, string][] : []),
]

export function EditarInstituicao({ i, open, onClose }: { i: Institution; /** Cadastro em aberto: libera nome e CNPJ. */ open: boolean; onClose: () => void }) {
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const profile = institutionProfile(i)
  const [v, setV] = useState<Partial<InstitutionData>>({ name: i.name, shortName: i.shortName, type: i.type, cnpj: i.cnpj ?? '', uf: i.uf, city: i.city, zip: i.zip ?? '', address: i.address ?? '', email: i.email ?? '', phone: i.phone ?? '', parentId: i.parentId })
  const [data, setData] = useState<Record<string, string>>({ ...i.data })
  const problems = [(v.name ?? '').length < 5 && 'Razão social', !validCnpj(v.cnpj) && 'CNPJ válido', !validZip(v.zip) && 'CEP', (v.address ?? '').length < 5 && 'Endereço', !validEmail(v.email) && 'E-mail da instituição', !validPhone(v.phone) && 'Telefone', ...fieldProblems(profile, data)].filter(Boolean) as string[]
  const bad = badField(true, problems)
  return (
    <Sheet open onClose={onClose} title="Dados da instituição" description={open ? undefined : 'Razão social, CNPJ e UF só mudam pela Secretaria.'} footer={<Button full onClick={() => {
      const { type: _t, parentId: _p, ...patch } = v
      if (act('updateInstitution', { id: i.id, patch: { ...patch, data } }) !== false) { toast('Dados atualizados'); onClose() }
    }}>Salvar</Button>}>
      <InstitutionFields id="mi" profile={profile} v={v} set={(x) => setV((o) => ({ ...o, ...x }))} bad={bad} />
      <ProfileFields id="mi-pf" profile={profile} data={data} set={setData} bad={bad} />
    </Sheet>
  )
}

export function MinhaInstituicao({ id }: { id?: string }) {
  const c = useCtx()
  const go = useGo()
  const setActing = useApp((s) => s.setActing)
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const insts = ownInstitutions(c.db, c.userId)
  const inst = c.db.institutions.find((i) => i.id === (id ?? c.actingInstitutionId ?? insts[0]?.id))
  const [doc, setDoc] = useState<string | null>(null)
  const pc = useDesktop()
  const [edit, setEdit] = useState(false)
  const [tab, setTab] = useState<'vinculados' | 'cadastro' | 'representantes'>(inst?.status === 'ativo' ? 'vinculados' : 'cadastro')
  if (!inst || (!insts.some((i) => i.id === inst.id) && !has(c, 1, 2))) return <Screen title="Minha instituição" back><Empty icon={<Building2 />} title="Sem representação" text="Somente representantes identificados acessam a área da instituição." /></Screen>
  const rep = c.db.representations.find((r) => r.personId === c.userId && r.institutionId === inst.id && r.status !== 'inativo')
  const activeRep = rep?.status === 'ativo'
  const vincs = c.db.vinculos.filter((v) => v.institutionId === inst.id)
  const children = c.db.institutions.filter((i) => i.parentId === inst.id && i.status !== 'inativo')
  const docs = c.db.documents.filter((d) => d.ownerKind === 'instituicao' && d.ownerId === inst.id)
  const reps = c.db.representations.filter((r) => r.institutionId === inst.id)
  const left = inst.affiliation ? daysUntil(inst.affiliation.validUntil) : null
  const waiting = [
    ...vincs.filter((v) => v.status === 'pendente').map((v) => ({ id: v.id, title: personName(v.personId), sub: `${KIND_LABEL[v.kind]} · pediu em ${date(v.requestedAt ?? v.start)}`, person: v.personId, go: () => go({ name: 'pessoa', id: v.personId }) })),
    ...children.filter((i) => !i.linkConfirmed && canConfirmInstitution(c, i.id)).map((i) => ({ id: i.id, title: i.shortName, sub: `${INSTITUTION_TYPE[i.type]} · ${i.city}/${i.uf}`, person: undefined, go: () => go({ name: 'instituicao', id: i.id }) })),
  ]
  const missing = docProblems(c.db, inst.id, institutionDocs(institutionProfile(inst)), true)
  // No computador, confirmações e atalhos ficam na coluna da direita; no telefone, antes das abas.
  const side = (<>
      {waiting.length > 0 && activeRep && <Section title="Aguardam sua confirmação" hint="Confirme só quem de fato faz parte da instituição. Depois disso a Secretaria confere os documentos."><List>{waiting.map((w) => <Row key={w.id} leading={w.person ? <PersonAvatar id={w.person} size={36} /> : <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-primary"><Building2 size={18} /></span>} title={w.title} subtitle={w.sub} onClick={w.go} />)}</List></Section>}
      {activeRep && (
        <Card>
          <div className="flex items-center gap-3">
            <ShieldCheck size={20} className="shrink-0 text-primary" />
            <div className="min-w-0 flex-1 text-[14px]"><b>{c.actingInstitutionId === inst.id ? 'Você está atuando em nome desta instituição' : 'Você atua em nome próprio'}</b><div className="text-[12.5px] text-muted">{rep.role} · cada ação registra o contexto escolhido</div></div>
          </div>
          <Button className="mt-3" full variant={c.actingInstitutionId === inst.id ? 'secondary' : 'primary'} onClick={() => { const next = c.actingInstitutionId === inst.id ? undefined : inst.id; setActing(next); toast(next ? `Atuando em nome de ${inst.shortName}` : 'Atuando em nome próprio', 'info') }}>{c.actingInstitutionId === inst.id ? 'Voltar a atuar em nome próprio' : `Atuar em nome de ${inst.shortName}`}</Button>
        </Card>
      )}
      {left != null && left <= 30 && <Banner tone="warn" title={left < 0 ? 'A filiação venceu' : `A filiação vence em ${left} dias`} action={<Button size="sm" onClick={() => go({ name: 'nova-demanda' })}>Solicitar renovação</Button>}>Envie a documentação para manter os vínculos ativos.</Banner>}
      {activeRep && <List>
        <Row icon={<Inbox size={18} />} title="Demandas da instituição" subtitle="Solicitações enviadas em nome da instituição" onClick={() => { setActing(inst.id); go({ name: 'demandas' }) }} />
        <Row icon={<Trophy size={18} />} title="Competições" subtitle="Inscrição de atletas e resultados" onClick={() => go({ name: 'competicoes' })} />
        <Row icon={<MessageCircle size={18} />} title="Mensagens" subtitle={inst.type === 'federacao' ? 'CBLP, entidades, treinadores, atletas e árbitros' : 'Federação, Setor Técnico, treinadores e atletas'} onClick={() => go({ name: 'mensagens' })} />
        {rep.powers.includes('importar_lote') && <Row icon={<Upload size={18} />} title="Incluir participantes em lote" subtitle="Planilha com prévia e relatório" onClick={() => go({ name: 'importacao' })} />}
      </List>}
  </>)
  return (
    <Screen title={inst.shortName} back eyebrow={INSTITUTION_TYPE[inst.type]} subtitle={inst.name} aside={pc && activeRep ? side : undefined}
      footer={inst.status === 'complementacao' && rep ? <Button full icon={<Send size={17} />} disabled={missing.length > 0} onClick={() => { if (act('resubmit', { kind: 'instituicao', id: inst.id }) !== false) toast('Cadastro reenviado para análise') }}>Reenviar para análise</Button> : undefined}>
      <Card>
        <div className="flex flex-wrap items-center gap-2"><SituacaoPill s={inst.status} />{inst.affiliation && <Pill tone={left! <= 30 ? 'warn' : 'neutral'}>Filiação até {date(inst.affiliation.validUntil)}</Pill>}</div>
        {inst.status !== 'ativo' ? (<>
          <p className="mt-2 text-[13px] leading-snug text-muted">{SITUACAO_HINT[inst.status]}</p>
          {['pendente', 'em_analise', 'complementacao'].includes(inst.status) && <div className="mt-4"><Etapas status={inst.status} linked={!!inst.linkConfirmed} /></div>}
        </>) : (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[['Ativos', vincs.filter((v) => v.status === 'ativo').length], ['Aguardam', waiting.length], [inst.type === 'federacao' ? 'Entidades' : 'Histórico', inst.type === 'federacao' ? children.length : vincs.filter((v) => v.status === 'inativo').length]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-surface-2 py-2"><div className="font-display text-[24px] font-bold tnum">{v}</div><div className="text-[12px] text-muted">{k}</div></div>
            ))}
          </div>
        )}
      </Card>
      {inst.status === 'complementacao' && <Banner tone="warn" title="O que corrigir"><span className="block font-medium text-ink">{inst.history?.at(-1)?.reason}</span>{missing.length ? <span className="mt-1 block">Falta enviar: {missing.map((d) => d.type).join(', ')}.</span> : <span className="mt-1 block">Confira os dados e reenvie para análise.</span>}</Banner>}
      {!(pc && activeRep) && side}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'vinculados', label: 'Vinculados' }, { value: 'cadastro', label: 'Cadastro' }, { value: 'representantes', label: 'Representantes' }]} />
      {tab === 'vinculados' && (<>
        <p className="text-[12.5px] text-muted">A instituição vê os vínculos e a situação de cada participante. Documentos, dados de saúde e treinos não aparecem aqui.</p>
        <List>{vincs.length ? vincs.map((v) => <Row key={v.id} leading={<PersonAvatar id={v.personId} size={36} />} title={personName(v.personId)} subtitle={KIND_LABEL[v.kind]} trailing={<SituacaoPill s={v.status} />} onClick={() => go({ name: 'pessoa', id: v.personId })} chevron={false} />) : <Row title="Nenhum vínculo" />}</List>
        {children.length > 0 && <Section title="Entidades filiadas"><List>{children.map((i) => <Row key={i.id} icon={<Building2 size={18} />} title={i.shortName} subtitle={`${INSTITUTION_TYPE[i.type]} · ${i.city}/${i.uf}`} onClick={() => go({ name: 'instituicao', id: i.id })} trailing={<SituacaoPill s={i.status} />} />)}</List></Section>}
      </>)}
      {tab === 'cadastro' && (<>
        <Section title="Dados" action={rep ? <Button variant="ghost" size="sm" icon={<Pencil size={15} />} onClick={() => setEdit(true)}>Editar</Button> : undefined}><KV items={institutionRows(inst)} /></Section>
        <Section title="Documentos"><List>{docs.length ? docs.map((d) => <DocRow key={d.id} d={d} onOpen={() => setDoc(d.id)} />) : <Row title="Nenhum documento" />}</List></Section>
        {(inst.history?.length ?? 0) > 0 && <Section title="Histórico da situação"><StatusTimeline p={{ history: inst.history }} /></Section>}
      </>)}
      {tab === 'representantes' && <List>{reps.map((r) => <Row key={r.id} leading={<PersonAvatar id={r.personId} size={36} />} title={personName(r.personId)} subtitle={`${r.role} · desde ${date(r.start)}`} meta={r.powers.map((p) => <Pill key={p}>{POWER[p] ?? p}</Pill>)} />)}</List>}
      <DocSheet doc={docs.find((d) => d.id === doc) ?? null} onClose={() => setDoc(null)} />
      {edit && <EditarInstituicao i={inst} open={inst.status === 'pendente' || inst.status === 'complementacao'} onClose={() => setEdit(false)} />}
    </Screen>
  )
}

// ---------------- Representação ----------------

export function Representacao() {
  const c = useCtx()
  const go = useGo()
  const asHolder = c.db.guardianships.filter((g) => g.holderId === c.userId)
  const asSubject = c.db.guardianships.filter((g) => g.subjectId === c.userId)
  const reps = c.db.representations.filter((r) => r.personId === c.userId)
  const block = (g: typeof asHolder[number], other: string) => (
    <Card key={g.id}>
      <div className="flex items-center gap-3">
        <PersonAvatar id={other} size={42} />
        <div className="min-w-0 flex-1"><div className="font-semibold">{personName(other)}</div><div className="text-[13px] text-muted">{g.relation}</div></div>
        <SituacaoPill s={g.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">{g.powers.map((p) => <Pill key={p} tone="primary">{POWER[p] ?? p}</Pill>)}</div>
      <div className="mt-2 text-[12.5px] text-muted">Vigência: {date(g.start)} → {g.end ? date(g.end) : 'indeterminada'}</div>
    </Card>
  )
  return (
    <Screen title="Representação" back layout="narrow" subtitle="Responsáveis e comissão técnica são relações com poderes e vigência definidos. Senhas nunca são compartilhadas.">
      {asHolder.length > 0 && <Section title="Pessoas que você representa ou acompanha">{asHolder.map((g) => block(g, g.subjectId))}</Section>}
      {asHolder.some((g) => g.kind === 'responsavel') && <Button variant="secondary" onClick={() => go({ name: 'documentos' })} icon={<Baby size={17} />}>Documentos de quem você representa</Button>}
      {asSubject.length > 0 && <Section title="Quem pode ver seus dados" hint="Revogar um vínculo encerra o acesso, inclusive dados guardados no aparelho.">{asSubject.map((g) => block(g, g.holderId))}</Section>}
      {reps.length > 0 && <Section title="Instituições">{reps.map((r) => <Card key={r.id} onClick={() => go({ name: 'minha-instituicao', id: r.institutionId })}><div className="flex items-center gap-3"><Building2 size={20} className="text-primary" /><div className="min-w-0 flex-1"><div className="font-semibold">{instName(r.institutionId)}</div><div className="text-[13px] text-muted">{r.role}</div></div><ChevronRight size={18} className="text-muted" /></div></Card>)}</Section>}
      {!asHolder.length && !asSubject.length && !reps.length && <Empty icon={<Users />} title="Nenhuma representação" text="Quando houver responsável legal, comissão técnica ou representação institucional, aparece aqui." />}
    </Screen>
  )
}

