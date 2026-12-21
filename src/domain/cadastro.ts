// Cadastro de pessoas e instituições: envio, confirmação do vínculo, conferência pela Secretaria,
// documentos, aceites LGPD e vencimento. Segue o documento "Sistema CBLP, parte 1: cadastro de perfis".
import type { Db } from '../data/db'
import type { AccessEntry, Consent, DocumentRec, GuardianData, ImportReport, Institution, Person, ProfileId, RoleGrant, Situacao, StatusChange, TermoId, Vinculo } from '../data/types'
import * as P from '../data/permissions'
import { DOC, INSTITUTION_CHECKLIST, PROFILE_FIELDS, institutionDocs, institutionProfile, isMinor, personChecklist, personDocs, type DocDef } from '../data/campos'
import { TERMOS, activeConsent } from '../data/termos'
import { digits, fullName, validCnpj, validCpf, validDate, validEmail, validPassport, validPhone, validZip } from '../data/validacao'
import { ageCategory, weightGroup, weightOptions } from '../data/categorias'
import { type ActionCtx, Forbidden, Invalid, audit, clean, guardiansOf, hueOf, instShort, must, nameOf, need, nextCblpId, notify, pctx, repsOf, staffOf, today } from './core'

const { secretaria } = P.SETOR
const KIND_OF: Partial<Record<ProfileId, Vinculo['kind']>> = { 3: 'iniciante', 4: 'atleta', 5: 'treinador', 6: 'arbitro', 7: 'profissional' }
const hist = (c: ActionCtx, to: Situacao, from?: Situacao, reason?: string, by = c.userId): StatusChange => ({ at: c.now, by: by || 'sistema', from, to, reason })

export function defaultPowers(db: Db, institutionId: string) {
  const fed = db.institutions.find((i) => i.id === institutionId)?.type === 'federacao'
  return fed ? ['gerir_vinculos', 'enviar_demandas', 'ver_indicadores', 'importar_lote', 'enviar_comunicados'] : ['gerir_vinculos', 'enviar_demandas', 'ver_indicadores', 'importar_lote']
}

// ---------------- Conferência dos dados ----------------

/** Campos de pessoa física que faltam ou estão inválidos. A tela mostra a mesma lista que o servidor confere. */
export function personProblems(p: Partial<Person>, profile?: ProfileId, data: Record<string, string> = {}, now = new Date().toISOString()): string[] {
  const out: string[] = []
  const ask = (ok: unknown, label: string) => { if (!ok) out.push(label) }
  ask(fullName(p.name), 'Nome completo')
  if (p.foreigner && !p.cpf) ask(validPassport(p.passport), 'Número do passaporte')
  else ask(validCpf(p.cpf), 'CPF válido')
  if (!p.foreigner) { ask(clean(p.rg).length >= 4, 'RG'); ask(clean(p.rgIssuer).length >= 2, 'Órgão emissor') }
  ask(validDate(p.birth) && p.birth! < now.slice(0, 10) && p.birth! > '1900-01-01', 'Data de nascimento')
  ask(clean(p.birthplace), 'Naturalidade')
  ask(clean(p.nationality), 'Nacionalidade')
  ask(p.gender === 'F' || p.gender === 'M', 'Sexo (categoria de competição)')
  ask(fullName(p.parent1) && fullName(p.parent2), 'Filiação completa')
  ask(validZip(p.zip), 'CEP')
  ask(clean(p.address).length >= 5, 'Endereço')
  ask(clean(p.city) && /^[A-Z]{2}$/.test(p.uf ?? ''), 'Município e UF')
  ask(validPhone(p.phone), 'Celular')
  ask(validEmail(p.email), 'E-mail')
  const minor = !!p.birth && isMinor({ birth: p.birth })
  if (profile === 4 || minor) ask(p.emergency && fullName(p.emergency.name) && validPhone(p.emergency.phone), 'Contato de emergência')
  if (minor) {
    const g = p.guardian
    ask(g && fullName(g.name) && validCpf(g.cpf) && clean(g.relation) && validPhone(g.phone) && validEmail(g.email), 'Responsável legal (nome, CPF, parentesco, celular e e-mail)')
  }
  if (profile) out.push(...fieldProblems(profile, data))
  return out
}

export function fieldProblems(profile: ProfileId, data: Record<string, string> = {}): string[] {
  return PROFILE_FIELDS[profile].filter((f) => (f.required && !clean(data[f.key])) || (data[f.key] && f.kind === 'date' && !validDate(data[f.key])) || (data[f.key] && f.options && !f.options.includes(data[f.key]))).map((f) => f.label)
}

/** Documentos obrigatórios que ainda não estão em ordem. `sent`: basta ter sido enviado. */
export function docProblems(db: Db, ownerId: string, defs: DocDef[], sent = false): DocDef[] {
  return defs.filter((d) => {
    if (!d.required || d.waivable) return false
    const rec = db.documents.filter((x) => x.ownerId === ownerId && x.type === d.type).at(-1)
    return !rec || (sent ? rec.status === 'pendente' || rec.status === 'rejeitado' || rec.status === 'vencido' : rec.status !== 'aprovado')
  })
}

/** Perfil principal do cadastro: o primeiro pedido que ainda vale. */
export const mainGrant = (db: Db, personId: string) => { const list = db.grants.filter((g) => g.personId === personId && g.status !== 'inativo' && g.status !== 'rejeitado'); return list.find((g) => g.status !== 'ativo') ?? list[0] }

/** Já há vínculo confirmado? Profissional auxiliar e funcionários da CBLP não dependem de confirmação. */
export function linkConfirmed(db: Db, personId: string): boolean {
  const g = mainGrant(db, personId)
  if (!g || ![3, 4, 5, 6].includes(g.profile)) return true
  return db.vinculos.some((v) => v.personId === personId && v.status === 'ativo' && v.kind === KIND_OF[g.profile])
}

const same = (a?: string, b?: string) => !!a && !!b && digits(a) === digits(b)
function refuseDuplicate(db: Db, p: { cpf?: string; passport?: string; email?: string }, exceptId?: string) {
  const other = db.people.filter((x) => x.id !== exceptId)
  if (p.cpf && other.some((x) => same(x.cpf, p.cpf))) throw new Invalid('Já existe um cadastro com este CPF. Entre com o e-mail dele ou fale com a Secretaria.')
  if (p.passport && other.some((x) => x.passport && x.passport.toUpperCase() === p.passport!.toUpperCase())) throw new Invalid('Já existe um cadastro com este passaporte. Fale com a Secretaria.')
  if (p.email && other.some((x) => x.email.toLowerCase() === p.email!.trim().toLowerCase())) throw new Invalid('Já existe uma conta com este e-mail.')
}

// ---------------- Envio do cadastro ----------------

export interface SignupDoc { type: string; fileName: string; size: number; fileId?: string }
export type PersonData = Pick<Person, 'name' | 'birth' | 'email' | 'phone' | 'city' | 'uf'> & Partial<Pick<Person, 'socialName' | 'gender' | 'foreigner' | 'cpf' | 'passport' | 'rg' | 'rgIssuer' | 'birthplace' | 'nationality' | 'parent1' | 'parent2' | 'photo' | 'zip' | 'address' | 'emergency' | 'guardian'>>
export interface InstitutionData { name: string; shortName: string; type: Institution['type']; cnpj: string; uf: string; city: string; zip: string; address: string; email: string; phone: string; photo?: string; parentId?: string }
export interface SignupArgs {
  id?: string
  profile: ProfileId
  person: PersonData
  /** Perfis 3 a 7: entidade ou federação escolhida na lista. */
  institutionId?: string
  coachId?: string
  /** Peso declarado pelo atleta ainda sem pesagem oficial. */
  category?: string
  data: Record<string, string>
  docs: SignupDoc[]
  /** Perfis 8 e 9: pessoa jurídica. `person` traz o representante legal. */
  institution?: InstitutionData
  /** Versões aceitas. */
  consents: Partial<Record<TermoId, string>>
  imageYears?: number
}

const PERSON_TEXT = ['name', 'socialName', 'birth', 'email', 'phone', 'city', 'uf', 'cpf', 'passport', 'rg', 'rgIssuer', 'birthplace', 'nationality', 'parent1', 'parent2', 'zip', 'address'] as const
const photoOk = (s?: string) => (s && /^data:image\/(jpeg|png|webp);base64,/.test(s) && s.length < 120_000 ? s : undefined)

function cleanGuardian(g?: GuardianData): GuardianData | undefined {
  return g ? { name: clean(g.name, 120), cpf: clean(g.cpf, 20), relation: clean(g.relation, 30), phone: clean(g.phone, 40), email: clean(g.email, 160).toLowerCase(), inParents: !!g.inParents } : undefined
}
function cleanPerson(p: PersonData): PersonData {
  const out: Record<string, unknown> = {}
  for (const k of PERSON_TEXT) if (p[k]) out[k] = clean(p[k], 160)
  if (out.passport) out.passport = String(out.passport).toUpperCase()
  return {
    ...(out as unknown as PersonData), name: clean(p.name, 120), email: clean(p.email, 160).toLowerCase(), phone: clean(p.phone, 40), birth: clean(p.birth, 10), city: clean(p.city, 80), uf: clean(p.uf, 2).toUpperCase(),
    gender: p.gender === 'F' || p.gender === 'M' ? p.gender : undefined, foreigner: p.foreigner || undefined, photo: photoOk(p.photo),
    emergency: p.emergency && clean(p.emergency.name) ? { name: clean(p.emergency.name, 120), phone: clean(p.emergency.phone, 40), relation: clean(p.emergency.relation, 30) } : undefined,
    guardian: cleanGuardian(p.guardian),
  }
}
const cleanData = (profile: ProfileId, d: Record<string, string> = {}) => Object.fromEntries(PROFILE_FIELDS[profile].filter((f) => clean(d[f.key])).map((f) => [f.key, clean(d[f.key], 160)]))

function addConsent(db: Db, c: ActionCtx, x: Omit<Consent, 'id' | 'at' | 'ip'>) {
  db.consents = [{ ...x, id: c.uid('ct'), at: c.now, ip: c.ip }, ...db.consents]
}
function needVersion(got: string | undefined, kind: TermoId) {
  if (got !== TERMOS[kind].version) throw new Invalid(kind === 'responsavel' ? 'Falta o consentimento do responsável legal.' : `Aceite o documento "${TERMOS[kind].title}", versão ${TERMOS[kind].version}.`)
}

function logDoc(db: Db, c: ActionCtx, action: AccessEntry['action'], d: Pick<DocumentRec, 'id' | 'type' | 'ownerKind' | 'ownerId'>) {
  db.accessLog = [{ id: c.uid('ac'), at: c.now, actorId: c.userId, action, docId: d.id, docType: d.type, ownerKind: d.ownerKind, ownerId: d.ownerId, ip: c.ip }, ...db.accessLog]
}

function openDocs(db: Db, c: ActionCtx, ownerKind: 'pessoa' | 'instituicao', ownerId: string, defs: DocDef[], sent: SignupDoc[], data: Record<string, string>) {
  const recs = defs.map((d): DocumentRec => {
    const f = sent.find((x) => x.type === d.type && x.fileName)
    if (f && !(f.size > 0 && f.size <= 10 * 1024 * 1024)) throw new Invalid('Arquivo vazio ou maior que 10 MB.')
    return {
      id: c.uid('doc'), ownerKind, ownerId, type: d.type, status: f ? 'em_analise' : 'pendente', required: d.required, restricted: d.restricted, validUntil: d.validKey ? data[d.validKey] || undefined : undefined,
      versions: f ? [{ v: 1, fileName: clean(f.fileName, 160), size: f.size, at: c.now, by: c.userId, fileId: f.fileId }] : [],
    }
  })
  db.documents = [...db.documents, ...recs]
  recs.filter((r) => r.versions.length).forEach((r) => logDoc(db, c, 'enviou', r))
}

export function signup(db: Db, base: ActionCtx, a: SignupArgs) {
  const profile = Number(a.profile) as ProfileId
  if (profile === 1 || profile === 2) throw new Forbidden('Perfis de gestão e equipe interna são concedidos pela CBLP.')
  if (!PROFILE_FIELDS[profile]) throw new Invalid('Escolha um perfil.')
  const person = cleanPerson(a.person ?? ({} as PersonData))
  const id = a.id && /^p_[a-z0-9]{6,}$/.test(a.id) && !db.people.some((x) => x.id === a.id) ? a.id : base.uid('p')
  const c: ActionCtx = { ...base, userId: id }
  refuseDuplicate(db, person)
  needVersion(a.consents?.privacidade, 'privacidade')
  needVersion(a.consents?.uso, 'uso')
  return profile === 8 || profile === 9 ? signupInstitution(db, c, a, person, profile) : signupPerson(db, c, a, person, profile)
}

function signupPerson(db: Db, c: ActionCtx, a: SignupArgs, person: PersonData, profile: ProfileId) {
  const id = c.userId
  const data = cleanData(profile, a.data)
  const problems = personProblems(person, profile, data, c.now)
  if (problems.length) throw new Invalid(`Falta preencher: ${problems.join(', ')}.`)
  const inst = must(db.institutions.find((i) => i.id === a.institutionId && i.status === 'ativo'), 'Instituição')
  if (profile === 6) need(inst.type === 'federacao', 'Escolha a federação.')
  else need(inst.type !== 'confederacao' && (profile === 7 || inst.type !== 'federacao'), 'Escolha a entidade na lista.')
  if (a.coachId) need(db.vinculos.some((x) => x.personId === a.coachId && x.kind === 'treinador' && x.institutionId === inst.id && x.status === 'ativo'), 'Treinador sem vínculo nesta entidade.')
  if (a.category && !(profile === 4 && weightOptions(person.gender!, weightGroup(ageCategory(person.birth, Number(today(c).slice(0, 4))))).includes(a.category))) throw new Invalid('Categoria de peso inválida para a idade.')
  const defs = personDocs(person, profile)
  const missing = defs.filter((d) => d.required && !d.waivable && !(a.docs ?? []).some((x) => x.type === d.type && x.fileName))
  if (missing.length) throw new Invalid(`Falta anexar: ${missing.map((d) => d.type).join(', ')}.`)
  const minor = isMinor(person)
  if (minor) needVersion(a.consents.responsavel, 'responsavel')

  const cblpId = nextCblpId(db)
  db.people = [...db.people, { ...person, id, cblpId, status: 'pendente', statusHistory: [hist(c, 'pendente')], createdAt: c.now, avatarHue: hueOf(cblpId), bodyweightCategory: a.category || undefined }]
  db.grants = [...db.grants, { id: c.uid('g'), personId: id, profile, institutionId: inst.id, data, status: 'pendente', start: today(c), history: [hist(c, 'pendente')] }]
  db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: id, kind: KIND_OF[profile]!, institutionId: inst.id, coachId: profile === 3 || profile === 4 ? a.coachId || undefined : undefined, start: today(c), status: 'pendente', history: [hist(c, 'pendente')], requestedAt: c.now }]
  openDocs(db, c, 'pessoa', id, defs, a.docs, data)

  const doc = person.cpf ?? person.passport
  let guardianId: string | undefined
  if (minor && person.guardian) guardianId = linkGuardian(db, c, id, person.guardian)
  const signer = minor && person.guardian ? { name: person.guardian.name, cpf: person.guardian.cpf, relation: person.guardian.relation, personId: guardianId } : undefined
  const kinds: TermoId[] = ['privacidade', 'uso', ...(minor ? ['responsavel' as const] : []), ...(a.consents.imagem ? ['imagem' as const] : [])]
  kinds.forEach((kind) => addConsent(db, c, { personId: id, kind, version: TERMOS[kind].version, profile, document: doc, signer, years: kind === 'imagem' ? Math.min(Math.max(Number(a.imageYears) || 1, 1), 20) : undefined }))
  audit(db, c, 'Enviou cadastro e aceitou os termos (LGPD)', person.name, signer ? `Consentimento de ${signer.name} (${signer.relation})` : undefined)
  tellConfirmers(db, c, id, inst.id, KIND_OF[profile]!)
  return id
}

/** Conta própria para o responsável, ligada ao menor. Só passa a valer quando a Secretaria aprova o cadastro. */
function linkGuardian(db: Db, c: ActionCtx, minorId: string, g: GuardianData): string | undefined {
  const minor = db.people.find((p) => p.id === minorId)
  if (g.email === minor?.email.toLowerCase()) return undefined // mesmo e-mail: o responsável usa a conta do menor
  const found = db.people.find((p) => same(p.cpf, g.cpf))
  if (!found && db.people.some((p) => p.email.toLowerCase() === g.email)) return undefined // e-mail de outra pessoa: a Secretaria resolve
  let gid = found?.id
  if (!gid) {
    gid = c.uid('p')
    const cblpId = nextCblpId(db)
    db.people = [...db.people, { id: gid, name: g.name, birth: '', email: g.email, phone: g.phone, city: minor?.city ?? '', uf: minor?.uf ?? '', cpf: g.cpf, cblpId, status: 'pendente', statusHistory: [hist(c, 'pendente', undefined, 'Responsável legal')], createdAt: c.now, avatarHue: hueOf(cblpId) }]
  }
  db.guardianships = [...db.guardianships, { id: c.uid('gd'), kind: 'responsavel', holderId: gid, subjectId: minorId, relation: g.relation, powers: ['ver_cadastro', 'ver_treinos', 'abrir_demandas', 'assinar_documentos'], start: today(c), status: 'pendente' }]
  return gid
}

function signupInstitution(db: Db, c: ActionCtx, a: SignupArgs, rep: PersonData, profile: 8 | 9) {
  const i = a.institution
  if (!i) throw new Invalid('Preencha os dados da instituição.')
  const data = cleanData(profile, a.data)
  const out: string[] = []
  const ask = (ok: unknown, label: string) => { if (!ok) out.push(label) }
  ask(clean(i.name).length >= 5, 'Razão social'); ask(clean(i.shortName).length >= 2, 'Nome curto ou sigla'); ask(validCnpj(i.cnpj), 'CNPJ válido')
  ask(validZip(i.zip), 'CEP'); ask(clean(i.address).length >= 5, 'Endereço'); ask(clean(i.city) && /^[A-Z]{2}$/.test(i.uf), 'Município e UF')
  ask(validPhone(i.phone), 'Telefone'); ask(validEmail(i.email), 'E-mail da instituição')
  ask(fullName(rep.name), 'Nome do representante legal'); ask(validCpf(rep.cpf), 'CPF do representante'); ask(validZip(rep.zip) && clean(rep.address).length >= 5, 'Endereço do representante'); ask(validEmail(rep.email) && validPhone(rep.phone), 'E-mail e celular do representante')
  out.push(...fieldProblems(profile, data))
  if (out.length) throw new Invalid(`Falta preencher: ${out.join(', ')}.`)
  if (db.institutions.some((x) => same(x.cnpj, i.cnpj))) throw new Invalid('Já existe uma instituição com este CNPJ. Peça à Secretaria para incluir você como representante.')
  const type: Institution['type'] = profile === 8 ? 'federacao' : ['clube', 'associacao', 'nucleo'].includes(i.type) ? i.type : 'clube'
  const parent = profile === 8 ? db.institutions.find((x) => x.type === 'confederacao') : db.institutions.find((x) => x.id === i.parentId && x.type === 'federacao' && x.status === 'ativo')
  if (!parent) throw new Invalid('Escolha a federação na lista.')
  const defs = institutionDocs(profile)
  const missing = defs.filter((d) => !(a.docs ?? []).some((x) => x.type === d.type && x.fileName))
  if (missing.length) throw new Invalid(`Falta anexar: ${missing.map((d) => d.type).join(', ')}.`)

  const instId = c.uid('i')
  const cblpId = nextCblpId(db)
  db.institutions = [...db.institutions, {
    id: instId, name: clean(i.name, 160), shortName: clean(i.shortName, 40), type, cnpj: clean(i.cnpj, 20), uf: i.uf, city: clean(i.city, 80), zip: clean(i.zip, 10), address: clean(i.address, 200), email: clean(i.email, 160), phone: clean(i.phone, 40),
    photo: photoOk(i.photo), parentId: parent.id, status: 'pendente', data, legalRep: { personId: c.userId, name: rep.name, cpf: rep.cpf!, address: rep.address!, zip: rep.zip!, email: rep.email, phone: rep.phone }, history: [hist(c, 'pendente')], createdAt: c.now,
  }]
  db.people = [...db.people, { ...rep, birth: rep.birth || '', id: c.userId, cblpId, status: 'pendente', statusHistory: [hist(c, 'pendente')], createdAt: c.now, avatarHue: hueOf(cblpId), mfaEnabled: true }]
  db.grants = [...db.grants, { id: c.uid('g'), personId: c.userId, profile, institutionId: instId, status: 'pendente', start: today(c), history: [hist(c, 'pendente')] }]
  db.representations = [...db.representations, { id: c.uid('r'), personId: c.userId, institutionId: instId, role: 'Representante legal', powers: ['enviar_demandas'], start: today(c), status: 'pendente' }]
  openDocs(db, c, 'instituicao', instId, defs, a.docs, data)
  for (const kind of ['privacidade', 'uso'] as const) addConsent(db, c, { personId: c.userId, kind, version: TERMOS[kind].version, profile, document: clean(i.cnpj, 20), institutionId: instId })
  audit(db, c, 'Enviou cadastro de instituição e aceitou os termos (LGPD)', clean(i.shortName, 40), rep.name)
  notify(db, c, profile === 8 ? staffOf(db, secretaria) : repsOf(db, parent.id).length ? repsOf(db, parent.id) : staffOf(db, secretaria), { kind: 'cadastro', title: `${profile === 8 ? 'Federação' : 'Entidade'} aguardando confirmação do vínculo`, body: clean(i.name, 120), route: { name: 'instituicao', id: instId } })
  return c.userId
}

/** Avisa quem confirma o vínculo: a entidade e a federação; sem representante, a Secretaria. */
function tellConfirmers(db: Db, c: ActionCtx, personId: string, institutionId: string, kind: Vinculo['kind']) {
  const inst = db.institutions.find((i) => i.id === institutionId)
  const reps = kind === 'profissional' ? [] : [...repsOf(db, institutionId), ...(inst?.type !== 'federacao' ? repsOf(db, inst?.parentId) : [])]
  notify(db, c, reps.length ? reps : staffOf(db, secretaria), { kind: 'cadastro', title: reps.length ? 'Vínculo aguardando confirmação' : 'Novo cadastro para análise', body: `${nameOf(db, personId)} · ${instShort(db, institutionId)}`, route: { name: 'pessoa', id: personId } })
}

// ---------------- Atualização dos dados ----------------

const CONTACT = ['phone', 'email', 'address', 'zip', 'city', 'uf', 'socialName'] as const
const IDENTITY = ['name', 'birth', 'cpf', 'passport', 'rg', 'rgIssuer', 'birthplace', 'nationality', 'gender', 'parent1', 'parent2'] as const
const LABEL: Record<string, string> = { phone: 'Celular', email: 'E-mail', address: 'Endereço', zip: 'CEP', city: 'Município', uf: 'UF', socialName: 'Nome social', name: 'Nome', birth: 'Nascimento', cpf: 'CPF', passport: 'Passaporte', rg: 'RG', rgIssuer: 'Órgão emissor', birthplace: 'Naturalidade', nationality: 'Nacionalidade', gender: 'Sexo', parent1: 'Filiação 1', parent2: 'Filiação 2', photo: 'Foto', emergency: 'Contato de emergência', guardian: 'Responsável legal' }
const SECRET = new Set(['cpf', 'passport', 'rg', 'address', 'phone', 'email'])

export function updatePerson(db: Db, c: ActionCtx, a: { id: string; patch: Partial<PersonData>; fieldsLabel?: string }) {
  const ctx = pctx(db, c)
  const target = must(db.people.find((p) => p.id === a.id), 'Cadastro')
  const reviewer = P.canReviewPerson(ctx, a.id)
  need(a.id === c.userId || P.isGuardianOf(ctx, a.id) || reviewer, 'Você só pode alterar o próprio cadastro.')
  // Com o cadastro ainda não aprovado (ou com exigência) a própria pessoa corrige a identificação. Depois, só a Secretaria.
  const identity = reviewer || target.status === 'pendente' || target.status === 'complementacao'
  const full = cleanPerson({ ...target, ...a.patch })
  const patch: Partial<Person> = {}
  const changes: string[] = []
  for (const k of [...CONTACT, ...(identity ? IDENTITY : [])] as (keyof PersonData)[]) {
    if (a.patch[k] === undefined || (full[k] ?? '') === (target[k] ?? '')) continue
    Object.assign(patch, { [k]: full[k] })
    changes.push(SECRET.has(k) ? LABEL[k] : `${LABEL[k]}: ${target[k] || '—'} → ${full[k] || '—'}`)
  }
  for (const k of ['photo', 'emergency', ...(identity ? ['guardian' as const] : [])] as const) if (a.patch[k] !== undefined && JSON.stringify(full[k]) !== JSON.stringify(target[k])) { Object.assign(patch, { [k]: full[k] }); changes.push(LABEL[k]) }
  if (!changes.length) return
  if (patch.email !== undefined && !validEmail(patch.email)) throw new Invalid('E-mail inválido.')
  if (patch.cpf && !validCpf(patch.cpf)) throw new Invalid('CPF inválido.')
  if (patch.birth && !validDate(patch.birth)) throw new Invalid('Data de nascimento inválida.')
  refuseDuplicate(db, { cpf: patch.cpf, passport: patch.passport, email: patch.email }, a.id)
  db.people = db.people.map((p) => (p.id === a.id ? { ...p, ...patch } : p))
  // Mudou a idade ou o responsável: a lista de documentos acompanha.
  if (patch.birth || patch.guardian) ensureDocs(db, c, a.id)
  audit(db, c, 'Atualizou dados cadastrais', target.name, changes.join(' · ').slice(0, 400))
}

/** Campos próprios do perfil: a pessoa (ou o responsável), a Secretaria e, para cargo e mandato, o Gestor. */
export function updateGrantData(db: Db, c: ActionCtx, a: { grantId: string; data: Record<string, string> }) {
  const g = must(db.grants.find((x) => x.id === a.grantId), 'Função')
  const ctx = pctx(db, c)
  const reviewer = P.canReviewPerson(ctx, g.personId)
  const person = must(db.people.find((p) => p.id === g.personId), 'Cadastro')
  if (g.profile <= 2) need(P.isGestor(ctx), 'Só o Gestor altera cargo e mandato.')
  else need(reviewer || g.personId === c.userId || P.isGuardianOf(ctx, g.personId), 'Você só pode alterar o próprio cadastro.')
  const next = { ...g.data, ...cleanData(g.profile, a.data) }
  // Validade só vale depois que a Secretaria confere o documento: em cadastro já aprovado, ela muda com o documento novo.
  if (!reviewer && person.status !== 'pendente' && person.status !== 'complementacao') for (const f of PROFILE_FIELDS[g.profile]) if (/alidade$/.test(f.key)) { if (g.data?.[f.key]) next[f.key] = g.data[f.key]; else delete next[f.key] }
  db.grants = db.grants.map((x) => (x.id === g.id ? { ...x, data: next } : x))
  db.documents = db.documents.map((d) => { const def = d.ownerId === g.personId ? personDocs(person, g.profile).find((x) => x.type === d.type && x.validKey) : undefined; return def && next[def.validKey!] && d.status !== 'aprovado' ? { ...d, validUntil: next[def.validKey!] } : d })
  audit(db, c, 'Atualizou dados do perfil', person.name, `Perfil ${g.profile}`)
}

export function updateInstitution(db: Db, c: ActionCtx, a: { id: string; patch: Partial<Institution> }) {
  const ctx = pctx(db, c)
  const inst = must(db.institutions.find((i) => i.id === a.id), 'Instituição')
  const reviewer = P.canReviewInstitution(ctx, a.id)
  const rep = db.representations.some((r) => r.personId === c.userId && r.institutionId === a.id && (r.status === 'ativo' || r.status === 'pendente'))
  need(reviewer || rep, 'Só representantes alteram os dados da instituição.')
  const open = reviewer || inst.status === 'pendente' || inst.status === 'complementacao'
  const patch: Partial<Institution> = {}
  for (const k of ['email', 'phone', 'address', 'zip', 'city', ...(open ? ['name', 'shortName', 'cnpj', 'uf'] as const : [])] as const) if (a.patch[k] !== undefined) Object.assign(patch, { [k]: clean(a.patch[k], 200) })
  if (patch.cnpj && !validCnpj(patch.cnpj)) throw new Invalid('CNPJ inválido.')
  if (patch.cnpj && db.institutions.some((x) => x.id !== a.id && same(x.cnpj, patch.cnpj))) throw new Invalid('Já existe uma instituição com este CNPJ.')
  if (a.patch.photo !== undefined) patch.photo = photoOk(a.patch.photo)
  if (a.patch.data) patch.data = { ...inst.data, ...cleanData(institutionProfile(inst), a.patch.data) }
  db.institutions = db.institutions.map((i) => (i.id === a.id ? { ...i, ...patch } : i))
  audit(db, c, 'Atualizou dados da instituição', inst.shortName, Object.keys(patch).join(', '))
}

/** Garante uma linha para cada documento exigido hoje (idade, responsável e perfis). */
function ensureDocs(db: Db, c: ActionCtx, personId: string) {
  const p = db.people.find((x) => x.id === personId)
  if (!p) return
  const profiles = db.grants.filter((g) => g.personId === personId && g.status !== 'inativo' && g.status !== 'rejeitado' && g.profile <= 7).map((g) => g.profile)
  const defs = new Map(profiles.flatMap((x) => personDocs(p, x)).map((d) => [d.type, d]))
  const missing = [...defs.values()].filter((d) => !db.documents.some((x) => x.ownerId === personId && x.type === d.type))
  if (missing.length) db.documents = [...db.documents, ...missing.map((d): DocumentRec => ({ id: c.uid('doc'), ownerKind: 'pessoa', ownerId: personId, type: d.type, status: 'pendente', required: d.required, restricted: d.restricted, versions: [] }))]
}

// ---------------- Conferência pela Secretaria ----------------

export interface ReviewRef { kind: 'pessoa' | 'instituicao'; id: string }

/** O que ainda impede a aprovação. */
export function approvalBlockers(db: Db, a: ReviewRef): string[] {
  const out: string[] = []
  if (a.kind === 'pessoa') {
    const p = db.people.find((x) => x.id === a.id)
    if (!p) return ['Cadastro não encontrado']
    const g = mainGrant(db, a.id)
    if (!linkConfirmed(db, a.id)) out.push('Vínculo ainda não confirmado')
    if (g && g.profile >= 8 && g.status !== 'ativo') return ['O representante é aprovado junto com o cadastro da instituição']
    if (g && g.profile <= 7) {
      out.push(...personProblems(p, g.profile, { ...g.data }).map((x) => `Campo: ${x}`))
      out.push(...docProblems(db, a.id, personDocs(p, g.profile)).map((d) => `Documento: ${d.type}`))
      if (isMinor(p) && !activeConsent(db.consents, a.id, 'responsavel')) out.push('Consentimento do responsável')
      if (!activeConsent(db.consents, a.id, 'privacidade')) out.push('Aceite do aviso de privacidade')
    }
    personChecklist(p, g?.profile).filter((x) => !p.checklist?.[x.key]).forEach((x) => out.push(`Conferência: ${x.label}`))
  } else {
    const i = db.institutions.find((x) => x.id === a.id)
    if (!i) return ['Instituição não encontrada']
    if (!i.linkConfirmed) out.push(i.type === 'federacao' ? 'Vínculo com a CBLP ainda não confirmado' : 'Vínculo ainda não confirmado pela federação')
    out.push(...docProblems(db, a.id, institutionDocs(institutionProfile(i))).map((d) => `Documento: ${d.type}`))
    INSTITUTION_CHECKLIST.filter((x) => !i.checklist?.[x.key]).forEach((x) => out.push(`Conferência: ${x.label}`))
  }
  return out
}

function putStatus(db: Db, c: ActionCtx, a: ReviewRef, to: Situacao, reason?: string, by?: string) {
  if (a.kind === 'pessoa') db.people = db.people.map((p) => (p.id === a.id ? { ...p, status: to, statusHistory: [...p.statusHistory, hist(c, to, p.status, reason, by)] } : p))
  else db.institutions = db.institutions.map((i) => (i.id === a.id ? { ...i, status: to, affiliation: i.affiliation ? { ...i.affiliation, status: to } : undefined, history: [...(i.history ?? []), hist(c, to, i.status, reason, by)] } : i))
}

const refName = (db: Db, a: ReviewRef) => (a.kind === 'pessoa' ? nameOf(db, a.id) : instShort(db, a.id))
const refStatus = (db: Db, a: ReviewRef) => must((a.kind === 'pessoa' ? db.people : db.institutions as { id: string; status: Situacao }[]).find((x) => x.id === a.id), a.kind === 'pessoa' ? 'Cadastro' : 'Instituição').status
const canReview = (db: Db, c: ActionCtx, a: ReviewRef) => { const ctx = pctx(db, c); return a.kind === 'pessoa' ? P.canReviewPerson(ctx, a.id) : P.canReviewInstitution(ctx, a.id) }
const SELF = 'Só a Secretaria valida cadastros, e ninguém valida o próprio.'

/** Secretaria abre o cadastro para conferir: Pendente → Em análise. */
export function openReview(db: Db, c: ActionCtx, a: ReviewRef) {
  need(canReview(db, c, a), SELF)
  if (refStatus(db, a) !== 'pendente') return
  if (a.kind === 'pessoa' && db.grants.some((g) => g.personId === a.id && g.profile >= 8 && g.status === 'pendente')) throw new Invalid('Abra o cadastro da instituição: o representante é aprovado junto com ela.')
  if (a.kind === 'pessoa' ? !linkConfirmed(db, a.id) : !db.institutions.find((i) => i.id === a.id)?.linkConfirmed) throw new Invalid('Aguarda a confirmação do vínculo antes da análise.')
  putStatus(db, c, a, 'em_analise')
  audit(db, c, 'Abriu cadastro para análise', refName(db, a))
}

export function checkItem(db: Db, c: ActionCtx, a: ReviewRef & { key: string; ok: boolean }) {
  need(canReview(db, c, a), SELF)
  const p = a.kind === 'pessoa' ? db.people.find((x) => x.id === a.id) : undefined
  const items = p ? personChecklist(p, mainGrant(db, p.id)?.profile) : INSTITUTION_CHECKLIST
  if (!items.some((x) => x.key === a.key)) throw new Invalid('Item de conferência desconhecido.')
  if (a.kind === 'pessoa') db.people = db.people.map((x) => (x.id === a.id ? { ...x, checklist: { ...x.checklist, [a.key]: !!a.ok } } : x))
  else db.institutions = db.institutions.map((x) => (x.id === a.id ? { ...x, checklist: { ...x.checklist, [a.key]: !!a.ok } } : x))
}

const DECISION: Partial<Record<Situacao, string>> = { ativo: 'Aprovou cadastro', complementacao: 'Devolveu cadastro com exigência', suspenso: 'Suspendeu cadastro', inativo: 'Encerrou cadastro' }

/** Decisão da Secretaria: aprovar, devolver com exigência, suspender ou encerrar. Fica com autor, data e motivo. */
export function setReviewStatus(db: Db, c: ActionCtx, a: ReviewRef & { to: Situacao; reason?: string }) {
  need(canReview(db, c, a), SELF)
  const from = refStatus(db, a)
  const reason = a.reason ? clean(a.reason, 500) : undefined
  if (!DECISION[a.to]) throw new Invalid('Decisão inválida.')
  if (a.to !== 'ativo' && (reason ?? '').length < 3) throw new Invalid('Informe o motivo.')
  if (a.to === from) return
  if (a.to === 'complementacao' && !['pendente', 'em_analise', 'vencido', 'ativo'].includes(from)) throw new Invalid('Este cadastro não aceita exigência agora.')
  if (a.to === 'ativo') {
    // Volta de suspensão ou encerramento: a conferência já feita continua valendo.
    const back = from === 'suspenso' || from === 'inativo'
    if (from === 'pendente') throw new Invalid('Abra o cadastro para análise antes de aprovar.')
    if (from === 'complementacao') throw new Invalid('Aguarda a correção da exigência.')
    if (from === 'vencido') throw new Invalid('Aprove o documento com a nova validade: o registro volta a ficar ativo.')
    if (!back) { const b = approvalBlockers(db, a); if (b.length) throw new Invalid(`Ainda falta: ${b.slice(0, 3).join('; ')}${b.length > 3 ? ` e mais ${b.length - 3}` : ''}.`) }
    activate(db, c, a, reason)
  } else {
    putStatus(db, c, a, a.to, reason)
    if (a.kind === 'instituicao' && a.to !== 'suspenso') syncReps(db, c, a.id, a.to, reason)
  }
  audit(db, c, DECISION[a.to]!, refName(db, a), reason)
  const title = a.to === 'ativo' ? 'Cadastro aprovado' : a.to === 'complementacao' ? 'Seu cadastro tem uma exigência' : 'Situação cadastral alterada'
  const to = a.kind === 'pessoa' ? [a.id, ...guardiansOf(db, a.id)] : db.representations.filter((r) => r.institutionId === a.id && r.status !== 'inativo').map((r) => r.personId)
  notify(db, c, to, { kind: 'cadastro', title, body: reason ?? 'Abra para ver os detalhes.', route: a.kind === 'pessoa' ? { name: 'meu-cadastro' } : { name: 'minha-instituicao', id: a.id } })
}

/** Representante que se cadastrou junto com a instituição acompanha a situação dela. */
function syncReps(db: Db, c: ActionCtx, institutionId: string, to: Situacao, reason?: string) {
  const reps = db.representations.filter((r) => r.institutionId === institutionId && r.status !== 'inativo')
  const ids = reps.map((r) => r.personId)
  db.people = db.people.map((p) => (ids.includes(p.id) && ['pendente', 'em_analise', 'complementacao'].includes(p.status) && p.status !== to ? { ...p, status: to, statusHistory: [...p.statusHistory, hist(c, to, p.status, reason)] } : p))
  if (to !== 'ativo') return
  db.representations = db.representations.map((r) => (r.institutionId === institutionId && r.status === 'pendente' ? { ...r, status: 'ativo', powers: defaultPowers(db, institutionId) } : r))
  db.grants = db.grants.map((g) => (ids.includes(g.personId) && g.institutionId === institutionId && g.status === 'pendente' ? { ...g, status: 'ativo', history: [...g.history, hist(c, 'ativo', g.status)] } : g))
}

function activate(db: Db, c: ActionCtx, a: ReviewRef, reason?: string) {
  putStatus(db, c, a, 'ativo', reason)
  if (a.kind === 'instituicao') return syncReps(db, c, a.id, 'ativo', reason)
  const p = db.people.find((x) => x.id === a.id)!
  // A falta do passaporte não impede a aprovação: fica como pendência registrada.
  const passport = db.documents.filter((d) => d.ownerId === p.id && d.type === DOC.passport).at(-1)
  const pend = mainGrant(db, p.id) && (!p.passport || passport?.status !== 'aprovado') ? ['Passaporte'] : []
  db.people = db.people.map((x) => (x.id === p.id ? { ...x, pendencies: pend } : x))
  db.grants = db.grants.map((g) => (g.personId === p.id && ['pendente', 'em_analise', 'complementacao'].includes(g.status) && g.profile !== 1 && g.profile !== 2 ? { ...g, status: 'ativo', history: [...g.history, hist(c, 'ativo', g.status)] } : g))
  db.vinculos = db.vinculos.map((v) => (v.personId === p.id && v.kind === 'profissional' && v.status === 'pendente' ? { ...v, status: 'ativo', history: [...v.history, hist(c, 'ativo', v.status)] } : v))
  const guards = db.guardianships.filter((g) => g.subjectId === p.id && g.kind === 'responsavel' && g.status === 'pendente')
  db.guardianships = db.guardianships.map((g) => (guards.includes(g) ? { ...g, status: 'ativo' } : g))
  const holders = guards.map((g) => g.holderId)
  db.people = db.people.map((x) => (holders.includes(x.id) && x.status === 'pendente' && !db.grants.some((g) => g.personId === x.id) ? { ...x, status: 'ativo', statusHistory: [...x.statusHistory, hist(c, 'ativo', x.status, 'Responsável legal conferido')] } : x))
}

/** Depois de corrigir a exigência, o cadastro volta para análise. */
export function resubmit(db: Db, c: ActionCtx, a: ReviewRef) {
  const ctx = pctx(db, c)
  if (a.kind === 'pessoa') {
    need(a.id === c.userId || P.isGuardianOf(ctx, a.id), 'Só o titular reenvia o cadastro.')
    const p = must(db.people.find((x) => x.id === a.id), 'Cadastro')
    if (p.status !== 'complementacao') throw new Invalid('Não há exigência aberta.')
    const g = mainGrant(db, a.id)
    if (g && g.profile <= 7) {
      ensureDocs(db, c, a.id)
      const miss = [...personProblems(p, g.profile, g.data), ...docProblems(db, a.id, personDocs(p, g.profile), true).map((d) => d.type)]
      if (miss.length) throw new Invalid(`Ainda falta: ${miss.join(', ')}.`)
    }
  } else {
    need(db.representations.some((r) => r.personId === c.userId && r.institutionId === a.id && r.status !== 'inativo'), 'Só o representante reenvia o cadastro.')
    const i = must(db.institutions.find((x) => x.id === a.id), 'Instituição')
    if (i.status !== 'complementacao') throw new Invalid('Não há exigência aberta.')
    const miss = docProblems(db, a.id, institutionDocs(institutionProfile(i)), true)
    if (miss.length) throw new Invalid(`Ainda falta: ${miss.map((d) => d.type).join(', ')}.`)
  }
  const ready = a.kind === 'pessoa' ? linkConfirmed(db, a.id) : !!db.institutions.find((i) => i.id === a.id)?.linkConfirmed
  putStatus(db, c, a, ready ? 'em_analise' : 'pendente', 'Exigência corrigida')
  if (a.kind === 'instituicao') syncReps(db, c, a.id, ready ? 'em_analise' : 'pendente', 'Exigência corrigida')
  audit(db, c, 'Corrigiu exigência e reenviou', refName(db, a))
  notify(db, c, staffOf(db, secretaria), { kind: 'cadastro', title: 'Exigência corrigida', body: refName(db, a), route: a.kind === 'pessoa' ? { name: 'pessoa', id: a.id } : { name: 'instituicao', id: a.id } })
}

/** Fim da validade do atestado ou do registro: o sistema marca como vencido. Também encerra a validade dos documentos. */
export function expireRegistrations(db: Db, base: ActionCtx) {
  const c: ActionCtx = { ...base, userId: '' }
  const t = today(c)
  const past = (d?: string) => !!d && d < t
  if (db.documents.some((d) => d.status === 'aprovado' && past(d.validUntil))) db.documents = db.documents.map((d) => (d.status === 'aprovado' && past(d.validUntil) ? { ...d, status: 'vencido' } : d))
  const expired = (g: RoleGrant) => g.status === 'ativo' && PROFILE_FIELDS[g.profile].some((f) => f.expires && past(g.data?.[f.key]))
  const gone = db.grants.filter((g) => g.profile <= 7 && expired(g))
  if (gone.length) {
    db.grants = db.grants.map((g) => (gone.includes(g) ? { ...g, status: 'vencido', history: [...g.history, hist(c, 'vencido', g.status, 'Fim da validade')] } : g))
    for (const pid of new Set(gone.map((g) => g.personId))) {
      const p = db.people.find((x) => x.id === pid)
      if (p?.status === 'ativo' && !P.activeGrants(db, pid).length) putStatus(db, c, { kind: 'pessoa', id: pid }, 'vencido', 'Fim da validade do atestado ou do registro')
      audit(db, c, 'Registro vencido', nameOf(db, pid), gone.filter((g) => g.personId === pid).map((g) => `Perfil ${g.profile}`).join(', '))
      notify(db, c, [pid, ...guardiansOf(db, pid)], { kind: 'vencimento', title: 'Seu registro venceu', body: 'Envie o documento com a nova validade para reativar.', route: { name: 'documentos' } })
    }
  }
  for (const i of db.institutions.filter((x) => x.status === 'ativo' && (past(x.data?.certidoesValidade) || past(x.affiliation?.validUntil)))) {
    putStatus(db, c, { kind: 'instituicao', id: i.id }, 'vencido', 'Fim da validade da filiação ou das certidões')
    audit(db, c, 'Registro vencido', i.shortName)
    notify(db, c, repsOf(db, i.id), { kind: 'vencimento', title: 'O registro da instituição venceu', body: i.shortName, route: { name: 'minha-instituicao', id: i.id } })
  }
}

// ---------------- Vínculos ----------------

const FED_KINDS: Vinculo['kind'][] = ['atleta', 'iniciante', 'treinador', 'arbitro']
const ENT_KINDS: Vinculo['kind'][] = ['atleta', 'iniciante', 'treinador']

/** Quem confirma: a federação (entidades filiadas, atletas, iniciantes, treinadores e árbitros) e a entidade
 *  (iniciantes, atletas e treinadores). A Secretaria pode registrar a confirmação recebida fora do sistema. */
export function canManageVinculo(ctx: P.Ctx, institutionId: string, kind?: Vinculo['kind']) {
  if (P.canReviewRegistrations(ctx)) return true
  const inst = ctx.db.institutions.find((i) => i.id === institutionId)
  return P.representedInstitutions(ctx.db, ctx.userId).some((i) => {
    if (ctx.actingInstitutionId && ctx.actingInstitutionId !== i.id) return false
    if (!ctx.db.representations.some((r) => r.personId === ctx.userId && r.institutionId === i.id && r.status === 'ativo' && r.powers.includes('gerir_vinculos'))) return false
    if (i.type === 'federacao') return (i.id === institutionId || inst?.parentId === i.id) && (!kind || FED_KINDS.includes(kind))
    return i.id === institutionId && (!kind || ENT_KINDS.includes(kind))
  })
}

export function requestVinculo(db: Db, c: ActionCtx, v: { personId: string; kind: Vinculo['kind']; institutionId: string; coachId?: string; category?: string; transferFromId?: string }) {
  const ctx = pctx(db, c)
  const own = v.personId === c.userId || P.isGuardianOf(ctx, v.personId)
  need(own || P.canReviewRegistrations(ctx), 'Você só pode pedir vínculos para você ou para quem representa.')
  must(db.institutions.find((i) => i.id === v.institutionId && i.status === 'ativo'), 'Instituição')
  if (v.transferFromId) need(db.vinculos.some((x) => x.id === v.transferFromId && x.personId === v.personId && x.status === 'ativo'), 'Vínculo de origem inválido.')
  else if (db.vinculos.some((x) => x.personId === v.personId && x.kind === v.kind && x.institutionId === v.institutionId && ['pendente', 'ativo'].includes(x.status))) throw new Invalid('Já existe um vínculo com esta instituição.')
  if (v.coachId) need(db.vinculos.some((x) => x.personId === v.coachId && x.kind === 'treinador' && x.institutionId === v.institutionId && x.status === 'ativo'), 'Treinador sem vínculo nesta instituição.')
  db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: v.personId, kind: v.kind, institutionId: v.institutionId, coachId: v.coachId || undefined, coachStatus: v.coachId && !own ? 'pendente' : undefined, category: v.category ? clean(v.category, 60) : undefined, start: today(c), status: 'pendente', originVinculoId: v.transferFromId, history: [hist(c, 'pendente', undefined, v.transferFromId ? 'Pedido de transferência' : 'Novo vínculo solicitado')], requestedAt: c.now }]
  audit(db, c, v.transferFromId ? 'Solicitou transferência de vínculo' : 'Solicitou vínculo', nameOf(db, v.personId), instShort(db, v.institutionId))
  tellConfirmers(db, c, v.personId, v.institutionId, v.kind)
}

export function setVinculoStatus(db: Db, c: ActionCtx, a: { id: string; to: Situacao; reason?: string }) {
  const v = must(db.vinculos.find((x) => x.id === a.id), 'Vínculo')
  const ctx = pctx(db, c)
  const own = v.personId === c.userId || P.isGuardianOf(ctx, v.personId)
  if (!['ativo', 'inativo', 'rejeitado', 'suspenso', 'complementacao'].includes(a.to)) throw new Invalid('Situação inválida.')
  need(canManageVinculo(ctx, v.institutionId, v.kind), 'Este vínculo é confirmado pela entidade ou pela federação.')
  if (a.to === 'ativo') need(!own, 'Ninguém confirma o próprio vínculo.')
  const byRep = !P.canReviewRegistrations(ctx)
  const hasReps = repsOf(db, v.institutionId).length > 0
  if ((a.to !== 'ativo' || (!byRep && v.status === 'pendente' && hasReps && v.kind !== 'profissional')) && !clean(a.reason)) throw new Invalid(a.to === 'ativo' ? 'Diga como a entidade ou a federação confirmou.' : 'Informe o motivo.')
  db.vinculos = db.vinculos.map((x) => {
    if (x.id === a.id) return { ...x, status: a.to, end: a.to === 'inativo' ? today(c) : a.to === 'ativo' ? undefined : x.end, history: [...x.history, hist(c, a.to, x.status, a.reason ? clean(a.reason, 500) : undefined)] }
    // Transferência aprovada: encerra o vínculo de origem sem apagar o histórico.
    if (a.to === 'ativo' && v.originVinculoId === x.id && x.status === 'ativo') return { ...x, status: 'inativo', end: today(c), history: [...x.history, hist(c, 'inativo', x.status, 'Transferência aprovada')] }
    return x
  })
  audit(db, c, `Vínculo ${a.to === 'ativo' ? 'confirmado' : a.to === 'inativo' ? 'encerrado' : a.to === 'rejeitado' ? 'recusado' : a.to}`, nameOf(db, v.personId), [instShort(db, v.institutionId), a.reason].filter(Boolean).join(' · '))
  const origin = db.vinculos.find((x) => x.id === v.originVinculoId)
  const revokedCoach = a.to === 'inativo' ? v.coachId : a.to === 'ativo' && origin?.coachId !== v.coachId ? origin?.coachId : undefined
  if (revokedCoach) audit(db, c, 'Acesso do treinador revogado', nameOf(db, revokedCoach), `Treinos de ${nameOf(db, v.personId)}; dados locais marcados para limpeza`)
  notify(db, c, [v.personId, ...guardiansOf(db, v.personId)], { kind: 'cadastro', title: a.to === 'ativo' ? 'Vínculo confirmado' : 'Atualização de vínculo', body: instShort(db, v.institutionId), route: { name: 'vinculos' } })
  if (a.to === 'ativo' && db.people.find((p) => p.id === v.personId)?.status === 'pendente') notify(db, c, staffOf(db, secretaria), { kind: 'cadastro', title: 'Cadastro pronto para análise', body: `${nameOf(db, v.personId)}: vínculo confirmado`, route: { name: 'pessoa', id: v.personId } })
}

/** CBLP confirma federações; a federação confirma as entidades do seu estado. */
export function canConfirmInstitution(ctx: P.Ctx, id: string) {
  const inst = ctx.db.institutions.find((i) => i.id === id)
  if (!inst || inst.type === 'confederacao') return false
  if (P.canReviewInstitution(ctx, id)) return true
  return inst.type !== 'federacao' && ctx.db.representations.some((r) => r.personId === ctx.userId && r.status === 'ativo' && r.institutionId === inst.parentId && r.powers.includes('gerir_vinculos'))
}
export function confirmInstitution(db: Db, c: ActionCtx, a: { id: string; reason?: string }) {
  const ctx = pctx(db, c)
  need(canConfirmInstitution(ctx, a.id), 'Só a federação (ou a CBLP) confirma este vínculo.')
  const inst = must(db.institutions.find((i) => i.id === a.id), 'Instituição')
  if (inst.linkConfirmed) return
  if (inst.type !== 'federacao' && P.canReviewRegistrations(ctx) && repsOf(db, inst.parentId).length && !clean(a.reason)) throw new Invalid('Diga como a federação confirmou.')
  db.institutions = db.institutions.map((i) => (i.id === a.id ? { ...i, linkConfirmed: { at: c.now, by: c.userId } } : i))
  audit(db, c, 'Confirmou vínculo da instituição', inst.shortName, a.reason ? clean(a.reason, 300) : undefined)
  notify(db, c, staffOf(db, secretaria), { kind: 'cadastro', title: 'Instituição pronta para análise', body: inst.shortName, route: { name: 'instituicao', id: a.id } })
}

/** Treinador ou profissional auxiliar pede para acompanhar um atleta pela matrícula. Quem aceita é o atleta ou, se menor, o responsável. */
export function proposeLink(db: Db, c: ActionCtx, a: { cblpId: string; kind: 'treinador' | 'profissional' }) {
  const ctx = pctx(db, c)
  const code = clean(a.cblpId, 20).toUpperCase()
  const target = db.people.find((p) => p.cblpId === code && p.id !== c.userId && db.grants.some((g) => g.personId === p.id && (g.profile === 3 || g.profile === 4) && g.status === 'ativo'))
  if (!target) throw new Invalid('Nenhum atleta ou iniciante ativo com esta matrícula.')
  if (a.kind === 'treinador') {
    need(P.has(ctx, 5), 'Só treinadores pedem este vínculo.')
    const mine = db.vinculos.filter((v) => v.personId === c.userId && v.kind === 'treinador' && v.status === 'ativo').map((v) => v.institutionId)
    const v = db.vinculos.find((x) => x.personId === target.id && (x.kind === 'atleta' || x.kind === 'iniciante') && x.status === 'ativo' && mine.includes(x.institutionId))
    if (!v) throw new Invalid('Vocês não têm vínculo ativo com a mesma entidade.')
    if (v.coachId === c.userId) throw new Invalid(v.coachStatus === 'pendente' ? 'Pedido já enviado. Aguarde a resposta.' : 'Este atleta já está com você.')
    if (v.coachId) throw new Invalid('Este atleta já tem treinador. A troca é pedida pelo atleta.')
    db.vinculos = db.vinculos.map((x) => (x.id === v.id ? { ...x, coachId: c.userId, coachStatus: 'pendente' } : x))
  } else {
    need(P.has(ctx, 7), 'Só profissionais auxiliares pedem este vínculo.')
    if (db.guardianships.some((g) => g.kind === 'comissao' && g.holderId === c.userId && g.subjectId === target.id && ['pendente', 'ativo'].includes(g.status))) throw new Invalid('Pedido já enviado ou vínculo já ativo.')
    const g = db.grants.find((x) => x.personId === c.userId && x.profile === 7)
    db.guardianships = [...db.guardianships, { id: c.uid('gd'), kind: 'comissao', holderId: c.userId, subjectId: target.id, relation: `${g?.data?.profissao ?? 'Profissional'} da equipe`, powers: ['ver_treinos', 'ver_execucoes'], start: today(c), status: 'pendente' }]
  }
  audit(db, c, 'Pediu vínculo com atleta', target.name, a.kind === 'treinador' ? 'Treinador' : 'Profissional auxiliar')
  notify(db, c, isMinor(target) && guardiansOf(db, target.id).length ? guardiansOf(db, target.id) : [target.id], { kind: 'cadastro', title: `${nameOf(db, c.userId)} pediu para acompanhar ${target.name.split(' ')[0]}`, body: 'Abra para aceitar ou recusar.', route: { name: 'vinculos' } })
}

export function answerLink(db: Db, c: ActionCtx, a: { id: string; accept: boolean }) {
  const ctx = pctx(db, c)
  const v = db.vinculos.find((x) => x.id === a.id && x.coachStatus === 'pendente')
  const g = db.guardianships.find((x) => x.id === a.id && x.kind === 'comissao' && x.status === 'pendente')
  const subject = must(v?.personId ?? g?.subjectId, 'Pedido')
  const person = must(db.people.find((p) => p.id === subject), 'Pessoa')
  // Menor de idade: só o responsável decide.
  need(P.isGuardianOf(ctx, subject) || (subject === c.userId && !isMinor(person)), isMinor(person) ? 'Quem aceita é o responsável legal.' : 'Só o atleta aceita este pedido.')
  if (v) db.vinculos = db.vinculos.map((x) => (x.id === v.id ? { ...x, coachId: a.accept ? x.coachId : undefined, coachStatus: a.accept ? 'ativo' : undefined, history: [...x.history, hist(c, x.status, x.status, a.accept ? `Treinador aceito: ${nameOf(db, x.coachId)}` : 'Pedido de treinador recusado')] } : x))
  if (g) db.guardianships = db.guardianships.map((x) => (x.id === g.id ? { ...x, status: a.accept ? 'ativo' : 'rejeitado' } : x))
  const asker = v?.coachId ?? g?.holderId
  audit(db, c, a.accept ? 'Aceitou acompanhamento' : 'Recusou acompanhamento', person.name, nameOf(db, asker))
  if (asker) notify(db, c, [asker], { kind: 'cadastro', title: a.accept ? 'Pedido aceito' : 'Pedido recusado', body: person.name, route: { name: 'vinculos' } })
}

/** O treinador informa o peso do iniciante (não há pesagem oficial). Atleta: só pela pesagem oficial da competição. */
export function reportWeight(db: Db, c: ActionCtx, a: { personId: string; kg: number }) {
  need(P.isCoachOf(pctx(db, c), a.personId), 'Só o treinador vinculado informa o peso.')
  need(db.grants.some((g) => g.personId === a.personId && g.profile === 3 && g.status === 'ativo'), 'O peso do atleta vem da pesagem oficial da competição.')
  const kg = Math.round(Number(a.kg) * 10) / 10
  if (!(kg >= 15 && kg <= 250)) throw new Invalid('Peso inválido.')
  db.people = db.people.map((p) => (p.id === a.personId ? { ...p, weight: { kg, at: c.now, by: c.userId, source: 'treinador' } } : p))
  audit(db, c, 'Informou peso do iniciante', nameOf(db, a.personId), `${String(kg).replace('.', ',')} kg`)
}

// ---------------- Perfis, cargos e setores ----------------

const UNIQUE = ['Supervisor', 'Auxiliar']
function checkCargo(db: Db, sectorId?: string, cargo?: string) {
  const s = must(db.sectors.find((x) => x.id === sectorId), 'Setor')
  const name = clean(cargo, 60)
  if (!name || ![...UNIQUE, ...(s.cargos ?? [])].includes(name)) throw new Invalid('Escolha um cargo do setor.')
  if (UNIQUE.includes(name) && db.grants.some((g) => g.profile === 2 && g.status === 'ativo' && g.sectorId === sectorId && g.cargo === name)) throw new Invalid(`O setor ${s.name} já tem ${name}.`)
  return name
}

export function addCargo(db: Db, c: ActionCtx, a: { sectorId: string; name: string }) {
  need(P.isGestor(pctx(db, c)), 'Só o Gestor cria cargos.')
  const s = must(db.sectors.find((x) => x.id === a.sectorId), 'Setor')
  const name = clean(a.name, 60)
  if (name.length < 3) throw new Invalid('Escreva o nome do cargo.')
  if ([...UNIQUE, ...(s.cargos ?? [])].some((x) => x.toLowerCase() === name.toLowerCase())) throw new Invalid('Este cargo já existe no setor.')
  db.sectors = db.sectors.map((x) => (x.id === s.id ? { ...x, cargos: [...(x.cargos ?? []), name] } : x))
  audit(db, c, 'Criou cargo', name, s.name)
}

export function grantRole(db: Db, c: ActionCtx, a: { personId: string; profile: ProfileId; institutionId: string; sectorId?: string; cargo?: string; data?: Record<string, string> }) {
  need(P.canGrantRoles(pctx(db, c)), 'Só a gestão concede funções.')
  need(a.personId !== c.userId, 'Ninguém altera as próprias funções.')
  must(db.people.find((p) => p.id === a.personId), 'Pessoa')
  const cargo = a.profile === 2 ? checkCargo(db, a.sectorId, a.cargo) : undefined
  db.grants = [...db.grants, { id: c.uid('g'), personId: a.personId, profile: a.profile, institutionId: a.institutionId, sectorId: a.sectorId, cargo, data: cleanData(a.profile, a.data), status: 'ativo', start: today(c), grantedBy: c.userId, history: [hist(c, 'ativo')] }]
  if (a.profile <= 7) ensureDocs(db, c, a.personId)
  audit(db, c, 'Concedeu perfil', nameOf(db, a.personId), `Perfil ${a.profile}${a.sectorId ? ' · ' + db.sectors.find((s) => s.id === a.sectorId)?.name : ''}${cargo ? ' · ' + cargo : ''}`)
}

export function setGrantStatus(db: Db, c: ActionCtx, a: { grantId: string; to: Situacao; reason?: string }) {
  need(P.canGrantRoles(pctx(db, c)), 'Só a gestão altera funções.')
  const g = must(db.grants.find((x) => x.id === a.grantId), 'Função')
  need(g.personId !== c.userId, 'Ninguém altera as próprias funções.')
  if (a.to === 'ativo' && g.profile === 2) checkCargo({ ...db, grants: db.grants.filter((x) => x.id !== g.id) }, g.sectorId, g.cargo)
  db.grants = db.grants.map((x) => (x.id === a.grantId ? { ...x, status: a.to, end: a.to === 'inativo' ? today(c) : x.end, history: [...x.history, hist(c, a.to, x.status, a.reason)] } : x))
  audit(db, c, a.to === 'inativo' ? 'Revogou perfil' : `Perfil ${a.to}`, nameOf(db, g.personId), `Perfil ${g.profile}${a.reason ? ' · ' + a.reason : ''}`)
}

export function invitePerson(db: Db, c: ActionCtx, a: { id?: string; name: string; email: string; profile: ProfileId; institutionId: string; sectorId?: string; cargo?: string; data?: Record<string, string>; role?: string }) {
  const ctx = pctx(db, c)
  need(P.canReviewRegistrations(ctx), 'Só a CBLP convida pessoas.')
  if ((a.profile === 1 || a.profile === 2) && !P.has(ctx, 1)) throw new Forbidden('Só o gestor inclui pessoas na gestão ou na equipe interna.')
  const email = clean(a.email, 160).toLowerCase()
  if (!validEmail(email) || !fullName(a.name)) throw new Invalid('Informe nome completo e e-mail.')
  refuseDuplicate(db, { email })
  const inst = must(db.institutions.find((i) => i.id === a.institutionId), 'Instituição')
  if (a.profile <= 2) {
    const miss = fieldProblems(a.profile, a.data)
    if (miss.length) throw new Invalid(`Falta preencher: ${miss.join(', ')}.`)
  }
  const cargo = a.profile === 2 ? checkCargo(db, a.sectorId, a.cargo) : undefined
  if (a.profile === 8) need(inst.type === 'federacao', 'Escolha uma federação.')
  if (a.profile === 9) need(inst.type !== 'federacao' && inst.type !== 'confederacao', 'Escolha uma entidade.')
  const id = a.id && /^p_[a-z0-9]{6,}$/.test(a.id) && !db.people.some((p) => p.id === a.id) ? a.id : c.uid('p')
  const cblpId = nextCblpId(db)
  // O convite dá acesso, mas o cadastro só fica ativo depois de completo e conferido pela Secretaria.
  const now = a.profile === 1 || a.profile === 2 || a.profile === 8 || a.profile === 9
  const st: Situacao = a.profile >= 8 && inst.status === 'ativo' ? 'ativo' : 'complementacao'
  db.people = [...db.people, { id, name: clean(a.name, 120), birth: '', email, phone: '', city: '', uf: inst.uf, cblpId, status: st, statusHistory: [hist(c, st, undefined, st === 'ativo' ? 'Convite da CBLP' : 'Convite da CBLP: complete seus dados e documentos')], createdAt: c.now, avatarHue: hueOf(cblpId), mfaEnabled: now }]
  db.grants = [...db.grants, { id: c.uid('g'), personId: id, profile: a.profile, institutionId: a.institutionId, sectorId: a.profile === 2 ? a.sectorId : undefined, cargo, data: cleanData(a.profile, a.data), scope: a.profile <= 2 ? 'nacional' : undefined, status: now ? 'ativo' : 'pendente', start: today(c), grantedBy: c.userId, history: [hist(c, now ? 'ativo' : 'pendente', undefined, 'Convite')] }]
  if (a.profile >= 8) db.representations = [...db.representations, { id: c.uid('r'), personId: id, institutionId: a.institutionId, role: clean(a.role ?? 'Representante', 60), powers: defaultPowers(db, a.institutionId), start: today(c), status: 'ativo' }]
  if (KIND_OF[a.profile]) db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: id, kind: KIND_OF[a.profile]!, institutionId: a.institutionId, start: today(c), status: 'pendente', history: [hist(c, 'pendente', undefined, 'Convite')], requestedAt: c.now }]
  if (a.profile <= 7) ensureDocs(db, c, id)
  audit(db, c, 'Convidou pessoa', clean(a.name, 120), `Perfil ${a.profile} · ${instShort(db, a.institutionId)}${cargo ? ` · ${db.sectors.find((s) => s.id === a.sectorId)?.name}, ${cargo}` : ''}`)
  return id
}

// ---------------- Documentos ----------------

export function upsertDocument(db: Db, c: ActionCtx, d: { docId?: string; id?: string; ownerKind: DocumentRec['ownerKind']; ownerId: string; type: string; fileName: string; size: number; fileId?: string; validUntil?: string; restricted?: boolean; note?: string }) {
  const ctx = pctx(db, c)
  const existing = d.docId ? must(db.documents.find((x) => x.id === d.docId), 'Documento') : undefined
  const ownerKind = existing?.ownerKind ?? d.ownerKind, ownerId = existing?.ownerId ?? d.ownerId
  if (ownerKind === 'pessoa') need(ownerId === c.userId || P.isGuardianOf(ctx, ownerId) || P.canReviewPerson(ctx, ownerId), 'Você só envia documentos seus ou de quem representa.')
  else if (ownerKind === 'instituicao') need(P.canReviewRegistrations(ctx) || db.representations.some((r) => r.personId === c.userId && r.institutionId === ownerId && (r.status === 'ativo' || r.status === 'pendente')), 'Só representantes enviam documentos da instituição.')
  else need(P.isStaff(ctx))
  if (!(d.size > 0 && d.size <= 10 * 1024 * 1024)) throw new Invalid('Arquivo vazio ou maior que 10 MB.')
  if (d.validUntil && !validDate(d.validUntil)) throw new Invalid('Validade inválida.')
  const file = { fileName: clean(d.fileName, 160), size: d.size, at: c.now, by: c.userId, note: d.note ? clean(d.note, 200) : undefined, fileId: d.fileId }
  const id = existing?.id ?? (d.id && !db.documents.some((x) => x.id === d.id) ? d.id : c.uid('doc'))
  if (existing) {
    const v = (existing.versions.at(-1)?.v ?? 0) + 1
    db.documents = db.documents.map((x) => (x.id === existing.id ? { ...x, status: 'em_analise', validUntil: d.validUntil ?? x.validUntil, versions: [...x.versions, { v, ...file }], reviewNote: undefined } : x))
  } else {
    db.documents = [...db.documents, { id, ownerKind, ownerId, type: clean(d.type, 80), status: 'em_analise', validUntil: d.validUntil, restricted: d.restricted, versions: [{ v: 1, ...file }] }]
  }
  const rec = db.documents.find((x) => x.id === id)!
  logDoc(db, c, 'enviou', rec)
  audit(db, c, 'Enviou documento', rec.type, file.fileName)
  notify(db, c, staffOf(db, secretaria), { kind: 'documento', title: 'Documento para conferir', body: `${rec.type} — ${ownerKind === 'pessoa' ? nameOf(db, ownerId) : instShort(db, ownerId)}`, route: ownerKind === 'instituicao' ? { name: 'instituicao', id: ownerId } : { name: 'pessoa', id: ownerId } })
  return id
}

export function reviewDocument(db: Db, c: ActionCtx, a: { docId: string; to: DocumentRec['status']; note?: string }) {
  const d = must(db.documents.find((x) => x.id === a.docId), 'Documento')
  need(d.ownerKind === 'instituicao' ? P.canReviewInstitution(pctx(db, c), d.ownerId) : P.canReviewPerson(pctx(db, c), d.ownerId), 'Só a Secretaria confere documentos, e ninguém confere os próprios.')
  if (a.to !== 'aprovado' && a.to !== 'rejeitado') throw new Invalid('Decisão inválida.')
  if (!d.versions.length) throw new Invalid('Nenhum arquivo foi enviado ainda.')
  if (a.to === 'rejeitado' && !clean(a.note)) throw new Invalid('Diga o que precisa ser corrigido.')
  if (a.to === 'aprovado' && d.validUntil && d.validUntil < today(c)) throw new Invalid('A validade deste documento já passou.')
  db.documents = db.documents.map((x) => (x.id === a.docId ? { ...x, status: a.to, reviewNote: a.note ? clean(a.note, 500) : undefined, reviewedBy: c.userId } : x))
  logDoc(db, c, 'conferiu', d)
  audit(db, c, `Documento ${a.to}`, d.type, [d.ownerKind === 'pessoa' ? nameOf(db, d.ownerId) : instShort(db, d.ownerId), a.note].filter(Boolean).join(' · '))
  if (a.to === 'aprovado') renew(db, c, d)
  const owners = d.ownerKind === 'pessoa' ? [d.ownerId, ...guardiansOf(db, d.ownerId)] : repsOf(db, d.ownerId)
  notify(db, c, owners, { kind: 'documento', title: a.to === 'aprovado' ? `${d.type} aprovado` : `${d.type} precisa ser reenviado`, body: a.note ?? 'Veja os detalhes no app.', route: d.ownerKind === 'pessoa' ? { name: 'documentos' } : { name: 'minha-instituicao', id: d.ownerId } })
}

/** Documento com validade nova: atualiza o perfil e reativa o registro vencido. */
function renew(db: Db, c: ActionCtx, d: DocumentRec) {
  if (d.type === DOC.passport) db.people = db.people.map((p) => (p.id === d.ownerId ? { ...p, pendencies: p.passport ? (p.pendencies ?? []).filter((x) => x !== 'Passaporte') : p.pendencies } : p))
  if (!d.validUntil) return
  if (d.ownerKind === 'instituicao') {
    const i = db.institutions.find((x) => x.id === d.ownerId)
    if (i && d.type === DOC.certs) db.institutions = db.institutions.map((x) => (x.id === i.id ? { ...x, data: { ...x.data, certidoesValidade: d.validUntil! } } : x))
    if (i && (d.type === DOC.affiliationCblp || d.type === DOC.affiliationFed)) db.institutions = db.institutions.map((x) => (x.id === i.id ? { ...x, affiliation: { status: x.status, validUntil: d.validUntil! } } : x))
    const n = db.institutions.find((x) => x.id === d.ownerId)
    if (n?.status === 'vencido' && !((n.data?.certidoesValidade ?? '9') < today(c)) && !((n.affiliation?.validUntil ?? '9') < today(c))) putStatus(db, c, { kind: 'instituicao', id: n.id }, 'ativo', 'Documento renovado')
    return
  }
  const p = db.people.find((x) => x.id === d.ownerId)
  if (!p) return
  let revived = false
  db.grants = db.grants.map((g) => {
    if (g.personId !== p.id) return g
    const def = personDocs(p, g.profile).find((x) => x.type === d.type && x.validKey)
    if (!def) return g
    const data = { ...g.data, [def.validKey!]: d.validUntil! }
    const ok = g.status === 'vencido' && !PROFILE_FIELDS[g.profile].some((f) => f.expires && data[f.key] && data[f.key] < today(c))
    if (ok) revived = true
    return { ...g, data, ...(ok ? { status: 'ativo' as const, history: [...g.history, hist(c, 'ativo', 'vencido', 'Documento renovado')] } : {}) }
  })
  if (revived && p.status === 'vencido') putStatus(db, c, { kind: 'pessoa', id: p.id }, 'ativo', 'Documento renovado')
}

/** Abertura ou download de um documento: quem, quando e qual. No servidor é registrado na entrega do arquivo. */
export function logDocAccess(db: Db, c: ActionCtx, a: { docId: string; action: 'visualizou' | 'baixou' }) {
  const d = must(db.documents.find((x) => x.id === a.docId), 'Documento')
  need(P.canViewDocument(pctx(db, c), d), 'Você não pode abrir este documento.')
  logDoc(db, c, a.action === 'baixou' ? 'baixou' : 'visualizou', d)
}

// ---------------- Aceites LGPD ----------------

export function acceptTerms(db: Db, c: ActionCtx, a: { personId: string; versions: Partial<Record<TermoId, string>>; signer?: { name: string; cpf: string; relation: string }; imageYears?: number }) {
  const ctx = pctx(db, c)
  const p = must(db.people.find((x) => x.id === a.personId), 'Pessoa')
  const guardian = P.isGuardianOf(ctx, p.id)
  need(p.id === c.userId || guardian, 'Só o titular ou o responsável aceita os termos.')
  const minor = isMinor(p)
  let signer: Consent['signer']
  if (minor) {
    const link = db.guardianships.find((g) => g.holderId === c.userId && g.subjectId === p.id && g.kind === 'responsavel')
    if (guardian) { const me = db.people.find((x) => x.id === c.userId)!; const cpf = me.cpf ?? a.signer?.cpf ?? p.guardian?.cpf ?? ''; signer = { name: me.name, cpf, relation: link?.relation ?? 'Responsável', personId: me.id } }
    else if (a.signer) signer = { name: clean(a.signer.name, 120), cpf: clean(a.signer.cpf, 20), relation: clean(a.signer.relation, 30) }
    if (a.versions.responsavel) {
      if (!guardian && guardiansOf(db, p.id).length) throw new Forbidden('Quem consente é o responsável legal, pela conta dele.')
      if (!signer || !fullName(signer.name) || !validCpf(signer.cpf) || !signer.relation) throw new Invalid('Informe nome, CPF e parentesco do responsável.')
    }
  } else if (a.versions.responsavel) throw new Invalid('Este consentimento é só para menores de 18 anos.')
  const g = mainGrant(db, p.id)
  const inst = db.representations.find((r) => r.personId === p.id && r.status !== 'inativo')?.institutionId
  const kinds = (Object.keys(a.versions) as TermoId[]).filter((k) => a.versions[k])
  if (!kinds.length) throw new Invalid('Marque os termos para aceitar.')
  kinds.forEach((kind) => {
    needVersion(a.versions[kind], kind)
    addConsent(db, c, { personId: p.id, kind, version: TERMOS[kind].version, profile: g?.profile, document: p.cpf ?? p.passport, institutionId: g && g.profile >= 8 ? inst : undefined, signer, years: kind === 'imagem' ? Math.min(Math.max(Number(a.imageYears) || 1, 1), 20) : undefined })
  })
  audit(db, c, 'Aceitou termos (LGPD)', p.name, kinds.map((k) => `${TERMOS[k].title} ${TERMOS[k].version}`).join(' · '))
}

export function revokeConsent(db: Db, c: ActionCtx, a: { id: string; reason: string }) {
  const ct = must(db.consents.find((x) => x.id === a.id), 'Aceite')
  const ctx = pctx(db, c)
  need(ct.personId === c.userId || P.isGuardianOf(ctx, ct.personId), 'Só o titular ou o responsável revoga o aceite.')
  if (ct.kind === 'responsavel') need(ct.personId !== c.userId || !guardiansOf(db, ct.personId).length, 'Quem revoga é o responsável legal.')
  if (ct.revokedAt) return
  if (clean(a.reason).length < 3) throw new Invalid('Informe o motivo.')
  // O registro do aceite não muda: só recebe a data e o motivo da revogação.
  db.consents = db.consents.map((x) => (x.id === a.id ? { ...x, revokedAt: c.now, revokeReason: clean(a.reason, 300) } : x))
  audit(db, c, 'Revogou consentimento', nameOf(db, ct.personId), TERMOS[ct.kind].title)
  if (ct.kind !== 'imagem') {
    putStatus(db, c, { kind: 'pessoa', id: ct.personId }, 'suspenso', `${TERMOS[ct.kind].title} revogado`)
    notify(db, c, [ct.personId, ...guardiansOf(db, ct.personId)], { kind: 'cadastro', title: 'Cadastro suspenso', body: `${TERMOS[ct.kind].title} revogado`, route: { name: 'meu-cadastro' } })
  }
  notify(db, c, [...staffOf(db, secretaria), ...staffOf(db, P.SETOR.juridico)], { kind: 'cadastro', title: 'Consentimento revogado', body: `${nameOf(db, ct.personId)} · ${TERMOS[ct.kind].title}`, route: { name: 'pessoa', id: ct.personId } })
}

// ---------------- Lote e instituições pela CBLP ----------------

export function importBatch(db: Db, c: ActionCtx, a: { report: Omit<ImportReport, 'id' | 'at' | 'by'>; people: { name: string; birth: string; email: string; cpf?: string; category?: string }[] }) {
  const ctx = pctx(db, c)
  need(P.canImport(ctx))
  const scope = P.scopeInstitutionIds(ctx)
  need(scope === 'all' || scope.includes(a.report.institutionId), 'Instituição fora do seu âmbito.')
  if (a.people.length > 2000) throw new Invalid('Lote muito grande: divida em arquivos de até 2.000 linhas.')
  const uf = db.institutions.find((x) => x.id === a.report.institutionId)?.uf ?? ''
  const why = 'Importação em lote: complete os dados e envie os documentos'
  a.people.forEach((np) => {
    if (!clean(np.name) || !validDate(np.birth)) return
    const cpf = np.cpf && validCpf(np.cpf) ? clean(np.cpf, 20) : undefined
    // CPF ou e-mail já cadastrado: a linha não cria uma segunda pessoa.
    if (db.people.some((p) => same(p.cpf, cpf) || (np.email && p.email.toLowerCase() === clean(np.email, 160).toLowerCase()))) return
    const id = c.uid('p')
    const cblpId = nextCblpId(db)
    // Importação nunca ativa ninguém: falta o aceite, os documentos e a conferência da Secretaria.
    db.people = [...db.people, { id, name: clean(np.name, 120), birth: np.birth, email: clean(np.email, 160).toLowerCase(), phone: '', city: '', uf, cpf, cblpId, status: 'complementacao', statusHistory: [hist(c, 'complementacao', undefined, why)], createdAt: c.now, avatarHue: hueOf(cblpId) }]
    db.grants = [...db.grants, { id: c.uid('g'), personId: id, profile: 4, institutionId: a.report.institutionId, status: 'pendente', start: today(c), history: [hist(c, 'pendente', undefined, 'Importação em lote')] }]
    db.vinculos = [...db.vinculos, { id: c.uid('v'), personId: id, kind: 'atleta', institutionId: a.report.institutionId, start: today(c), status: 'pendente', history: [hist(c, 'pendente', undefined, 'Importação em lote')], requestedAt: c.now }]
    ensureDocs(db, c, id)
  })
  db.imports = [{ ...a.report, fileName: clean(a.report.fileName, 160), id: c.uid('imp'), at: c.now, by: c.userId }, ...db.imports]
  audit(db, c, 'Importou cadastros em lote', a.report.fileName, `${a.report.accepted} aceitos · ${a.report.rejected} rejeitados · ${a.report.review} em revisão`)
  notify(db, c, staffOf(db, secretaria), { kind: 'cadastro', title: 'Lote importado', body: `${a.report.accepted + a.report.review} cadastros de ${instShort(db, a.report.institutionId)}`, route: { name: 'cadastros' } })
}

export function createInstitution(db: Db, c: ActionCtx, a: { id?: string; name: string; shortName: string; type: Institution['type']; cnpj?: string; uf: string; city: string; parentId?: string; email?: string; phone?: string; affiliationUntil?: string }) {
  const ctx = pctx(db, c)
  const cblp = P.canReviewRegistrations(ctx)
  const scope = P.scopeInstitutionIds(ctx)
  if (a.type === 'confederacao') throw new Forbidden('Já existe a confederação.')
  if (a.type === 'federacao') need(cblp, 'Só a CBLP cadastra federações.')
  else need(cblp || (P.has(ctx, 8) && !!a.parentId && scope !== 'all' && scope.includes(a.parentId)), 'Cadastre entidades só na sua federação.')
  if (clean(a.name).length < 3 || clean(a.shortName).length < 2 || !/^[A-Z]{2}$/.test(a.uf)) throw new Invalid('Preencha nome, sigla e UF.')
  if (a.cnpj && !validCnpj(a.cnpj)) throw new Invalid('CNPJ inválido.')
  if (a.cnpj && db.institutions.some((i) => same(i.cnpj, a.cnpj))) throw new Invalid('Já existe instituição com este CNPJ.')
  const parentId = a.type === 'federacao' ? db.institutions.find((i) => i.type === 'confederacao')?.id : a.parentId
  if (a.type !== 'federacao') need(db.institutions.some((i) => i.id === parentId && i.type === 'federacao'), 'Escolha a federação.')
  const id = a.id && /^i_[a-z0-9]{6,}$/.test(a.id) && !db.institutions.some((i) => i.id === a.id) ? a.id : c.uid('i')
  // Criada pela CBLP já fica em uso; os documentos aparecem como pendentes até o representante enviar.
  const st: Situacao = cblp ? 'ativo' : 'pendente'
  db.institutions = [...db.institutions, { id, name: clean(a.name, 160), shortName: clean(a.shortName, 40), type: a.type, cnpj: a.cnpj ? clean(a.cnpj, 20) : undefined, uf: a.uf, city: clean(a.city, 80), parentId, email: a.email ? clean(a.email, 160) : undefined, phone: a.phone ? clean(a.phone, 40) : undefined, status: st, affiliation: a.affiliationUntil ? { status: st, validUntil: a.affiliationUntil } : undefined, linkConfirmed: { at: c.now, by: c.userId }, history: [hist(c, st)], createdAt: c.now }]
  db.documents = [...db.documents, ...institutionDocs(institutionProfile({ type: a.type })).map((d): DocumentRec => ({ id: c.uid('doc'), ownerKind: 'instituicao', ownerId: id, type: d.type, status: 'pendente', required: true, versions: [] }))]
  audit(db, c, 'Cadastrou instituição', clean(a.shortName, 40), `${a.type} · ${a.city}/${a.uf}`)
  if (!cblp) notify(db, c, staffOf(db, secretaria), { kind: 'cadastro', title: 'Instituição aguardando análise', body: clean(a.name, 120), route: { name: 'instituicao', id } })
  return id
}

/** Renovação de filiação registrada pela Secretaria. */
export function renewAffiliation(db: Db, c: ActionCtx, a: { id: string; until: string }) {
  need(P.canReviewInstitution(pctx(db, c), a.id), 'Só a Secretaria renova a filiação.')
  const inst = must(db.institutions.find((i) => i.id === a.id), 'Instituição')
  if (!validDate(a.until) || a.until <= today(c)) throw new Invalid('Escolha uma data futura.')
  db.institutions = db.institutions.map((i) => (i.id === a.id ? { ...i, affiliation: { status: i.status === 'vencido' ? 'ativo' : i.status, validUntil: a.until } } : i))
  if (inst.status === 'vencido' && !((inst.data?.certidoesValidade ?? '9') < today(c))) putStatus(db, c, { kind: 'instituicao', id: a.id }, 'ativo', 'Filiação renovada')
  audit(db, c, 'Renovou filiação', inst.shortName, `Até ${a.until}`)
}
