import { useEffect, useState } from 'react'
import { FileText, Lock, Stethoscope, GraduationCap, Upload, ExternalLink, Eye } from 'lucide-react'
import { useApp } from '../../data/store'
import { API_URL } from '../../data/backend'
import { useCtx, useGo } from '../../nav'
import { activeGrants, canViewDocument, wardsOf } from '../../data/permissions'
import { DOC, institutionDocs, institutionProfile, personDocs, type DocDef } from '../../data/campos'
import type { Db } from '../../data/db'
import type { DocumentRec, DocVersion } from '../../data/types'
import { Banner, Button, Chips, Empty, Field, Input, List, Row, Screen, Section, Sheet, type PickedFile } from '../../ui'
import { DocPill, personName } from '../../ui/domain'
import { DocPick } from '../../ui/DocPick'
import { bytes, cx, date, dateTime, daysUntil } from '../../data/util'

/** Regra do documento (validade, obrigatoriedade) conforme o perfil do dono. */
export function docDef(db: Db, d: DocumentRec): DocDef | undefined {
  if (d.ownerKind === 'instituicao') { const i = db.institutions.find((x) => x.id === d.ownerId); return i && i.type !== 'confederacao' ? institutionDocs(institutionProfile(i)).find((x) => x.type === d.type) : undefined }
  const p = db.people.find((x) => x.id === d.ownerId)
  return p && db.grants.filter((g) => g.personId === p.id && g.profile <= 7).flatMap((g) => personDocs(p, g.profile)).find((x) => x.type === d.type)
}

export function DocRow({ d, onOpen }: { d: DocumentRec; onOpen?: () => void }) {
  const left = d.validUntil ? daysUntil(d.validUntil) : null
  const last = d.versions.at(-1)
  return (
    <Row onClick={d.redacted ? undefined : onOpen} icon={d.redacted ? <Lock size={18} /> : d.restricted ? <Stethoscope size={18} /> : <FileText size={18} />} title={d.type}
      subtitle={d.redacted ? 'O arquivo não é exibido para o seu perfil' : last ? `${last.fileName} · versão ${last.v}` : 'Nenhum arquivo enviado'}
      meta={<>
        <DocPill s={d.status} />
        {left != null && d.status !== 'vencido' && <span className={cx('text-[12px] font-semibold', left <= 15 ? 'text-warn' : 'text-muted')}>{left < 0 ? 'Vencido' : `Vale até ${date(d.validUntil)}`}</span>}
        {d.restricted && !d.redacted && <span className="flex items-center gap-1 text-[12px] text-muted"><Lock size={12} />Dado de saúde</span>}
      </>} />
  )
}

/** Versões do documento. Abrir um arquivo fica registrado: quem, quando e qual. */
export function DocVersions({ doc }: { doc: DocumentRec }) {
  const act = useApp((s) => s.act)
  const server = useApp((s) => s.mode === 'server')
  const [open, setOpen] = useState<DocVersion | null>(null)
  if (!doc.versions.length) return null
  return (
    <Section title="Arquivos" hint="Cada abertura fica registrada. Versões anteriores ficam guardadas.">
      <List>{[...doc.versions].reverse().map((v) => (
        <Row key={v.v} title={`Versão ${v.v} · ${v.fileName}`} subtitle={`${bytes(v.size)} · ${dateTime(v.at)} · por ${personName(v.by)}${v.note ? ' · ' + v.note : ''}`}
          trailing={server
            ? v.fileId ? <span className="flex items-center gap-4 text-[13px] font-semibold text-primary"><a className="flex items-center gap-1" href={`${API_URL}/api/files/${v.fileId}`} target="_blank" rel="noreferrer">Abrir<ExternalLink size={14} /></a><a href={`${API_URL}/api/files/${v.fileId}?baixar=1`}>Baixar</a></span> : undefined
            : <button className="flex items-center gap-1 text-[13px] font-semibold text-primary" onClick={() => { if (act('logDocAccess', { docId: doc.id, action: 'visualizou' }) !== false) setOpen(open?.v === v.v ? null : v) }}>{open?.v === v.v ? 'Fechar' : 'Abrir'}<Eye size={15} /></button>} />
      ))}</List>
      {open && (
        <div className="grid place-items-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2 p-8 text-center" role="img" aria-label={`Prévia de ${open.fileName}`}>
          <FileText size={34} className="text-muted" /><div className="font-mono text-[12.5px]">{open.fileName}</div>
          <p className="text-[12.5px] text-muted">Na demonstração os arquivos não são guardados. No sistema em uso, o documento abre aqui.</p>
        </div>
      )}
    </Section>
  )
}

export function DocSheet({ doc, onClose }: { doc: DocumentRec | null; onClose: () => void }) {
  const upsert = useApp((s) => s.upsertDocument)
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const db = useApp((s) => s.db)
  const [file, setFile] = useState<PickedFile | undefined>()
  const [photo, setPhoto] = useState<string | undefined>()
  const [valid, setValid] = useState('')
  const today = new Date().toISOString().slice(0, 10)
  useEffect(() => { setFile(undefined); setPhoto(undefined); setValid(doc?.validUntil && doc.validUntil >= today ? doc.validUntil : '') }, [doc?.id])
  if (!doc) return null
  const def = docDef(db, doc)
  const dated = !!def?.validKey || doc.validUntil !== undefined
  const send = () => {
    if (!file) return
    const id = upsert({ docId: doc.id, ownerKind: doc.ownerKind, ownerId: doc.ownerId, type: doc.type, fileName: file.name, size: file.size, fileId: file.fileId, validUntil: dated ? valid : undefined })
    if (!id) return
    if (photo) { if (doc.type === DOC.photo) act('updatePerson', { id: doc.ownerId, patch: { photo } }); else act('updateInstitution', { id: doc.ownerId, patch: { photo } }) }
    toast('Documento enviado para conferência'); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={doc.type} description={doc.restricted ? 'Dado de saúde: abrem o arquivo só você, seu responsável e a equipe da CBLP.' : undefined}
      footer={<Button full disabled={!file || (dated && !(valid >= today))} icon={<Upload size={17} />} onClick={send}>{doc.versions.length ? 'Enviar nova versão' : 'Enviar documento'}</Button>}>
      <div className="flex flex-wrap items-center gap-2"><DocPill s={doc.status} />{doc.validUntil && <span className="text-[13px] text-muted">Validade: {date(doc.validUntil)}</span>}</div>
      {doc.reviewNote && <Banner tone={doc.status === 'rejeitado' ? 'danger' : 'info'} title="Observação da conferência">{doc.reviewNote}</Banner>}
      <DocPick id={`doc-${doc.id}`} type={doc.type} value={file} onChange={setFile} photo={photo} onPhoto={setPhoto} />
      {dated && <Field label="Válido até" htmlFor="doc-valid" hint="Como está no documento."><Input id="doc-valid" type="date" min={today} value={valid} onChange={(e) => setValid(e.target.value)} /></Field>}
      <DocVersions doc={doc} />
    </Sheet>
  )
}

export const needsAction = (d: DocumentRec) => d.status === 'pendente' || d.status === 'rejeitado' || d.status === 'vencido' || (d.status === 'aprovado' && !!d.validUntil && daysUntil(d.validUntil) <= 30)

export function Documentos() {
  const c = useCtx()
  const go = useGo()
  const wards = wardsOf(c)
  const people = [c.userId, ...wards]
  const [who, setWho] = useState(wards.length && !activeGrants(c.db, c.userId).length ? wards[0] : c.userId)
  const [open, setOpen] = useState<string | null>(null)
  const docs = c.db.documents.filter((d) => d.ownerKind === 'pessoa' && d.ownerId === who && canViewDocument(c, d))
  const todo = docs.filter(needsAction)
  const rest = docs.filter((d) => !todo.includes(d))
  const certs = c.db.certificates.filter((x) => x.personId === who)
  return (
    <Screen title="Meus documentos" back layout="narrow" subtitle="Envie, acompanhe a conferência e renove antes do vencimento.">
      {people.length > 1 && <Chips value={who} onChange={setWho} options={people.map((id) => ({ value: id, label: id === c.userId ? 'Eu' : personName(id).split(' ')[0] }))} />}
      {todo.length > 0 && <Section title="Precisam de atenção"><List>{todo.map((d) => <DocRow key={d.id} d={d} onOpen={() => setOpen(d.id)} />)}</List></Section>}
      <Section title={todo.length ? 'Enviados' : 'Documentos'}>
        {rest.length ? <List>{rest.map((d) => <DocRow key={d.id} d={d} onOpen={() => setOpen(d.id)} />)}</List> : !todo.length && <Empty icon={<FileText />} title="Nenhum documento" text="Os documentos exigidos pelo seu perfil aparecem aqui." />}
      </Section>
      {certs.length > 0 && <Section title="Certificados liberados"><List>{certs.map((x) => <Row key={x.id} icon={<GraduationCap size={18} />} title={c.db.courses.find((k) => k.id === x.courseId)?.title} subtitle={x.code} onClick={() => go({ name: 'certificado', id: x.id })} />)}</List></Section>}
      <DocSheet doc={docs.find((d) => d.id === open) ?? null} onClose={() => setOpen(null)} />
    </Screen>
  )
}
