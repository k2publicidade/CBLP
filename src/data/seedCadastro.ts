// Completa os dados de demonstração com o que o cadastro de perfis exige: identificação, campos de cada perfil,
// documentos, aceites LGPD, equipe dos setores, competições, mensagens e atendimentos. Tudo fictício.
import type { AccessEntry, Attendance, Competition, Consent, DocumentRec, Entry, Guardianship, Institution, Message, Person, Representation, RoleGrant, TermoId, Vinculo } from './types'
import * as B from './seed'
import { DOC, institutionDocs, institutionProfile, isMinor, personDocs } from './campos'
import { TERMOS } from './termos'
import { rel, relDate } from './util'

export * from './seed'

/** Números com dígito verificador certo, em faixas que não pertencem a ninguém. */
const check = (d: string, w: number[]) => { const r = [...d].reduce((a, n, i) => a + Number(n) * w[i], 0) % 11; return String(r < 2 ? 0 : 11 - r) }
export function demoCpf(n: number): string {
  let d = String(100 + n).padStart(9, '0')
  d += check(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]); d += check(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}
export function demoCnpj(n: number): string {
  let d = `99000${String(n).padStart(3, '0')}0001`
  d += check(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]); d += check(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

const staff = (id: string, name: string, birth: string, gender: 'F' | 'M', n: number, hue: number): Person => ({
  id, name, birth, gender, email: `${id.slice(2)}@cblp.org.br`, phone: `(21) 99800-${1000 + n}`, city: 'Rio de Janeiro', uf: 'RJ', cblpId: `CBLP-0001${20 + n}`, status: 'ativo',
  statusHistory: [{ at: rel(-300), by: 'p_marcos', to: 'ativo' }], createdAt: rel(-300), avatarHue: hue, mfaEnabled: true,
})
const newPeople: Person[] = [
  staff('p_renato', 'Renato Bastos', '1970-05-20', 'M', 1, 235),
  staff('p_igor', 'Igor Paiva', '1990-02-11', 'M', 2, 95),
  staff('p_sonia', 'Sônia Freitas', '1981-08-03', 'F', 3, 40),
  staff('p_denise', 'Denise Amaral', '1979-12-15', 'F', 4, 0),
  staff('p_otavio', 'Otávio Reis', '1988-10-22', 'M', 5, 265),
  { id: 'p_yuri', name: 'Yuri Campos', birth: '1994-06-18', gender: 'M', email: 'yuri.campos@email.com', phone: '(21) 97123-4040', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-028031', status: 'em_analise', statusHistory: [{ at: rel(-6), by: 'p_yuri', to: 'pendente' }, { at: rel(-1), by: 'p_rafael', from: 'pendente', to: 'em_analise' }], createdAt: rel(-6), avatarHue: 120 },
  { id: 'p_sergio', name: 'Sérgio Lacerda', birth: '', email: 'contato@arariboia.org.br', phone: '(21) 97000-5151', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-028040', status: 'pendente', statusHistory: [{ at: rel(-1), by: 'p_sergio', to: 'pendente' }], createdAt: rel(-1), avatarHue: 310, mfaEnabled: true },
]

const PARENTS: Record<string, [string, string]> = { p_pedro: ['Cláudia Lima', 'Henrique Lima'], p_joao: ['Rosana Batista', 'Vítor Batista'] }
const WEIGHT: Record<string, [number, 'oficial' | 'treinador']> = { p_ana: [60.4, 'oficial'], p_lucas: [74.1, 'oficial'], p_mariana: [67.8, 'oficial'], p_bruno: [93.2, 'oficial'], p_pedro: [54.2, 'treinador'] }
const MOTHERS = ['Maria', 'Regina', 'Sandra', 'Lúcia', 'Helena', 'Vera', 'Teresa']
const FATHERS = ['José', 'Antônio', 'Paulo', 'Jorge', 'Luís', 'Sérgio', 'Mário']

export const seedPeople: Person[] = [...B.seedPeople, ...newPeople].map((p, i): Person => {
  const last = p.name.split(' ').at(-1)!
  const legalOnly = p.id === 'p_sergio' || p.id === 'p_claudia'
  const w = WEIGHT[p.id]
  const minor = isMinor(p)
  const base: Person = {
    ...p, cpf: p.id === 'p_camila2' ? undefined : demoCpf(i + 1), zip: p.zip ?? '24230-101', address: p.address ?? `Rua das Palmeiras, ${100 + i * 7} — Centro`,
    weight: w ? { kg: w[0], at: rel(w[1] === 'oficial' ? -45 : -9), by: w[1] === 'oficial' ? 'p_igor' : 'p_carlos', source: w[1] } : undefined,
  }
  if (legalOnly) return base
  return {
    ...base, rg: `${20 + (i % 9)}.${100 + i * 13}.${200 + i * 17}-${i % 10}`, rgIssuer: `SSP/${p.uf}`, birthplace: `${p.city}/${p.uf}`, nationality: 'Brasileira',
    parent1: PARENTS[p.id]?.[0] ?? `${MOTHERS[i % 7]} ${last}`, parent2: PARENTS[p.id]?.[1] ?? `${FATHERS[(i * 3) % 7]} ${last}`,
    passport: p.id === 'p_mariana' || p.id === 'p_ana' ? `FX${300100 + i}` : undefined,
    pendencies: p.status === 'ativo' && !['p_mariana'].includes(p.id) ? ['Passaporte'] : undefined,
    emergency: { name: PARENTS[p.id]?.[0] ?? `${MOTHERS[i % 7]} ${last}`, phone: `(21) 99111-${1200 + i}`, relation: 'Mãe' },
    guardian: minor ? { name: PARENTS[p.id]?.[0] ?? 'Rosana Batista', cpf: p.id === 'p_pedro' ? demoCpf(8) : demoCpf(80), relation: 'Mãe', phone: p.id === 'p_pedro' ? '(21) 99332-1100' : '(21) 95544-2211', email: p.id === 'p_pedro' ? 'claudia.lima@email.com' : 'familia.batista@email.com', inParents: true } : undefined,
    checklist: p.status === 'ativo' ? { identidade: true, perfil: true, ...(minor ? { responsavel: true, vinculo_menor: true, consentimento: true } : {}) } : undefined,
  }
})

const g = (id: string, personId: string, profile: RoleGrant['profile'], extra: Partial<RoleGrant>): RoleGrant => ({ id, personId, profile, institutionId: 'i_cblp', status: 'ativo', start: relDate(-300), scope: 'nacional', history: [{ at: rel(-300), by: 'p_marcos', to: 'ativo' }], ...extra })
const work = (dias: number, tipoVinculo = 'CLT') => ({ tipoVinculo, admissao: relDate(dias) })
const DATA: Record<string, Record<string, string>> = {
  g1: { cargo: 'Diretor-geral', ato: 'Ata da assembleia de eleição', mandatoInicio: relDate(-900), mandatoFim: relDate(560) },
  g2: work(-600), g3: work(-500), g3b: work(-420),
  g4: { atestadoValidade: relDate(12), antidopagemValidade: relDate(190), idIwf: 'BRA-10432' },
  g5: { atestadoValidade: relDate(4), antidopagemValidade: relDate(120) },
  g6: { atestadoValidade: relDate(6) },
  g7: { cref: 'CREF 012345-G/RJ', crefValidade: relDate(220), formacao: 'Educação Física (bacharelado)', certificacao: 'CBLP Nível 2', antidopagemValidade: relDate(300) },
  g8: { nivel: 'Estadual', exame: relDate(-700), nivelValidade: relDate(28), antidopagemValidade: relDate(300) },
  g9: { cref: 'CREF 098765-G/SP', crefValidade: relDate(400), formacao: 'Educação Física (bacharelado)', certificacao: 'IWF Nível 1', antidopagemValidade: relDate(150) },
  g10: { nivel: 'Nacional', exame: relDate(-600), nivelValidade: relDate(410), antidopagemValidade: relDate(200) },
  g11: { profissao: 'Nutricionista', conselho: 'CRN', conselhoNumero: '4-12345', conselhoUf: 'RJ' },
  g14: { atestadoValidade: relDate(210), antidopagemValidade: relDate(95), idIwf: 'BRA-10377' },
  g15: { atestadoValidade: relDate(-8), antidopagemValidade: relDate(60) },
  g17: { atestadoValidade: relDate(330) },
}
export const seedGrants: RoleGrant[] = [
  ...B.seedGrants.map((x): RoleGrant => ({ ...x, data: DATA[x.id] ?? x.data, ...(x.id === 'g15' ? { status: 'vencido' as const, history: [...x.history, { at: rel(-7), by: 'sistema', from: 'ativo' as const, to: 'vencido' as const, reason: 'Fim da validade' }] } : {}) })),
  g('g20', 'p_renato', 2, { sectorId: 's_pres', cargo: 'Supervisor', data: work(-300) }),
  g('g21', 'p_igor', 2, { sectorId: 's_oper', cargo: 'Supervisor', data: work(-300) }),
  g('g22', 'p_sonia', 2, { sectorId: 's_fin', cargo: 'Supervisor', data: work(-300) }),
  g('g23', 'p_denise', 2, { sectorId: 's_integ', cargo: 'Supervisor', data: work(-300) }),
  g('g24', 'p_otavio', 2, { sectorId: 's_jur', cargo: 'Supervisor', data: work(-300, 'Prestador de serviço') }),
  g('g25', 'p_yuri', 5, { institutionId: 'i_guanabara', scope: undefined, status: 'pendente', start: relDate(-6), history: [{ at: rel(-6), by: 'p_yuri', to: 'pendente' }], data: { cref: 'CREF 054321-G/RJ', crefValidade: relDate(500), formacao: 'Educação Física (licenciatura)', certificacao: 'CBLP Nível 1', antidopagemValidade: relDate(330) } }),
  g('g26', 'p_sergio', 9, { institutionId: 'i_arariboia', scope: 'institucional', status: 'pendente', start: relDate(-1), history: [{ at: rel(-1), by: 'p_sergio', to: 'pendente' }] }),
]
// Bruno: atestado vencido, o sistema marcou o registro como vencido.
{ const b = seedPeople.find((p) => p.id === 'p_bruno')!; b.status = 'vencido'; b.statusHistory = [...b.statusHistory, { at: rel(-7), by: 'sistema', from: 'ativo', to: 'vencido', reason: 'Fim da validade do atestado ou do registro' }] }

const rep = (personId: string): Institution['legalRep'] => { const p = seedPeople.find((x) => x.id === personId)!; return { personId, name: p.name, cpf: p.cpf!, address: p.address!, zip: p.zip!, email: p.email, phone: p.phone } }
const INST: Record<string, Partial<Institution>> = {
  i_flperj: { legalRep: rep('p_roberto'), data: { mandatoInicio: relDate(-400), mandatoFim: relDate(1060), certidoesValidade: relDate(75) } },
  i_fplp: { data: { mandatoInicio: relDate(-200), mandatoFim: relDate(900), certidoesValidade: relDate(130) } },
  i_fmglp: { data: { mandatoInicio: relDate(-350), mandatoFim: relDate(700), certidoesValidade: relDate(90) } },
  i_forca: { legalRep: rep('p_tatiane'), data: { localTreino: 'Av. Visconde do Rio Branco, 880 — Niterói/RJ', responsavelTecnico: 'Carlos Menezes' } },
  i_guanabara: { data: { localTreino: 'Rua do Catete, 40 — Rio de Janeiro/RJ', responsavelTecnico: 'Yuri Campos' } },
  i_mare: { data: { localTreino: 'Vila Olímpica da Maré', responsavelTecnico: 'A definir' } },
  i_ferro: { data: { localTreino: 'Rua Barão de Jaguara, 900 — Campinas/SP', responsavelTecnico: 'Diego Saraiva' } },
}
export const seedInstitutions: Institution[] = [
  ...B.seedInstitutions.map((i, n): Institution => (i.type === 'confederacao' ? i : { zip: '20040-002', address: 'Rua da Quitanda, 86 — Centro', phone: '(21) 3322-1010', email: `contato@${i.id.slice(2)}.org.br`, ...i, cnpj: demoCnpj(n + 1), linkConfirmed: { at: rel(-900), by: i.type === 'federacao' ? 'p_rafael' : 'p_roberto' }, history: [{ at: rel(-900), by: 'p_rafael', to: 'ativo' }], checklist: { cnpj: true, representante: true, documentos: true }, ...INST[i.id] })),
  { id: 'i_arariboia', name: 'Associação Arariboia de Levantamento de Pesos', shortName: 'Arariboia LPO', type: 'associacao', cnpj: demoCnpj(40), uf: 'RJ', city: 'Niterói', zip: '24020-091', address: 'Rua São João, 55 — Centro', email: 'contato@arariboia.org.br', phone: '(21) 2620-1500', parentId: 'i_flperj', status: 'pendente', legalRep: rep('p_sergio'), data: { localTreino: 'Rua São João, 55 — Niterói/RJ', responsavelTecnico: 'Yuri Campos' }, history: [{ at: rel(-1), by: 'p_sergio', to: 'pendente' }], createdAt: rel(-1) },
]

export const seedRepresentations: Representation[] = [...B.seedRepresentations, { id: 'r3', personId: 'p_sergio', institutionId: 'i_arariboia', role: 'Representante legal', powers: ['enviar_demandas'], start: relDate(-1), status: 'pendente' }]

export const seedVinculos: Vinculo[] = [
  ...B.seedVinculos.map((v): Vinculo => (v.id === 'v9' ? { ...v, status: 'ativo', history: [{ at: rel(-5), by: 'p_roberto', to: 'ativo', reason: 'Vínculo confirmado pela federação' }] } : v)),
  { id: 'v14', personId: 'p_yuri', kind: 'treinador', institutionId: 'i_guanabara', start: relDate(-6), status: 'ativo', history: [{ at: rel(-6), by: 'p_yuri', to: 'pendente' }, { at: rel(-3), by: 'p_roberto', from: 'pendente', to: 'ativo' }], requestedAt: rel(-6) },
]
export const seedGuardianships: Guardianship[] = B.seedGuardianships

/** Uma linha por documento exigido. Cadastro ativo tem tudo conferido, menos o passaporte de quem ainda não enviou. */
const typed = [...B.seedDocuments]
const extra: DocumentRec[] = []
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*\)/, '').trim().replace(/[^a-z]+/g, '-')
for (const p of seedPeople) {
  for (const gr of seedGrants.filter((x) => x.personId === p.id && x.profile <= 7)) {
    for (const d of personDocs(p, gr.profile)) {
      if ([...typed, ...extra].some((x) => x.ownerId === p.id && x.type === d.type)) continue
      const passport = d.type === DOC.passport
      const none = passport && !p.passport
      const st: DocumentRec['status'] = none ? 'pendente' : p.status === 'ativo' || p.status === 'vencido' ? (passport && p.id === 'p_ana' ? 'em_analise' : 'aprovado') : p.id === 'p_joao' && d.type === DOC.guardianId ? 'rejeitado' : p.id === 'p_joao' ? 'aprovado' : 'em_analise'
      const validUntil = d.validKey ? gr.data?.[d.validKey] : undefined
      extra.push({ id: `sd_${p.id.slice(2)}_${slug(d.type)}`, ownerKind: 'pessoa', ownerId: p.id, type: d.type, required: d.required, restricted: d.restricted, validUntil, status: validUntil && validUntil < relDate(0) ? 'vencido' : st, reviewedBy: st === 'aprovado' ? 'p_rafael' : undefined, versions: none ? [] : [{ v: 1, fileName: `${slug(d.type)}-${p.id.slice(2)}.pdf`, size: 320000, at: p.createdAt, by: p.id }] })
    }
  }
}
for (const i of seedInstitutions) {
  if (i.type === 'confederacao') continue
  for (const d of institutionDocs(institutionProfile(i))) {
    if (typed.some((x) => x.ownerId === i.id && x.type === d.type)) continue
    extra.push({ id: `sd_${i.id.slice(2)}_${slug(d.type)}`, ownerKind: 'instituicao', ownerId: i.id, type: d.type, required: true, validUntil: d.validKey ? i.data?.[d.validKey] : undefined, status: i.status === 'ativo' ? 'aprovado' : 'em_analise', versions: [{ v: 1, fileName: `${slug(d.type)}.pdf`, size: 410000, at: rel(i.status === 'ativo' ? -800 : -1), by: i.legalRep?.personId ?? 'p_rafael' }] })
  }
}
export const seedDocuments: DocumentRec[] = [...typed.map((d): DocumentRec => (d.id === 'doc14' ? { ...d, status: 'rejeitado', reviewNote: 'Imagem ilegível. Envie de novo, frente e verso.', reviewedBy: 'p_rafael', versions: [{ v: 1, fileName: 'rg-rosana.jpg', size: 90000, at: rel(-5), by: 'p_joao' }] } : d)), ...extra]

/** Aceites de quem já usa o sistema. */
export const seedConsents: Consent[] = seedPeople.filter((p) => p.id !== 'p_camila2').flatMap((p) => {
  const minor = isMinor(p)
  const gr = seedGrants.find((x) => x.personId === p.id)
  const kinds: TermoId[] = ['privacidade', 'uso', ...(minor ? ['responsavel' as const] : []), ...(p.id === 'p_ana' ? ['imagem' as const] : [])]
  return kinds.map((kind): Consent => ({ id: `ct_${p.id.slice(2)}_${kind}`, personId: p.id, kind, version: TERMOS[kind].version, at: rel(Math.max(-60, Math.round((new Date(p.createdAt).getTime() - Date.now()) / 86400000)), 9, 12), ip: '203.0.113.10', profile: gr?.profile, document: p.cpf, institutionId: gr && gr.profile >= 8 ? gr.institutionId : undefined, signer: minor && p.guardian ? { name: p.guardian.name, cpf: p.guardian.cpf, relation: p.guardian.relation, personId: p.id === 'p_pedro' ? 'p_claudia' : undefined } : undefined, years: kind === 'imagem' ? 2 : undefined }))
})

export const seedAccessLog: AccessEntry[] = [
  { id: 'ac1', at: rel(-1, 11, 20), actorId: 'p_rafael', action: 'visualizou', docId: 'sd_yuri_documento-de-identidade', docType: DOC.id, ownerKind: 'pessoa', ownerId: 'p_yuri', ip: '203.0.113.10' },
  { id: 'ac2', at: rel(-4, 9, 5), actorId: 'p_rafael', action: 'visualizou', docId: 'doc14', docType: DOC.guardianId, ownerKind: 'pessoa', ownerId: 'p_joao', ip: '203.0.113.10' },
  { id: 'ac3', at: rel(-30, 15), actorId: 'p_helena', action: 'visualizou', docId: 'doc2', docType: DOC.medical, ownerKind: 'pessoa', ownerId: 'p_ana', ip: '203.0.113.11' },
]

export const seedCompetitions: Competition[] = [
  { id: 'k1', name: 'Campeonato Brasileiro Adulto', level: 'nacional', city: 'Viçosa/MG', start: relDate(35), end: relDate(38), entriesUntil: relDate(14), status: 'aberta', referees: [{ personId: 'p_fernanda', role: 'Árbitra central' }] },
  { id: 'k2', name: 'Copa Rio de Levantamento de Pesos', level: 'estadual', uf: 'RJ', city: 'Rio de Janeiro/RJ', start: relDate(20), end: relDate(20), entriesUntil: relDate(9), status: 'aberta', referees: [{ personId: 'p_carlos', role: 'Árbitro lateral' }] },
  { id: 'k3', name: 'Open Fluminense', level: 'estadual', uf: 'RJ', city: 'Niterói/RJ', start: relDate(-45), end: relDate(-44), entriesUntil: relDate(-60), status: 'realizada', referees: [{ personId: 'p_carlos', role: 'Árbitro lateral', actedAt: rel(-44) }] },
]
const res = (bodyweight: number, snatch: number, cleanJerk: number, place: number) => ({ bodyweight, snatch, cleanJerk, total: snatch + cleanJerk, place, at: rel(-44), by: 'p_igor' })
export const seedEntries: Entry[] = [
  { id: 'in1', competitionId: 'k1', personId: 'p_ana', institutionId: 'i_forca', requestedBy: 'p_tatiane', at: rel(-4), weightCategory: '61 kg', ageCategory: 'Adulto', status: 'inscrita', called: true },
  { id: 'in2', competitionId: 'k1', personId: 'p_mariana', institutionId: 'i_ferro', requestedBy: 'p_diego', at: rel(-3), weightCategory: '69 kg', ageCategory: 'Adulto', status: 'inscrita' },
  { id: 'in3', competitionId: 'k2', personId: 'p_lucas', institutionId: 'i_forca', requestedBy: 'p_lucas', at: rel(-1), weightCategory: '75 kg', ageCategory: 'Sub-20', status: 'solicitada' },
  { id: 'in4', competitionId: 'k3', personId: 'p_ana', institutionId: 'i_forca', requestedBy: 'p_tatiane', at: rel(-70), weightCategory: '61 kg', ageCategory: 'Adulto', status: 'inscrita', result: res(60.4, 83, 104, 1) },
  { id: 'in5', competitionId: 'k3', personId: 'p_lucas', institutionId: 'i_forca', requestedBy: 'p_tatiane', at: rel(-70), weightCategory: '75 kg', ageCategory: 'Sub-20', status: 'inscrita', result: res(74.1, 105, 131, 2) },
]

const m = (id: string, a: string, b: string, side: string, from: string, text: string, days: number, hour: number, readBy: string[] = []): Message => ({ id, parties: a < b ? [a, b] : [b, a], side, from, text, at: rel(days, hour), readBy: [from, ...readBy] })
export const seedMessages: Message[] = [
  m('m1', 'pessoa:p_ana', 'pessoa:p_carlos', 'pessoa:p_ana', 'p_ana', 'Carlos, amanhã consigo treinar só às 19h. Tudo bem?', -1, 12, ['p_carlos']),
  m('m2', 'pessoa:p_ana', 'pessoa:p_carlos', 'pessoa:p_carlos', 'p_carlos', 'Tudo certo, Ana. Mantém o aquecimento de ombro.', -1, 13),
  m('m3', 'pessoa:p_ana', 'setor:s_tec', 'setor:s_tec', 'p_helena', 'Olá, Ana. Você está na lista do Brasileiro Adulto. Confirme se o passaporte está em dia.', -2, 10),
  m('m4', 'inst:i_forca', 'inst:i_flperj', 'inst:i_flperj', 'p_roberto', 'Tatiane, faltam 9 dias para encerrar as inscrições da Copa Rio.', 0, 9),
]

export const seedAttendances: Attendance[] = [
  { id: 'at1', professionalId: 'p_luiza', athleteId: 'p_ana', at: rel(-12, 14), kind: 'Consulta', notes: 'Ajuste do plano alimentar para a semana de competição. Retorno em 30 dias.' },
]
