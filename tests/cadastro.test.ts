import { describe, it, expect } from 'vitest'
import { world, ctxOf } from './helpers'
import { signupArgs, institutionArgs, FUTURO } from './fixtures'
import { Forbidden, Invalid, expireRegistrations } from '../src/domain/actions'
import { approvalBlockers } from '../src/domain/cadastro'
import { ageCategory, weightCategoryFor, weightOptions } from '../src/data/categorias'
import { validCnpj, validCpf } from '../src/data/validacao'
import { missingConsents } from '../src/data/termos'
import { demoCnpj, demoCpf } from '../src/data/seedCadastro'
import { personDocs, personChecklist } from '../src/data/campos'

type W = ReturnType<typeof world>
const person = (w: W, id: string) => w.db.people.find((p) => p.id === id)!
const vinculo = (w: W, id: string) => w.db.vinculos.find((v) => v.personId === id)!
const approveDocs = (w: W, ownerId: string, by = 'p_rafael', skip: string[] = []) => w.db.documents.filter((d) => d.ownerId === ownerId && d.status === 'em_analise' && !skip.includes(d.type)).forEach((d) => w.as(by, 'reviewDocument', { docId: d.id, to: 'aprovado' }))
const check = (w: W, id: string) => personChecklist(person(w, id), w.db.grants.find((g) => g.personId === id)?.profile).forEach((i) => w.as('p_rafael', 'checkItem', { kind: 'pessoa', id, key: i.key, ok: true }))

describe('categorias', () => {
  it('idade vale pelo ano, qualquer que seja o mês', () => {
    expect(ageCategory('2006-12-31', 2026)).toBe('Sub-20')
    expect(ageCategory('2006-01-01', 2026)).toBe('Sub-20')
    expect(ageCategory('2006-12-31', 2027)).toBe('Adulto')
    expect(['2014', '2013', '2011', '2010', '2009', '2008', '2005'].map((y) => ageCategory(`${y}-06-01`, 2026))).toEqual(['Sub-12', 'Sub-15', 'Sub-15', 'Sub-17', 'Sub-17', 'Sub-20', 'Adulto'])
  })
  it('tabelas de peso de 01/08/2026', () => {
    expect(weightOptions('M', 'adulto')).toEqual(['60 kg', '65 kg', '70 kg', '75 kg', '85 kg', '95 kg', '110 kg', '+110 kg'])
    expect(weightOptions('F', 'adulto')).toEqual(['49 kg', '53 kg', '57 kg', '61 kg', '69 kg', '77 kg', '86 kg', '+86 kg'])
    expect(weightOptions('M', 'youth')).toEqual(['55 kg', '60 kg', '65 kg', '70 kg', '75 kg', '85 kg', '95 kg', '+95 kg'])
    expect(weightOptions('F', 'youth')).toEqual(['45 kg', '49 kg', '53 kg', '57 kg', '61 kg', '69 kg', '77 kg', '+77 kg'])
    expect(weightCategoryFor(61, 'F', 'adulto')).toBe('61 kg')
    expect(weightCategoryFor(61.01, 'F', 'adulto')).toBe('69 kg')
    expect(weightCategoryFor(120, 'M', 'adulto')).toBe('+110 kg')
  })
})

describe('validação de documentos', () => {
  it('CPF e CNPJ com dígito verificador', () => {
    expect(validCpf('529.982.247-25')).toBe(true)
    expect(validCpf('529.982.247-26')).toBe(false)
    expect(validCpf('111.111.111-11')).toBe(false)
    expect(validCnpj('11.222.333/0001-81')).toBe(true)
    expect(validCnpj('11.222.333/0001-80')).toBe(false)
    expect(validCpf(demoCpf(5))).toBe(true)
    expect(validCnpj(demoCnpj(5))).toBe(true)
  })
})

describe('envio do cadastro', () => {
  it('ninguém se cadastra como gestor ou equipe interna', () => {
    const w = world()
    for (const profile of [1, 2] as const) expect(() => w.as('', 'signup', { ...signupArgs(4), profile })).toThrow(Forbidden)
  })

  it('entra pendente, com documentos, aceites com versão e aviso a quem confirma o vínculo', () => {
    const w = world()
    const id = w.as('', 'signup', signupArgs(4), { ip: '198.51.100.7' })
    expect(person(w, id).status).toBe('pendente')
    expect(w.db.grants.find((g) => g.personId === id)?.status).toBe('pendente')
    expect(vinculo(w, id).status).toBe('pendente')
    expect(w.db.consents.filter((c) => c.personId === id).map((c) => [c.kind, c.version, c.ip])).toEqual(expect.arrayContaining([['privacidade', '1.0', '198.51.100.7'], ['uso', '1.0', '198.51.100.7']]))
    expect(w.db.notifications.filter((n) => n.title === 'Vínculo aguardando confirmação').map((n) => n.personId).sort()).toEqual(['p_roberto', 'p_tatiane'])
    expect(w.db.accessLog.filter((a) => a.ownerId === id && a.action === 'enviou').length).toBe(w.db.documents.filter((d) => d.ownerId === id && d.versions.length).length)
  })

  it('CPF, passaporte e e-mail repetidos são recusados, com ou sem pontuação', () => {
    const w = world()
    const ana = person(w, 'p_ana')
    const a = signupArgs(4)
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, cpf: ana.cpf!.replace(/\D/g, '') } })).toThrow(/CPF/)
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, email: ana.email.toUpperCase() } })).toThrow(/e-mail/)
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, passport: ana.passport!.toLowerCase() } })).toThrow(/passaporte/)
  })

  it('exige os campos, os documentos do perfil e o aceite dos termos', () => {
    const w = world()
    const a = signupArgs(5)
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, cpf: '123.456.789-00' } })).toThrow(/CPF válido/)
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, parent2: '' } })).toThrow(/Filiação/)
    expect(() => w.as('', 'signup', { ...a, data: { ...a.data, cref: '' } })).toThrow(/CREF/)
    expect(() => w.as('', 'signup', { ...a, docs: a.docs.slice(1) })).toThrow(/Falta anexar/)
    expect(() => w.as('', 'signup', { ...a, consents: { uso: '1.0' } })).toThrow(/Aviso de privacidade/)
    expect(() => w.as('', 'signup', { ...a, consents: { uso: '1.0', privacidade: '0.9' } })).toThrow(Invalid)
    expect(() => w.as('', 'signup', { ...a, institutionId: 'i_nao_existe' })).toThrow(Invalid) // só da lista
    expect(w.as('', 'signup', a)).toBeTruthy()
  })

  it('estrangeiro sem CPF usa o passaporte', () => {
    const w = world()
    const a = signupArgs(4)
    const id = w.as('', 'signup', { ...a, person: { ...a.person, cpf: undefined, rg: undefined, rgIssuer: undefined, foreigner: true, passport: 'AB123456', nationality: 'Argentina' } })
    expect(person(w, id).passport).toBe('AB123456')
    expect(() => world().as('', 'signup', { ...a, person: { ...a.person, cpf: undefined, foreigner: true, passport: '' } })).toThrow(/passaporte/)
  })

  it('menor de 18: a idade é calculada e o responsável é obrigatório', () => {
    const w = world()
    const a = signupArgs(3, { minor: true })
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, guardian: undefined } })).toThrow(/Responsável legal/)
    expect(() => w.as('', 'signup', { ...a, consents: { privacidade: '1.0', uso: '1.0' } })).toThrow(/consentimento/)
    expect(() => w.as('', 'signup', { ...a, docs: a.docs.filter((d) => !d.type.startsWith('Documento do responsável')) })).toThrow(/Falta anexar/)
    // Responsável fora da filiação: precisa do termo de guarda ou tutela.
    expect(() => w.as('', 'signup', { ...a, person: { ...a.person, guardian: { ...a.person.guardian!, inParents: false } } })).toThrow(/guarda ou tutela/)
    const id = w.as('', 'signup', a)
    const ct = w.db.consents.find((c) => c.personId === id && c.kind === 'responsavel')!
    expect(ct.signer).toMatchObject({ name: a.person.guardian!.name, cpf: a.person.guardian!.cpf, relation: 'Mãe' })
    expect(w.db.guardianships.find((g) => g.subjectId === id)?.status).toBe('pendente') // só vale depois da Secretaria
  })
})

describe('confirmação do vínculo e análise da Secretaria', () => {
  it('fluxo completo: pendente → vínculo confirmado → em análise → exigência → em análise → ativo', () => {
    const w = world()
    const id = w.as('', 'signup', signupArgs(4))
    expect(() => w.as('p_rafael', 'openReview', { kind: 'pessoa', id })).toThrow(/vínculo/)
    expect(() => w.as(id, 'setVinculoStatus', { id: vinculo(w, id).id, to: 'ativo' })).toThrow(Forbidden)
    w.as('p_tatiane', 'setVinculoStatus', { id: vinculo(w, id).id, to: 'ativo' })
    expect(person(w, id).status).toBe('pendente') // vínculo confirmado não é aprovação
    w.as('p_rafael', 'openReview', { kind: 'pessoa', id })
    expect(person(w, id).status).toBe('em_analise')
    expect(() => w.as('p_rafael', 'setReviewStatus', { kind: 'pessoa', id, to: 'ativo' })).toThrow(/Ainda falta/)

    const rg = w.db.documents.find((d) => d.ownerId === id && d.type.startsWith('Documento de identidade'))!
    w.as('p_rafael', 'reviewDocument', { docId: rg.id, to: 'rejeitado', note: 'Ilegível' })
    expect(() => w.as('p_rafael', 'setReviewStatus', { kind: 'pessoa', id, to: 'complementacao' })).toThrow(/motivo/)
    w.as('p_rafael', 'setReviewStatus', { kind: 'pessoa', id, to: 'complementacao', reason: 'RG ilegível' })
    expect(w.db.notifications.some((n) => n.personId === id && n.body === 'RG ilegível')).toBe(true)
    expect(() => w.as(id, 'resubmit', { kind: 'pessoa', id })).toThrow(/Documento de identidade/)
    w.as(id, 'upsertDocument', { docId: rg.id, ownerKind: 'pessoa', ownerId: id, type: rg.type, fileName: 'rg-novo.pdf', size: 1000 })
    w.as(id, 'resubmit', { kind: 'pessoa', id })
    expect(person(w, id).status).toBe('em_analise')

    approveDocs(w, id); check(w, id)
    expect(approvalBlockers(w.db, { kind: 'pessoa', id })).toEqual([])
    w.as('p_rafael', 'setReviewStatus', { kind: 'pessoa', id, to: 'ativo' })
    expect(person(w, id).status).toBe('ativo')
    expect(person(w, id).pendencies).toEqual(['Passaporte']) // sem passaporte: aprova e registra a pendência
    expect(w.db.grants.find((g) => g.personId === id)?.status).toBe('ativo')
    const h = person(w, id).statusHistory
    expect(h.map((x) => x.to)).toEqual(['pendente', 'em_analise', 'complementacao', 'em_analise', 'ativo'])
    expect(h.every((x) => x.by && x.at)).toBe(true)
  })

  it('quem confirma cada vínculo segue a tabela', () => {
    const w = world()
    const arb = w.as('', 'signup', signupArgs(6))
    const v = vinculo(w, arb)
    expect(v.institutionId).toBe('i_flperj')
    expect(() => w.as('p_tatiane', 'setVinculoStatus', { id: v.id, to: 'ativo' })).toThrow(Forbidden) // entidade não confirma árbitro
    w.as('p_roberto', 'setVinculoStatus', { id: v.id, to: 'ativo' })
    const w2 = world()
    const at = w2.as('', 'signup', signupArgs(4))
    w2.as('p_roberto', 'setVinculoStatus', { id: vinculo(w2, at).id, to: 'ativo' }) // federação confirma atleta do seu estado
    expect(() => w2.as('p_rafael', 'setVinculoStatus', { id: 'v8', to: 'ativo' })).toThrow(/confirmou/) // Secretaria só registra com motivo
    w2.as('p_rafael', 'setVinculoStatus', { id: 'v8', to: 'ativo', reason: 'Confirmado por e-mail pelo clube' })
  })

  it('só Secretaria e Gestor validam, e ninguém valida o próprio cadastro', () => {
    const w = world()
    for (const id of ['p_ana', 'p_tatiane', 'p_helena', 'p_denise', 'p_renato']) expect(() => w.as(id, 'setReviewStatus', { kind: 'pessoa', id: 'p_yuri', to: 'suspenso', reason: 'teste' })).toThrow(Forbidden)
    expect(() => w.as('p_rafael', 'setReviewStatus', { kind: 'pessoa', id: 'p_rafael', to: 'suspenso', reason: 'teste' })).toThrow(Forbidden)
    expect(() => w.as('p_rafael', 'reviewDocument', { docId: w.db.documents.find((d) => d.ownerId === 'p_rafael' && d.versions.length)!.id, to: 'aprovado' })).toThrow(Forbidden)
    w.as('p_juliana', 'setReviewStatus', { kind: 'pessoa', id: 'p_rafael', to: 'suspenso', reason: 'Decisão administrativa' })
    expect(person(w, 'p_rafael').status).toBe('suspenso')
  })

  it('cadastro de instituição: federação confirma a entidade, Secretaria aprova e o representante é ativado junto', () => {
    const w = world()
    const id = w.as('', 'signup', institutionArgs(9))
    const inst = w.db.institutions.at(-1)!
    const ref = { kind: 'instituicao' as const, id: inst.id }
    expect(inst.legalRep?.personId).toBe(id)
    expect(() => w.as('p_rafael', 'openReview', ref)).toThrow(/vínculo/)
    expect(() => w.as('p_tatiane', 'confirmInstitution', { id: inst.id })).toThrow(Forbidden)
    w.as('p_roberto', 'confirmInstitution', { id: inst.id })
    expect(() => w.as('p_rafael', 'openReview', { kind: 'pessoa', id })).toThrow(/instituição/)
    w.as('p_rafael', 'openReview', ref)
    approveDocs(w, inst.id)
    for (const key of ['cnpj', 'representante', 'documentos']) w.as('p_rafael', 'checkItem', { ...ref, key, ok: true })
    w.as('p_rafael', 'setReviewStatus', { ...ref, to: 'ativo' })
    expect(w.db.institutions.find((i) => i.id === inst.id)?.status).toBe('ativo')
    expect(person(w, id).status).toBe('ativo')
    expect(w.db.representations.find((r) => r.personId === id)).toMatchObject({ status: 'ativo', powers: expect.arrayContaining(['gerir_vinculos']) })
    expect(() => w.as('', 'signup', institutionArgs(9, { email: 'outro@x.com', cpf: demoCpf(901) }))).toThrow(/CNPJ/)
  })

  it('federação é confirmada só pela CBLP', () => {
    const w = world()
    w.as('', 'signup', institutionArgs(8))
    const inst = w.db.institutions.at(-1)!
    expect(inst).toMatchObject({ type: 'federacao', parentId: 'i_cblp', status: 'pendente' })
    expect(() => w.as('p_roberto', 'confirmInstitution', { id: inst.id })).toThrow(Forbidden)
    w.as('p_marcos', 'confirmInstitution', { id: inst.id })
  })

  it('Integridade pede a suspensão e a Secretaria decide', () => {
    const w = world()
    expect(() => w.as('p_helena', 'requestSuspension', { personId: 'p_ana', reason: 'Apuração em curso' })).toThrow(Forbidden)
    const d = w.as('p_denise', 'requestSuspension', { personId: 'p_ana', reason: 'Apuração em curso' })
    expect(w.db.demands.find((x) => x.id === d)).toMatchObject({ sectorId: 's_sec', type: 't_susp', flow: 'interno' })
    expect(person(w, 'p_ana').status).toBe('ativo')
  })
})

describe('vencimento e renovação', () => {
  it('fim da validade do atestado vence o registro; documento novo aprovado reativa', () => {
    const w = world()
    const later = { ...ctxOf(''), now: new Date(Date.now() + 13 * 86400000).toISOString() }
    const db = { ...w.db }
    expireRegistrations(db, later)
    expect(db.people.find((p) => p.id === 'p_ana')!.status).toBe('vencido') // atestado valia 12 dias
    expect(db.people.find((p) => p.id === 'p_mariana')!.status).toBe('ativo')
    const again = { ...db }
    expireRegistrations(again, later)
    expect(again).toEqual(db) // rodar de novo não duplica nada

    expect(person(w, 'p_bruno').status).toBe('vencido')
    const doc = w.db.documents.find((d) => d.ownerId === 'p_bruno' && d.restricted)!
    w.as('p_bruno', 'upsertDocument', { docId: doc.id, ownerKind: 'pessoa', ownerId: 'p_bruno', type: doc.type, fileName: 'novo.pdf', size: 1000, validUntil: FUTURO })
    expect(person(w, 'p_bruno').status).toBe('vencido') // só reativa depois da conferência
    w.as('p_rafael', 'reviewDocument', { docId: doc.id, to: 'aprovado' })
    expect(person(w, 'p_bruno').status).toBe('ativo')
    expect(w.db.grants.find((g) => g.personId === 'p_bruno')).toMatchObject({ status: 'ativo', data: { atestadoValidade: FUTURO } })
  })

  it('quem tem dois perfis perde só o que venceu', () => {
    const w = world()
    const db = { ...w.db }
    expireRegistrations(db, { ...ctxOf(''), now: new Date(Date.now() + 40 * 86400000).toISOString() })
    expect(db.grants.find((g) => g.id === 'g8')?.status).toBe('vencido') // nível de árbitro do Carlos
    expect(db.grants.find((g) => g.id === 'g7')?.status).toBe('ativo')
    expect(db.people.find((p) => p.id === 'p_carlos')?.status).toBe('ativo')
  })
})

describe('aceites LGPD', () => {
  it('nova versão ou 18 anos pedem novo aceite', () => {
    const w = world()
    expect(missingConsents(w.db.consents, person(w, 'p_ana'))).toEqual([])
    expect(missingConsents(w.db.consents.map((c) => ({ ...c, version: '0.9' })), person(w, 'p_ana'))).toEqual(['privacidade', 'uso'])
    expect(missingConsents(w.db.consents, person(w, 'p_pedro'))).toEqual([])
    expect(missingConsents(w.db.consents, person(w, 'p_pedro'), '2029-03-01T12:00:00.000Z')).toEqual(['privacidade', 'uso']) // fez 18 em 21/02/2029
  })

  it('o aceite não é editado: revogar acrescenta data e motivo e suspende o cadastro', () => {
    const w = world()
    const ct = w.db.consents.find((c) => c.personId === 'p_ana' && c.kind === 'imagem')!
    w.as('p_ana', 'revokeConsent', { id: ct.id, reason: 'Não quero mais' })
    expect(person(w, 'p_ana').status).toBe('ativo') // uso de imagem é opcional
    const { revokedAt, revokeReason, ...rest } = w.db.consents.find((c) => c.id === ct.id)!
    expect(rest).toEqual(ct); expect(revokedAt).toBeTruthy(); expect(revokeReason).toBe('Não quero mais')
    const menor = w.db.consents.find((c) => c.personId === 'p_pedro' && c.kind === 'responsavel')!
    expect(() => w.as('p_pedro', 'revokeConsent', { id: menor.id, reason: 'teste' })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'revokeConsent', { id: menor.id, reason: 'teste' })).toThrow(Forbidden)
    w.as('p_claudia', 'revokeConsent', { id: menor.id, reason: 'Mudança de cidade' })
    expect(person(w, 'p_pedro').status).toBe('suspenso')
  })

  it('consentimento do menor é dado pela conta do responsável', () => {
    const w = world()
    expect(() => w.as('p_pedro', 'acceptTerms', { personId: 'p_pedro', versions: { responsavel: '1.0' }, signer: { name: 'Cláudia Lima', cpf: demoCpf(8), relation: 'Mãe' } })).toThrow(Forbidden)
    w.as('p_claudia', 'acceptTerms', { personId: 'p_pedro', versions: { responsavel: '1.0' } })
    expect(w.db.consents[0]).toMatchObject({ kind: 'responsavel', personId: 'p_pedro', signer: { name: 'Cláudia Lima', personId: 'p_claudia' } })
  })
})

describe('treinador, setores e competições', () => {
  it('vínculo com o treinador é confirmado pelo atleta ou, se menor, pelo responsável', () => {
    const w = world()
    const mare = person(w, 'p_bruno')
    expect(() => w.as('p_diego', 'proposeLink', { cblpId: mare.cblpId, kind: 'treinador' })).toThrow(Invalid)
    w.as('p_luiza', 'proposeLink', { cblpId: person(w, 'p_pedro').cblpId, kind: 'profissional' })
    const g = w.db.guardianships.at(-1)!
    expect(() => w.as('p_pedro', 'answerLink', { id: g.id, accept: true })).toThrow(Forbidden)
    w.as('p_claudia', 'answerLink', { id: g.id, accept: true })
    expect(w.db.guardianships.at(-1)!.status).toBe('ativo')
  })

  it('peso do iniciante vem do treinador; o do atleta, só da pesagem oficial', () => {
    const w = world()
    w.as('p_carlos', 'reportWeight', { personId: 'p_pedro', kg: 56.3 })
    expect(person(w, 'p_pedro').weight).toMatchObject({ kg: 56.3, source: 'treinador' })
    expect(() => w.as('p_carlos', 'reportWeight', { personId: 'p_ana', kg: 60 })).toThrow(/pesagem oficial/)
    expect(() => w.as('p_diego', 'reportWeight', { personId: 'p_pedro', kg: 60 })).toThrow(Forbidden)
  })

  it('cada setor tem 1 Supervisor e 1 Auxiliar; outros cargos, só pelo Gestor', () => {
    const w = world()
    const inv = (cargo: string, sectorId = 's_sec') => ({ name: 'Nova Pessoa', email: 'nova@cblp.org.br', profile: 2 as const, institutionId: 'i_cblp', sectorId, cargo, data: { tipoVinculo: 'CLT', admissao: '2026-01-05' } })
    expect(w.db.sectors).toHaveLength(10)
    expect(() => w.as('p_marcos', 'invitePerson', inv('Supervisor'))).toThrow(/já tem Supervisor/)
    expect(() => w.as('p_marcos', 'invitePerson', inv('Arquivista'))).toThrow(/cargo/)
    expect(() => w.as('p_rafael', 'addCargo', { sectorId: 's_sec', name: 'Arquivista' })).toThrow(Forbidden)
    w.as('p_marcos', 'addCargo', { sectorId: 's_sec', name: 'Arquivista' })
    const id = w.as('p_marcos', 'invitePerson', inv('Arquivista'))
    expect(person(w, id).status).toBe('complementacao') // precisa completar o cadastro e ser validado
    expect(w.db.grants.find((g) => g.personId === id)).toMatchObject({ status: 'ativo', cargo: 'Arquivista' })
  })

  it('setor só executa as próprias tarefas; Presidência consulta e executa o que lhe delegam', () => {
    const w = world()
    expect(() => w.as('p_sonia', 'changeDemandStatus', { id: 'd4', to: 'concluida', text: 'feito' })).toThrow(Forbidden)
    expect(() => w.as('p_renato', 'changeDemandStatus', { id: 'd4', to: 'concluida', text: 'feito' })).toThrow(Forbidden)
    w.as('p_igor', 'assignDemand', { id: 'd4', sectorId: 's_oper', assigneeId: 'p_renato' })
    w.as('p_renato', 'changeDemandStatus', { id: 'd4', to: 'concluida', text: 'Conferido' })
    const id = w.as('p_ana', 'createDemand', { flow: 'atendimento', type: 't_fin', subject: 'Reembolso', description: 'Pedido de reembolso', priority: 'normal' })
    expect(w.db.demands.find((d) => d.id === id)?.sectorId).toBe('s_sec') // chega sempre à Secretaria
  })

  it('iniciante inscrito em campeonato passa a atleta e o resultado atualiza peso e categoria', () => {
    const w = world()
    expect(() => w.as('p_diego', 'enterCompetition', { competitionId: 'k2', personId: 'p_pedro', weightCategory: '55 kg' })).toThrow(Forbidden)
    w.as('p_pedro', 'enterCompetition', { competitionId: 'k2', personId: 'p_pedro', weightCategory: '55 kg' })
    const e = w.db.entries.at(-1)!
    expect(e.status).toBe('solicitada')
    expect(w.db.grants.find((g) => g.id === 'g6')?.status).toBe('ativo')
    w.as('p_tatiane', 'answerEntry', { id: e.id, ok: true })
    expect(w.db.grants.find((g) => g.id === 'g6')?.status).toBe('inativo')
    expect(w.db.grants.some((g) => g.personId === 'p_pedro' && g.profile === 4 && g.status === 'ativo')).toBe(true)
    expect(w.db.vinculos.find((v) => v.id === 'v3')?.kind).toBe('atleta')

    const r = w.db.entries.find((x) => x.id === 'in5')!
    expect(() => w.as('p_carlos', 'recordResult', { id: r.id, bodyweight: 76, snatch: 100, cleanJerk: 130 })).toThrow(Forbidden)
    w.as('p_igor', 'recordResult', { id: r.id, bodyweight: 76, snatch: 100, cleanJerk: 130, place: 2 })
    expect(person(w, 'p_lucas')).toMatchObject({ bodyweightCategory: '85 kg', weight: { kg: 76, source: 'oficial' } })
    expect(w.db.entries.find((x) => x.id === 'in5')?.result?.total).toBe(230)
  })

  it('federação só inscreve em competição nacional; estadual é da entidade', () => {
    const w = world()
    expect(() => w.as('p_roberto', 'enterCompetition', { competitionId: 'k2', personId: 'p_ana', weightCategory: '61 kg' })).toThrow(Forbidden)
    w.as('p_roberto', 'enterCompetition', { competitionId: 'k1', personId: 'p_lucas', weightCategory: '75 kg' })
    expect(() => w.as('p_roberto', 'enterCompetition', { competitionId: 'k1', personId: 'p_lucas', weightCategory: '75 kg' })).toThrow(/já está inscrito/)
  })

  it('mensagens respeitam os contatos de cada perfil', () => {
    const w = world()
    w.as('p_ana', 'sendMessage', { side: 'pessoa:p_ana', to: 'pessoa:p_carlos', text: 'Oi' })
    w.as('p_ana', 'sendMessage', { side: 'pessoa:p_ana', to: 'inst:i_flperj', text: 'Oi' })
    expect(() => w.as('p_ana', 'sendMessage', { side: 'pessoa:p_ana', to: 'pessoa:p_diego', text: 'Oi' })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'sendMessage', { side: 'pessoa:p_carlos', to: 'pessoa:p_ana', text: 'Oi' })).toThrow(Forbidden)
    expect(() => w.as('p_pedro', 'sendMessage', { side: 'pessoa:p_pedro', to: 'setor:s_tec', text: 'Oi' })).toThrow(Forbidden) // iniciante fala com a Secretaria
    w.as('p_pedro', 'sendMessage', { side: 'pessoa:p_pedro', to: 'setor:s_sec', text: 'Oi' })
    w.as('p_fernanda', 'sendMessage', { side: 'pessoa:p_fernanda', to: 'inst:i_fmglp', text: 'Oi' })
    w.as('p_tatiane', 'sendMessage', { side: 'inst:i_forca', to: 'pessoa:p_pedro', text: 'Oi' })
    expect(w.db.notifications.some((n) => n.personId === 'p_claudia' && n.kind === 'mensagem')).toBe(true) // responsável acompanha
  })

  it('abrir documento fica registrado e só para quem pode ver', () => {
    const w = world()
    w.as('p_sonia', 'logDocAccess', { docId: 'doc2', action: 'visualizou' })
    expect(w.db.accessLog[0]).toMatchObject({ actorId: 'p_sonia', docId: 'doc2', action: 'visualizou' })
    expect(() => w.as('p_tatiane', 'logDocAccess', { docId: 'doc2', action: 'baixou' })).toThrow(Forbidden)
  })
})

it('os cadastros ativos da demonstração cumprem as próprias regras', () => {
  const w = world()
  for (const p of w.db.people.filter((x) => x.status === 'ativo' && w.db.grants.some((g) => g.personId === x.id && g.profile <= 7))) {
    expect([p.name, approvalBlockers(w.db, { kind: 'pessoa', id: p.id })]).toEqual([p.name, []])
    expect(personDocs(p, w.db.grants.find((g) => g.personId === p.id)!.profile).length).toBeGreaterThan(0)
  }
})
