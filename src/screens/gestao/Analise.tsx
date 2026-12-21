// Conferência do cadastro pela Secretaria: itens obrigatórios, documentos e decisão com autor, data e motivo.
import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx } from '../../nav'
import { canReviewInstitution, canReviewPerson, isSecretaria } from '../../data/permissions'
import { INSTITUTION_CHECKLIST, personChecklist } from '../../data/campos'
import { approvalBlockers, linkConfirmed, mainGrant, type ReviewRef } from '../../domain/cadastro'
import type { DocumentRec, Situacao } from '../../data/types'
import { Banner, Button, Card, Checkbox, ConfirmSheet, List, Row, Section, Sheet } from '../../ui'
import { DocPill, personName } from '../../ui/domain'
import { date, dateTime } from '../../data/util'
import { DocRow, DocVersions } from '../cadastro/Documentos'
import { Etapas } from '../cadastro/MeuCadastro'

const useRef_ = (r: ReviewRef) => {
  const c = useCtx()
  const p = r.kind === 'pessoa' ? c.db.people.find((x) => x.id === r.id) : undefined
  const i = r.kind === 'instituicao' ? c.db.institutions.find((x) => x.id === r.id) : undefined
  const status = (p ?? i)?.status as Situacao
  const linked = p ? linkConfirmed(c.db, r.id) : !!i?.linkConfirmed
  const reviewer = r.kind === 'pessoa' ? canReviewPerson(c, r.id) : canReviewInstitution(c, r.id)
  return { c, p, i, status, linked, reviewer }
}

/** Etapas, conferência item a item e o que ainda impede a aprovação. */
export function PainelAnalise(r: ReviewRef) {
  const { c, p, i, status, linked, reviewer } = useRef_(r)
  const act = useApp((s) => s.act)
  const grant = p && mainGrant(c.db, p.id)
  const rep = !!grant && grant.profile >= 8 && grant.status !== 'ativo'
  // Ao abrir um cadastro pronto, a Secretaria já o coloca em análise. O Gestor usa o botão.
  const auto = reviewer && isSecretaria(c) && status === 'pendente' && linked && !rep
  useEffect(() => { if (auto) act('openReview', { kind: r.kind, id: r.id }) }, [auto, r.id])
  if (!['pendente', 'em_analise', 'complementacao'].includes(status)) return null
  const items = p ? personChecklist(p, grant?.profile) : INSTITUTION_CHECKLIST
  const checked = (p ?? i)?.checklist ?? {}
  const blockers = approvalBlockers(c.db, r).filter((x) => !x.startsWith('Conferência:'))
  const last = p?.statusHistory.at(-1) ?? i?.history?.at(-1)
  return (
    <Section title="Análise do cadastro">
      <Card><Etapas status={status} linked={linked} needsLink={!!i || (!!grant && grant.profile >= 3 && grant.profile !== 7)} /></Card>
      {status === 'pendente' && !linked && !rep && <Banner tone="info" title="Aguarda a confirmação do vínculo">{i ? (i.type === 'federacao' ? 'A CBLP confirma a federação nesta tela.' : 'A federação confirma a entidade.') : 'A entidade ou a federação confirma. Depois disso a Secretaria confere os documentos.'}</Banner>}
      {status === 'complementacao' && <Banner tone="warn" title={`Exigência de ${date(last?.at)}`}>{last?.reason ?? 'Aguarda correção.'}</Banner>}
      {reviewer && status === 'em_analise' && (<>
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-2 font-display text-[17px] font-semibold"><ClipboardCheck size={19} className="text-primary" />Conferência</div>
          {items.map((x) => <Checkbox key={x.key} id={`ck-${x.key}`} checked={!!checked[x.key]} onChange={(ok) => { act('checkItem', { ...r, key: x.key, ok }) }} label={x.label} />)}
        </Card>
        {blockers.length > 0 && <Banner tone="warn" title="Ainda impede a aprovação"><ul className="list-disc space-y-0.5 pl-4">{blockers.map((b) => <li key={b}>{b}</li>)}</ul></Banner>}
      </>)}
    </Section>
  )
}

const TITLE: Partial<Record<Situacao, string>> = { ativo: 'Aprovar cadastro?', complementacao: 'Devolver com exigência', suspenso: 'Suspender cadastro', inativo: 'Encerrar cadastro' }

/** Botões de decisão no rodapé da ficha. */
export function DecisaoAnalise(r: ReviewRef) {
  const { c, p, status, linked, reviewer } = useRef_(r)
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [to, setTo] = useState<Situacao | null>(null)
  const [more, setMore] = useState(false)
  if (!reviewer) return null
  const grant = p && mainGrant(c.db, p.id)
  if (grant && grant.profile >= 8 && ['pendente', 'em_analise', 'complementacao'].includes(status)) return null
  const blockers = approvalBlockers(c.db, r)
  const back = status === 'suspenso' || status === 'inativo'
  const rest: Situacao[] = status === 'ativo' ? ['complementacao', 'suspenso', 'inativo'] : status === 'suspenso' ? ['inativo'] : status === 'inativo' ? [] : status === 'vencido' ? ['complementacao', 'suspenso', 'inativo'] : ['suspenso', 'inativo']
  const name: Partial<Record<Situacao, string>> = { complementacao: 'Devolver com exigência', suspenso: 'Suspender', inativo: 'Encerrar' }
  return (<>
    <div className="flex gap-2">
      {status === 'pendente' && <Button full disabled={!linked} onClick={() => { if (act('openReview', { kind: r.kind, id: r.id }) !== false) toast('Cadastro em análise') }}>Abrir para análise</Button>}
      {status === 'em_analise' && <Button full disabled={blockers.length > 0} onClick={() => setTo('ativo')}>Aprovar cadastro</Button>}
      {(status === 'em_analise' || status === 'pendente') && <Button full variant="secondary" onClick={() => setTo('complementacao')}>Exigência</Button>}
      {back && <Button full onClick={() => setTo('ativo')}>Reativar</Button>}
      {rest.length > 0 && <Button full={status === 'ativo' || status === 'vencido' || status === 'complementacao'} variant="secondary" onClick={() => setMore(true)}>{status === 'ativo' || status === 'vencido' || status === 'complementacao' ? 'Alterar situação' : 'Mais'}</Button>}
    </div>
    <Sheet open={more} onClose={() => setMore(false)} title="Alterar situação" description="Toda decisão fica registrada com autor, data e motivo.">
      <List>{rest.map((x) => <Row key={x} icon={<AlertTriangle size={18} />} title={name[x]} danger={x !== 'complementacao'} subtitle={x === 'suspenso' ? 'Decisão administrativa ou disciplinar' : x === 'inativo' ? 'Pedido do titular ou fim do registro' : 'O titular corrige e reenvia'} onClick={() => { setMore(false); setTo(x) }} />)}</List>
    </Sheet>
    <ConfirmSheet open={!!to} onClose={() => setTo(null)} title={to === 'ativo' && back ? 'Reativar cadastro?' : TITLE[to ?? 'ativo'] ?? ''}
      description={to === 'ativo' ? (r.kind === 'pessoa' ? 'O perfil fica ativo e a carteirinha é liberada.' : 'A instituição passa a aparecer na lista do cadastro. O representante é aprovado junto.') : to === 'complementacao' ? 'O titular recebe o aviso com o texto abaixo e reenvia o cadastro.' : 'O acesso às funções do perfil é encerrado. O histórico é mantido.'}
      confirmLabel="Confirmar" tone={to === 'suspenso' || to === 'inativo' ? 'danger' : 'primary'}
      reason={to === 'ativo' ? { label: 'Observação' } : { label: to === 'complementacao' ? 'O que falta ou precisa ser corrigido' : 'Motivo', required: true, placeholder: to === 'complementacao' ? 'Ex.: enviar o atestado médico com data legível.' : '' }}
      onConfirm={(reason) => { if (to && act('setReviewStatus', { kind: r.kind, id: r.id, to, reason: reason || undefined }) !== false) toast(to === 'ativo' ? 'Cadastro aprovado' : 'Situação atualizada') }} />
  </>)
}

/** Documentos com abertura registrada e conferência. */
export function DocumentosConferir({ docs, reviewer }: { docs: DocumentRec[]; reviewer: boolean }) {
  const review = useApp((s) => s.reviewDocument)
  const toast = useApp((s) => s.toast)
  const [open, setOpen] = useState<string | null>(null)
  const [reject, setReject] = useState<string | null>(null)
  const d = docs.find((x) => x.id === open)
  const waiting = d?.status === 'em_analise' && reviewer
  return (<>
    <List>{docs.length ? docs.map((x) => <DocRow key={x.id} d={x} onOpen={() => setOpen(x.id)} />) : <Row title="Nenhum documento" />}</List>
    <Sheet open={!!d && !reject} onClose={() => setOpen(null)} title={d?.type ?? ''}
      footer={waiting ? <div className="flex gap-2"><Button full icon={<CheckCircle2 size={17} />} onClick={() => { if (review(d.id, 'aprovado')) { toast('Documento aprovado'); setOpen(null) } }}>Aprovar</Button><Button full variant="secondary" className="!text-danger" icon={<XCircle size={17} />} onClick={() => setReject(d.id)}>Rejeitar</Button></div> : undefined}>
      {d && (<>
        <div className="flex flex-wrap items-center gap-2"><DocPill s={d.status} />{d.validUntil && <span className="text-[13px] text-muted">Validade: {date(d.validUntil)}</span>}{d.reviewedBy && d.status !== 'em_analise' && <span className="text-[13px] text-muted">Conferido por {personName(d.reviewedBy)}</span>}</div>
        {d.reviewNote && <Banner tone={d.status === 'rejeitado' ? 'danger' : 'info'}>{d.reviewNote}</Banner>}
        {d.versions.length ? <DocVersions doc={d} /> : <Banner tone="info">Ainda não foi enviado.</Banner>}
        <DocAccess docId={d.id} />
      </>)}
    </Sheet>
    <ConfirmSheet open={!!reject} onClose={() => setReject(null)} title="Rejeitar documento" confirmLabel="Rejeitar" tone="danger" reason={{ label: 'O que precisa ser corrigido', required: true, placeholder: 'Ex.: imagem ilegível, documento vencido.' }}
      onConfirm={(note) => { if (reject && review(reject, 'rejeitado', note)) { toast('Documento rejeitado', 'info'); setOpen(null) } }} />
  </>)
}

function DocAccess({ docId }: { docId: string }) {
  const c = useCtx()
  const list = c.db.accessLog.filter((a) => a.docId === docId).slice(0, 6)
  if (!list.length) return null
  return <Section title="Quem acessou"><List>{list.map((a) => <Row key={a.id} title={`${personName(a.actorId)} ${a.action}`} subtitle={dateTime(a.at)} />)}</List></Section>
}
