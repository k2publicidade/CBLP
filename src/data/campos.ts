// Campos e documentos exigidos em cada cadastro (documento "Sistema CBLP, parte 1").
// Telas e servidor usam esta mesma tabela: o que a tela pede é o que a regra confere.
import type { DocumentRec, Institution, Person, ProfileId, RoleGrant } from './types'
import { age } from './util'

export interface FieldDef {
  key: string
  label: string
  kind?: 'text' | 'date' | 'select'
  options?: string[]
  required?: boolean
  hint?: string
  /** Validade: quando passa, o registro do perfil vence. */
  expires?: boolean
}

export const DOC = {
  id: 'Documento de identidade (frente e verso)',
  passport: 'Passaporte (página de identificação)',
  guardianId: 'Documento do responsável (frente e verso)',
  guardianship: 'Termo de guarda ou tutela',
  medical: 'Atestado médico ou declaração de saúde',
  photo: 'Foto da carteirinha',
  cref: 'Registro CREF',
  coach: 'Certificado de treinador (CBLP ou IWF)',
  doping: 'Certificado do curso antidopagem',
  referee: 'Comprovante de capacitação de árbitro',
  council: 'Registro no conselho profissional',
  act: 'Ato de nomeação ou ata',
  alvara: 'Alvará',
  statute: 'Estatuto ou contrato social',
  logo: 'Logo ou foto da instituição',
  repId: 'Documento do representante legal (frente e verso)',
  election: 'Ata de eleição',
  certs: 'Certidões',
  affiliationCblp: 'Comprovante de filiação à CBLP',
  affiliationFed: 'Comprovante de filiação à federação',
} as const

export const CONSELHOS = ['CRM', 'CREFITO', 'CRN', 'CRP', 'CREF']
export const NIVEL_ARBITRO = ['Estadual', 'Nacional', 'IWF']

export const PROFILE_FIELDS: Record<ProfileId, FieldDef[]> = {
  1: [
    { key: 'cargo', label: 'Cargo', required: true },
    { key: 'ato', label: 'Ato de nomeação ou ata', required: true },
    { key: 'mandatoInicio', label: 'Início do mandato', kind: 'date', required: true },
    { key: 'mandatoFim', label: 'Fim do mandato', kind: 'date', required: true },
  ],
  2: [
    { key: 'tipoVinculo', label: 'Tipo de vínculo', kind: 'select', options: ['CLT', 'Prestador de serviço', 'Estágio', 'Voluntário', 'Cedido'], required: true },
    { key: 'admissao', label: 'Data de admissão', kind: 'date', required: true },
  ],
  3: [{ key: 'atestadoValidade', label: 'Validade do atestado ou declaração', kind: 'date', required: true, expires: true }],
  4: [
    { key: 'atestadoValidade', label: 'Validade do atestado médico', kind: 'date', required: true, expires: true },
    { key: 'antidopagemValidade', label: 'Validade do curso antidopagem', kind: 'date', required: true },
    { key: 'idIwf', label: 'ID IWF', hint: 'Se já tiver' },
  ],
  5: [
    { key: 'cref', label: 'Registro CREF', required: true },
    { key: 'crefValidade', label: 'Validade do CREF', kind: 'date', required: true, expires: true },
    { key: 'formacao', label: 'Formação', required: true },
    { key: 'certificacao', label: 'Nível de certificação', kind: 'select', options: ['CBLP Nível 1', 'CBLP Nível 2', 'CBLP Nível 3', 'IWF Nível 1', 'IWF Nível 2', 'IWF Nível 3'], required: true },
    { key: 'antidopagemValidade', label: 'Validade do curso antidopagem', kind: 'date', required: true },
  ],
  6: [
    { key: 'nivel', label: 'Nível', kind: 'select', options: NIVEL_ARBITRO, required: true },
    { key: 'exame', label: 'Data do exame', kind: 'date', required: true },
    { key: 'nivelValidade', label: 'Validade do nível', kind: 'date', required: true, expires: true },
    { key: 'antidopagemValidade', label: 'Validade do curso antidopagem', kind: 'date', required: true },
  ],
  7: [
    { key: 'profissao', label: 'Profissão', required: true },
    { key: 'conselho', label: 'Conselho', kind: 'select', options: CONSELHOS, required: true },
    { key: 'conselhoNumero', label: 'Número no conselho', required: true },
    { key: 'conselhoUf', label: 'UF do conselho', required: true },
  ],
  8: [
    { key: 'mandatoInicio', label: 'Início do mandato da diretoria', kind: 'date', required: true },
    { key: 'mandatoFim', label: 'Fim do mandato da diretoria', kind: 'date', required: true },
    { key: 'certidoesValidade', label: 'Validade das certidões', kind: 'date', required: true, expires: true },
  ],
  9: [
    { key: 'localTreino', label: 'Local de treino', required: true },
    { key: 'responsavelTecnico', label: 'Treinador responsável técnico', required: true },
  ],
}

export interface DocDef { type: string; required: boolean; restricted?: boolean; /** Campo do perfil que guarda a validade. */ validKey?: string; /** A falta não impede a aprovação: fica como pendência. */ waivable?: boolean }

export const isMinor = (p: { birth: string }) => /^\d{4}-/.test(p.birth) && age(p.birth) < 18

type PersonLike = Pick<Person, 'birth' | 'guardian'>

/** Documentos do cadastro de pessoa física, conforme idade, responsável e perfil. */
export function personDocs(p: PersonLike, profile: ProfileId): DocDef[] {
  const out: DocDef[] = [{ type: DOC.photo, required: true }, { type: DOC.id, required: true }, { type: DOC.passport, required: true, waivable: true }]
  if (isMinor(p)) {
    out.push({ type: DOC.guardianId, required: true })
    if (p.guardian && !p.guardian.inParents) out.push({ type: DOC.guardianship, required: true })
  }
  if (profile === 1) out.push({ type: DOC.act, required: true })
  if (profile === 3 || profile === 4) out.push({ type: DOC.medical, required: true, restricted: true, validKey: 'atestadoValidade' })
  if (profile === 5) out.push({ type: DOC.cref, required: true, validKey: 'crefValidade' }, { type: DOC.coach, required: true })
  if (profile === 6) out.push({ type: DOC.referee, required: true, validKey: 'nivelValidade' })
  if (profile === 7) out.push({ type: DOC.council, required: true })
  if (profile === 4 || profile === 5 || profile === 6) out.push({ type: DOC.doping, required: true, validKey: 'antidopagemValidade' })
  return out
}

/** Documentos do cadastro de pessoa jurídica. */
export function institutionDocs(profile: 8 | 9): DocDef[] {
  const out: DocDef[] = [{ type: DOC.logo, required: true }, { type: DOC.alvara, required: true }, { type: DOC.statute, required: true }, { type: DOC.repId, required: true }]
  if (profile === 8) out.push({ type: DOC.election, required: true }, { type: DOC.certs, required: true, validKey: 'certidoesValidade' }, { type: DOC.affiliationCblp, required: true })
  else out.push({ type: DOC.affiliationFed, required: true })
  return out
}

export const institutionProfile = (i: Pick<Institution, 'type'>): 8 | 9 => (i.type === 'federacao' ? 8 : 9)

export interface CheckItem { key: string; label: string }

/** O que a Secretaria confere antes de aprovar. */
export function personChecklist(p: PersonLike, profile?: ProfileId): CheckItem[] {
  const out: CheckItem[] = [{ key: 'identidade', label: 'Documento de identidade legível, válido e do titular (nome, nascimento, CPF e foto batem)' }]
  if (isMinor(p)) out.push(
    { key: 'responsavel', label: 'Documento do responsável conferido' },
    { key: 'vinculo_menor', label: 'Vínculo com o menor comprovado (filiação no documento ou termo de guarda ou tutela)' },
    { key: 'consentimento', label: 'Consentimento do responsável registrado' },
  )
  if (profile) out.push({ key: 'perfil', label: 'Documentos próprios do perfil conferidos' })
  return out
}
export const INSTITUTION_CHECKLIST: CheckItem[] = [
  { key: 'cnpj', label: 'CNPJ e razão social batem com o estatuto ou contrato social' },
  { key: 'representante', label: 'Representante legal conferido (documento, CPF e poderes na ata ou no estatuto)' },
  { key: 'documentos', label: 'Alvará, filiação e demais documentos legíveis e válidos' },
]

export const latestDoc = (docs: DocumentRec[], ownerId: string, type: string) => docs.filter((d) => d.ownerId === ownerId && d.type === type).at(-1)

/** Texto do valor de um campo de perfil. */
export const grantValue = (g: RoleGrant | undefined, key: string) => g?.data?.[key] ?? ''
