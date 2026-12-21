// Termos aceitos: o que vale hoje, histórico e revogação. O registro do aceite nunca é editado.
import { useState } from 'react'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { ownInstitutions, wardsOf } from '../../data/permissions'
import { isMinor } from '../../data/campos'
import { REVOKE_EFFECT, TERMOS, activeConsent, missingConsents } from '../../data/termos'
import type { Consent, TermoId } from '../../data/types'
import { Banner, Button, Card, Chips, ConfirmSheet, Empty, List, Pill, Row, Screen, Section, Sheet } from '../../ui'
import { personName } from '../../ui/domain'
import { dateTime, firstName, maskCpf } from '../../data/util'
import { AceiteTermos, versionsOf, type Aceite } from './Termos'

export const consentLine = (x: Consent) => [`Versão ${x.version}`, dateTime(x.at), x.ip && `IP ${x.ip}`, x.signer && `por ${x.signer.name} (${x.signer.relation})`, x.years && `${x.years} ${x.years === 1 ? 'ano' : 'anos'}`].filter(Boolean).join(' · ')

/** Pede os termos que faltam para uma pessoa. Usado na tela de termos e na entrada, quando muda uma versão. */
export function AceitarPendentes({ personId, kinds, onDone }: { personId: string; kinds: TermoId[]; onDone?: () => void }) {
  const c = useCtx()
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const [value, setValue] = useState<Aceite>({})
  const [years, setYears] = useState(1)
  const p = c.db.people.find((x) => x.id === personId)!
  const me = c.db.people.find((x) => x.id === c.userId)!
  const link = c.db.guardianships.find((g) => g.holderId === c.userId && g.subjectId === personId && g.kind === 'responsavel')
  const g = link ? { name: me.name, cpf: me.cpf ?? p.guardian?.cpf ?? '', relation: link.relation } : p.guardian
  const required = kinds.filter((k) => k !== 'imagem')
  return (<>
    <AceiteTermos kinds={kinds} vars={{ responsavel: g?.name, cpf: g?.cpf, parentesco: g?.relation, menor: p.name, nascimento: p.birth }} value={value} onChange={setValue} years={years} onYears={setYears} />
    <Button full disabled={required.length ? !required.every((k) => value[k]) : !kinds.some((k) => value[k])} onClick={() => {
      if (act('acceptTerms', { personId, versions: versionsOf(value), signer: isMinor(p) && g ? { name: g.name, cpf: g.cpf, relation: g.relation } : undefined, imageYears: years }) !== false) { toast('Aceite registrado'); onDone?.() }
    }}>Confirmar aceite</Button>
  </>)
}

/** Aceite que falta antes de usar o app: conta criada por convite, versão nova, ou quem fez 18 anos. Suspenso não passa por aqui: a volta é com a Secretaria. */
export function usePendingTerms(): { personId: string; kinds: TermoId[] } | null {
  const c = useCtx()
  for (const id of [c.userId, ...wardsOf(c)]) {
    const p = c.db.people.find((x) => x.id === id)
    if (!p || ['suspenso', 'inativo', 'rejeitado'].includes(p.status)) continue
    const kinds = missingConsents(c.db.consents, p)
    if (kinds.length) return { personId: id, kinds }
  }
  return null
}

export function PortaoTermos({ personId, kinds }: { personId: string; kinds: TermoId[] }) {
  const c = useCtx()
  const logout = useApp((s) => s.logout)
  const reset = useNav((s) => s.reset)
  const p = c.db.people.find((x) => x.id === personId)!
  const guarded = personId === c.userId && kinds.includes('responsavel') && c.db.guardianships.some((g) => g.subjectId === personId && g.kind === 'responsavel' && g.status === 'ativo')
  return (
    <Screen title={personId === c.userId ? 'Antes de continuar' : `Termos de ${firstName(p.name)}`} subtitle={personId === c.userId ? 'Leia e aceite os termos para usar o app.' : 'Como responsável legal, você aceita em nome do menor.'}
      actions={<Button variant="ghost" size="sm" onClick={() => { reset({ name: 'home' }); logout() }}>Sair</Button>}>
      {guarded ? <Banner tone="warn" title="Falta o seu responsável">O consentimento é dado pelo seu responsável legal, pela conta dele no app.</Banner> : <AceitarPendentes key={personId} personId={personId} kinds={kinds} />}
    </Screen>
  )
}

export function Aceites() {
  const c = useCtx()
  const go = useGo()
  const act = useApp((s) => s.act)
  const toast = useApp((s) => s.toast)
  const people = [c.userId, ...wardsOf(c)]
  const [who, setWho] = useState(c.userId)
  const [revoke, setRevoke] = useState<Consent | null>(null)
  const [image, setImage] = useState(false)
  const p = c.db.people.find((x) => x.id === who)!
  const list = c.db.consents.filter((x) => x.personId === who).sort((a, b) => b.at.localeCompare(a.at))
  const current = (Object.keys(TERMOS) as TermoId[]).filter((k) => k !== 'responsavel' || (p.birth && isMinor(p))).map((k) => ({ k, consent: activeConsent(list, who, k) }))
  const past = list.filter((x) => x.revokedAt || current.every((y) => y.consent?.id !== x.id))
  const inst = ownInstitutions(c.db, who)[0]
  const missing = missingConsents(c.db.consents, p)
  // Menor com responsável cadastrado: quem revoga é o responsável, na conta dele.
  const guarded = who === c.userId && c.db.guardianships.some((g) => g.subjectId === who && g.kind === 'responsavel' && g.status === 'ativo')
  return (
    <Screen title="Termos aceitos" back layout="narrow" subtitle="Cada aceite guarda versão, data, hora e IP. O registro não muda: a revogação é anotada ao lado.">
      {people.length > 1 && <Chips value={who} onChange={setWho} options={people.map((id) => ({ value: id, label: id === c.userId ? 'Eu' : firstName(personName(id)) }))} />}
      {inst && <p className="text-[13px] text-muted">Aceites feitos como representante de {inst.shortName}.</p>}
      <Section title="Valem hoje">
        {current.map(({ k, consent }) => (
          <Card key={k}>
            <button className="flex w-full items-center gap-3 text-left" onClick={() => go({ name: 'termo', id: k })}>
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><ShieldCheck size={18} /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug">{TERMOS[k].title}</span><span className="block text-[12.5px] text-muted">{consent ? consentLine(consent) : 'Sem aceite'}</span></span>
              <ChevronRight size={18} className="text-muted" />
            </button>
            {consent?.signer && <p className="mt-2 text-[12.5px] text-muted">CPF do responsável: {maskCpf(consent.signer.cpf)}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {consent ? <Pill tone={consent.version === TERMOS[k].version ? 'ok' : 'warn'}>{consent.version === TERMOS[k].version ? 'Versão atual' : `Nova versão ${TERMOS[k].version}`}</Pill> : <Pill tone={TERMOS[k].required ? 'warn' : 'neutral'}>{TERMOS[k].required ? 'Obrigatório' : 'Opcional'}</Pill>}
              {consent && !(k === 'responsavel' && guarded) && <button className="ml-auto text-[13px] font-semibold text-danger" onClick={() => setRevoke(consent)}>Revogar</button>}
              {!consent && k === 'imagem' && <button className="ml-auto text-[13px] font-semibold text-primary" onClick={() => setImage(true)}>Autorizar</button>}
            </div>
          </Card>
        ))}
        {guarded && <p className="text-[12.5px] text-muted">O consentimento do responsável é revogado pela conta dele.</p>}
      </Section>
      {missing.length > 0 && !(guarded && missing.includes('responsavel')) && <Section title="Falta aceitar"><AceitarPendentes key={who} personId={who} kinds={missing} /></Section>}
      <Section title="Anteriores e revogados">{past.length ? <List>{past.map((x) => <Row key={x.id} title={TERMOS[x.kind].title} subtitle={consentLine(x)} meta={x.revokedAt ? <><Pill tone="danger">Revogado em {dateTime(x.revokedAt)}</Pill>{x.revokeReason && <span className="text-[12px] text-muted">“{x.revokeReason}”</span>}</> : <Pill>Substituído</Pill>} />)}</List> : <Empty icon={<ShieldCheck />} title="Nada por aqui" />}</Section>
      <Banner tone="info" title="Encarregado de dados">O contato do encarregado está no aviso de privacidade. Pedidos sobre os seus dados são feitos em Privacidade e dados, na aba Conta.</Banner>
      <Sheet open={image} onClose={() => setImage(false)} title="Uso de imagem">{image && <AceitarPendentes personId={who} kinds={['imagem']} onDone={() => setImage(false)} />}</Sheet>
      <ConfirmSheet open={!!revoke} onClose={() => setRevoke(null)} title="Revogar aceite?" description={revoke ? REVOKE_EFFECT[revoke.kind] : ''} confirmLabel="Revogar" tone="danger" reason={{ label: 'Motivo', required: true }}
        onConfirm={(r) => { if (revoke && act('revokeConsent', { id: revoke.id, reason: r }) !== false) toast('Aceite revogado') }} />
    </Screen>
  )
}
