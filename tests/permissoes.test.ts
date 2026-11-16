import { describe, it, expect } from 'vitest'
import { world } from './helpers'
import { Forbidden } from '../src/domain/actions'

// Critérios de aceite do briefing: operações permitidas E bloqueio de acessos indevidos.

describe('Fase 1 · cadastro, perfis e vínculos', () => {
  it('ninguém se cadastra como gestor ou equipe interna', () => {
    const w = world()
    expect(() => w.as('', 'signup', { name: 'Fulano de Tal', birth: '1990-01-01', email: 'f@x.com', phone: '21999999999', city: 'Rio', uf: 'RJ', profile: 1, institutionId: 'i_forca' })).toThrow(Forbidden)
  })

  it('cadastro novo entra pendente, com documentos exigidos e aviso ao Registro', () => {
    const w = world()
    const id = w.as('', 'signup', { name: 'Maria Teste', birth: '2012-01-01', email: 'maria@x.com', phone: '21999999999', city: 'Rio', uf: 'RJ', profile: 3, institutionId: 'i_forca', guardian: { name: 'Mãe Teste', email: 'mae@x.com', relation: 'Mãe' } })
    const p = w.db.people.find((x) => x.id === id)!
    expect(p.status).toBe('pendente')
    expect(w.db.grants.find((g) => g.personId === id)?.status).toBe('pendente')
    expect(w.db.documents.filter((d) => d.ownerId === id).map((d) => d.type)).toContain('Autorização do responsável')
    expect(w.db.notifications.some((n) => n.personId === 'p_rafael' && n.title.includes('Novo cadastro'))).toBe(true)
  })

  it('só o Registro ou a gestão aprova cadastro', () => {
    const w = world()
    expect(() => w.as('p_ana', 'setPersonStatus', { id: 'p_camila', to: 'ativo' })).toThrow(Forbidden)
    expect(() => w.as('p_juliana', 'setPersonStatus', { id: 'p_camila', to: 'ativo' })).toThrow(Forbidden) // Atendimento, não Registro
    w.as('p_rafael', 'setPersonStatus', { id: 'p_camila', to: 'ativo' })
    expect(w.db.people.find((p) => p.id === 'p_camila')?.status).toBe('ativo')
  })

  it('ninguém amplia a própria permissão e só o gestor concede funções', () => {
    const w = world()
    expect(() => w.as('p_juliana', 'grantRole', { personId: 'p_juliana', profile: 1, institutionId: 'i_cblp' })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'grantRole', { personId: 'p_ana', profile: 5, institutionId: 'i_forca' })).toThrow(Forbidden)
    expect(() => w.as('p_marcos', 'setGrantStatus', { grantId: 'g1', to: 'inativo', reason: 'teste' })).toThrow(Forbidden)
    w.as('p_marcos', 'grantRole', { personId: 'p_ana', profile: 6, institutionId: 'i_flperj' })
    expect(w.db.grants.some((g) => g.personId === 'p_ana' && g.profile === 6 && g.status === 'ativo')).toBe(true)
  })

  it('alteração simples não muda nome nem data de nascimento', () => {
    const w = world()
    w.as('p_ana', 'updatePerson', { id: 'p_ana', patch: { phone: '(21) 90000-0000', name: 'Outro Nome', birth: '1990-01-01' } as Record<string, string>, fieldsLabel: 'contato' })
    const p = w.db.people.find((x) => x.id === 'p_ana')!
    expect(p.phone).toBe('(21) 90000-0000')
    expect(p.name).toBe('Ana Beatriz Costa')
    expect(p.birth).toBe('2001-05-14')
    expect(() => w.as('p_lucas', 'updatePerson', { id: 'p_ana', patch: { phone: '1' }, fieldsLabel: 'contato' })).toThrow(Forbidden)
  })

  it('entidade gerencia vínculos só do próprio âmbito', () => {
    const w = world()
    w.as('p_tatiane', 'setVinculoStatus', { id: 'v8', to: 'ativo' }) // Camila → Força Carioca
    expect(w.db.vinculos.find((v) => v.id === 'v8')?.status).toBe('ativo')
    expect(() => w.as('p_tatiane', 'setVinculoStatus', { id: 'v5', to: 'inativo', reason: 'x' })).toThrow(Forbidden) // Mariana · Ferro Paulista
  })

  it('transferência aprovada encerra o vínculo anterior sem apagar histórico nem criar outra pessoa', () => {
    const w = world()
    const pessoas = w.db.people.length
    w.as('p_lucas', 'requestVinculo', { personId: 'p_lucas', kind: 'atleta', institutionId: 'i_guanabara', transferFromId: 'v2' })
    const novo = w.db.vinculos.find((v) => v.personId === 'p_lucas' && v.institutionId === 'i_guanabara')!
    w.as('p_rafael', 'setVinculoStatus', { id: novo.id, to: 'ativo' })
    expect(w.db.vinculos.find((v) => v.id === 'v2')?.status).toBe('inativo')
    expect(w.db.vinculos.find((v) => v.id === 'v2')?.history.length).toBeGreaterThan(1)
    expect(w.db.people.length).toBe(pessoas)
    expect(w.db.audit.some((a) => a.action === 'Acesso do treinador revogado')).toBe(true)
  })

  it('responsável age pelo menor; terceiros não', () => {
    const w = world()
    w.as('p_claudia', 'upsertDocument', { docId: 'doc5', ownerKind: 'pessoa', ownerId: 'p_pedro', type: 'Atestado médico de aptidão', fileName: 'atestado.pdf', size: 1000, validUntil: '2027-12-01' })
    expect(w.db.documents.find((d) => d.id === 'doc5')?.status).toBe('em_analise')
    expect(() => w.as('p_ana', 'upsertDocument', { docId: 'doc5', ownerKind: 'pessoa', ownerId: 'p_pedro', type: 'x', fileName: 'x.pdf', size: 10 })).toThrow(Forbidden)
  })

  it('documento só é aprovado pelo Registro', () => {
    const w = world()
    expect(() => w.as('p_ana', 'reviewDocument', { docId: 'doc10', to: 'aprovado' })).toThrow(Forbidden)
    expect(() => w.as('p_tatiane', 'reviewDocument', { docId: 'doc10', to: 'aprovado' })).toThrow(Forbidden)
    w.as('p_rafael', 'reviewDocument', { docId: 'doc10', to: 'aprovado' })
    expect(w.db.documents.find((d) => d.id === 'doc10')?.status).toBe('aprovado')
  })

  it('importação em lote só no âmbito e sempre como pendente', () => {
    const w = world()
    const report = { institutionId: 'i_forca', fileName: 'lote.csv', accepted: 1, rejected: 0, review: 0, rows: [] }
    w.as('p_tatiane', 'importBatch', { report, people: [{ name: 'Novo Atleta', birth: '2000-01-01', email: 'n@x.com' }] })
    const p = w.db.people.find((x) => x.name === 'Novo Atleta')!
    expect(p.status).toBe('pendente')
    expect(w.db.grants.some((g) => g.personId === p.id)).toBe(false) // nenhuma função privilegiada ativada
    expect(() => w.as('p_tatiane', 'importBatch', { report: { ...report, institutionId: 'i_ferro' }, people: [] })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'importBatch', { report, people: [] })).toThrow(Forbidden)
  })
})

describe('Fase 2 · demandas', () => {
  it('fluxo completo: usuário abre, interno faz triagem, encaminha ao gestor, gestor decide', () => {
    const w = world()
    const id = w.as('p_ana', 'createDemand', { flow: 'atendimento', type: 't_decl', subject: 'Declaração para patrocínio', description: 'Preciso de uma declaração.', priority: 'normal' })
    w.as('p_juliana', 'assignDemand', { id, sectorId: 's_atend', assigneeId: 'p_juliana' })
    expect(w.db.demands.find((d) => d.id === id)?.status).toBe('atendimento')
    w.as('p_juliana', 'forwardDemand', { id, toPersonId: 'p_marcos', text: 'Precisa de assinatura' })
    expect(w.db.demands.find((d) => d.id === id)?.status).toBe('aguardando_decisao')
    expect(() => w.as('p_rafael', 'changeDemandStatus', { id, to: 'concluida', text: 'Aprovado' })).toThrow(Forbidden)
    w.as('p_marcos', 'changeDemandStatus', { id, to: 'concluida', text: 'Aprovado pela presidência' })
    expect(w.db.demands.find((d) => d.id === id)?.status).toBe('concluida')
  })

  it('usuário não faz triagem, não registra nota interna e não conclui', () => {
    const w = world()
    expect(() => w.as('p_ana', 'assignDemand', { id: 'd1', sectorId: 's_atend', assigneeId: 'p_ana' })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'addDemandEvent', { id: 'd1', kind: 'nota', text: 'x', visibility: 'interna' })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'changeDemandStatus', { id: 'd1', to: 'concluida', text: 'feito' })).toThrow(Forbidden)
    expect(() => w.as('p_lucas', 'addDemandEvent', { id: 'd1', kind: 'mensagem', text: 'oi', visibility: 'publica' })).toThrow(Forbidden)
  })

  it('pedido a vários destinatários gera acompanhamentos individuais e um não conclui os outros', () => {
    const w = world()
    const id = w.as('p_juliana', 'createDemand', { flow: 'gestao', type: 't_doc', subject: 'Enviar atestado', description: 'Envie o atestado.', priority: 'alta', recipients: ['p_ana', 'p_lucas', 'p_pedro'] })
    const filhos = w.db.demands.filter((d) => d.parentId === id)
    expect(filhos).toHaveLength(3)
    w.as('p_lucas', 'changeDemandStatus', { id: filhos.find((f) => f.recipientId === 'p_lucas')!.id, to: 'atendimento', text: 'Enviei o atestado' })
    w.as('p_rafael', 'changeDemandStatus', { id: filhos.find((f) => f.recipientId === 'p_lucas')!.id, to: 'concluida', text: 'Conferido' })
    expect(w.db.demands.filter((d) => d.parentId === id && d.status === 'concluida')).toHaveLength(1)
    expect(w.db.notifications.some((n) => n.personId === 'p_claudia' && n.title.includes('Enviar atestado'))).toBe(true) // responsável do Pedro avisado
  })

  it('só equipe interna pede a usuários; reabertura exige motivo', () => {
    const w = world()
    expect(() => w.as('p_tatiane', 'createDemand', { flow: 'gestao', type: 't_doc', subject: 'Pedido', description: 'Envie algo', priority: 'normal', recipients: ['p_ana'] })).toThrow(Forbidden)
    expect(() => w.as('p_juliana', 'changeDemandStatus', { id: 'd5', to: 'atendimento', text: '' })).toThrow()
    w.as('p_juliana', 'changeDemandStatus', { id: 'd5', to: 'atendimento', text: 'Carlos pediu nova orientação' })
    expect(w.db.demands.find((d) => d.id === 'd5')?.events.length).toBeGreaterThan(3)
  })

  it('prazo fica suspenso enquanto aguarda complemento e volta estendido', () => {
    const w = world()
    const antes = new Date(w.db.demands.find((d) => d.id === 'd9')!.dueAt).getTime()
    w.as('p_lucas', 'changeDemandStatus', { id: 'd9', to: 'atendimento', text: 'Enviei a foto do RG' })
    const d = w.db.demands.find((x) => x.id === 'd9')!
    expect(d.slaPaused).toBe(false)
    expect(new Date(d.dueAt).getTime()).toBeGreaterThan(antes)
  })

  it('representante abre demanda em nome da instituição só se a representa', () => {
    const w = world()
    w.as('p_tatiane', 'createDemand', { flow: 'atendimento', type: 't_filia', subject: 'Renovação da filiação', description: 'Segue documentação.', priority: 'normal' }, { actingInstitutionId: 'i_forca' })
    expect(w.db.demands[0].actingInstitutionId).toBe('i_forca')
    expect(() => w.as('p_ana', 'createDemand', { flow: 'atendimento', type: 't_filia', subject: 'Filiação', description: 'Em nome do clube', priority: 'normal' }, { actingInstitutionId: 'i_forca' })).toThrow(Forbidden)
  })

  it('comunicado nunca sai do âmbito de quem envia', () => {
    const w = world()
    w.as('p_roberto', 'sendAnnouncement', { title: 'Clínica', body: 'Clínica de arbitragem', segment: {}, recipients: ['p_ana', 'p_mariana'], channels: ['app'] })
    expect(w.db.announcements[0].recipients).toEqual(['p_ana']) // Mariana é de SP
  })
})

describe('Fase 3 · treinamento', () => {
  it('treinador sem vínculo não prescreve nem comenta', () => {
    const w = world()
    expect(() => w.as('p_diego', 'addFeedback', { executionId: 'ex2', text: 'Bom treino' })).toThrow(Forbidden)
    expect(() => w.as('p_diego', 'savePlan', { plan: { id: 'pl_x', coachId: 'p_diego', athleteIds: ['p_ana'], title: 'Plano', goal: 'x', start: '2026-01-01', end: '2026-02-01', status: 'rascunho', createdAt: '' }, sessions: [] })).toThrow(Forbidden)
    w.as('p_carlos', 'addFeedback', { executionId: 'ex2', text: 'Segura a recepção do arremesso.' })
    expect(w.db.executions.find((e) => e.id === 'ex2')?.feedback).toHaveLength(1)
  })

  it('comissão técnica e responsável não registram devolutiva', () => {
    const w = world()
    expect(() => w.as('p_luiza', 'addFeedback', { executionId: 'ex2', text: 'Ok' })).toThrow(Forbidden)
    expect(() => w.as('p_claudia', 'addFeedback', { executionId: 'ex3', text: 'Ok' })).toThrow(Forbidden)
  })

  it('registro sem conexão sincroniza sem duplicar (mesmo clientId)', () => {
    const w = world()
    const reg = { sessionId: 'ss3', athleteId: 'p_ana', sessionVersion: 1, status: 'realizado' as const, results: [], videos: [], clientId: 'c-offline-1' }
    const a = w.as('p_ana', 'registerExecution', reg, { online: false })
    const b = w.as('p_ana', 'registerExecution', reg)
    expect(a).toBe(b)
    expect(w.db.executions.filter((e) => e.clientId === 'c-offline-1')).toHaveLength(1)
    expect(w.as('p_ana', 'syncOffline', undefined as never)).toBe(1)
    expect(() => w.as('p_lucas', 'registerExecution', { ...reg, athleteId: 'p_ana', clientId: 'c2' })).toThrow(Forbidden)
  })

  it('sessão publicada alterada vira nova versão sem perder execuções', () => {
    const w = world()
    const s = w.db.sessions.find((x) => x.id === 'ss1')!
    w.as('p_carlos', 'updateSession', { sessionId: 'ss1', items: s.items, guidance: 'nova orientação', summary: 'Ajuste de carga' })
    expect(w.db.sessions.find((x) => x.id === 'ss1')?.version).toBe(2)
    expect(w.db.executions.find((e) => e.id === 'ex1')?.sessionVersion).toBe(1)
    expect(() => w.as('p_diego', 'updateSession', { sessionId: 'ss1', items: [], summary: 'x' })).toThrow(Forbidden)
  })
})

describe('Fase 4 · cursos', () => {
  it('nota calculada pelas respostas, com limite de tentativas e certificado só ao cumprir tudo', () => {
    const w = world()
    // Ana ainda não concluiu todas as aulas: aprovada, mas sem certificado.
    const r1 = w.as('p_ana', 'submitQuiz', { enrollmentId: 'en1', answers: [1, 1, 1, 1, 0] })
    expect(r1.score).toBe(100)
    expect(r1.certificateId).toBeUndefined()
    for (const l of ['c1m2l3', 'c1m3l1', 'c1m3l2', 'c1m3l3']) w.as('p_ana', 'completeLesson', { enrollmentId: 'en1', lessonId: l })
    const r2 = w.as('p_ana', 'submitQuiz', { enrollmentId: 'en1', answers: [1, 1, 1, 1, 0] })
    expect(r2.certificateId).toBeTruthy()
    w.as('p_ana', 'submitQuiz', { enrollmentId: 'en1', answers: [0, 0, 0, 0, 0] }) // 3ª tentativa
    expect(() => w.as('p_ana', 'submitQuiz', { enrollmentId: 'en1', answers: [0, 0, 0, 0, 0] })).toThrow(Forbidden) // limite de 3
    expect(() => w.as('p_lucas', 'submitQuiz', { enrollmentId: 'en4', answers: [] })).toThrow(Forbidden) // matrícula de outra pessoa
  })

  it('matrícula respeita público e pré-requisito; liberação só pela gestão', () => {
    const w = world()
    expect(() => w.as('p_ana', 'enroll', { courseId: 'c2', personId: 'p_ana' })).toThrow(Forbidden) // arbitragem: público 5 e 6
    expect(() => w.as('p_diego', 'enroll', { courseId: 'c4', personId: 'p_diego' })).toThrow(Forbidden) // sem Fundamentos concluído
    w.as('p_carlos', 'enroll', { courseId: 'c4', personId: 'p_carlos' })
    const en = w.db.enrollments.find((e) => e.courseId === 'c4' && e.personId === 'p_carlos')!
    expect(en.status).toBe('solicitada')
    expect(() => w.as('p_carlos', 'approveEnrollment', { enrollmentId: en.id, approve: true })).toThrow(Forbidden)
    w.as('p_helena', 'approveEnrollment', { enrollmentId: en.id, approve: true })
    expect(w.db.enrollments.find((e) => e.id === en.id)?.status).toBe('ativa')
  })

  it('ser treinador ou árbitro não permite publicar curso', () => {
    const w = world()
    const c = w.db.courses[0]
    expect(() => w.as('p_carlos', 'saveCourse', { course: { ...c, title: 'Alterado' } })).toThrow(Forbidden)
    expect(() => w.as('p_fernanda', 'setCertificateStatus', { id: 'cert1', status: 'invalidado', note: 'teste' })).toThrow(Forbidden)
  })
})

describe('Estrutura institucional e convites', () => {
  it('CBLP cadastra federação; federação cadastra só entidades dela, que entram pendentes', () => {
    const w = world()
    expect(() => w.as('p_roberto', 'createInstitution', { name: 'Federação Baiana de LP', shortName: 'FBLP', type: 'federacao', uf: 'BA', city: 'Salvador' })).toThrow(Forbidden)
    const fed = w.as('p_marcos', 'createInstitution', { name: 'Federação Baiana de LP', shortName: 'FBLP', type: 'federacao', uf: 'BA', city: 'Salvador' })
    expect(w.db.institutions.find((i) => i.id === fed)?.status).toBe('ativo')
    const clube = w.as('p_roberto', 'createInstitution', { name: 'Clube Barra Pesada', shortName: 'Barra Pesada', type: 'clube', uf: 'RJ', city: 'Rio de Janeiro', parentId: 'i_flperj' })
    expect(w.db.institutions.find((i) => i.id === clube)?.status).toBe('pendente')
    expect(() => w.as('p_roberto', 'createInstitution', { name: 'Clube SP', shortName: 'SP', type: 'clube', uf: 'SP', city: 'Campinas', parentId: 'i_fplp' })).toThrow(Forbidden)
    expect(() => w.as('p_ana', 'createInstitution', { name: 'Meu Clube', shortName: 'MC', type: 'clube', uf: 'RJ', city: 'Niterói', parentId: 'i_flperj' })).toThrow(Forbidden)
  })

  it('só o gestor inclui pessoas na gestão ou na equipe interna', () => {
    const w = world()
    expect(() => w.as('p_rafael', 'invitePerson', { name: 'Nova Pessoa', email: 'nova@cblp.org.br', profile: 2, institutionId: 'i_cblp', sectorId: 's_atend' })).toThrow(Forbidden)
    const id = w.as('p_marcos', 'invitePerson', { name: 'Nova Pessoa', email: 'nova@cblp.org.br', profile: 2, institutionId: 'i_cblp', sectorId: 's_fin' })
    expect(w.db.grants.find((g) => g.personId === id)?.sectorId).toBe('s_fin')
    w.as('p_rafael', 'invitePerson', { name: 'Treinador Convidado', email: 'treinador@x.com', profile: 5, institutionId: 'i_forca' })
    expect(() => w.as('p_ana', 'invitePerson', { name: 'Outra Pessoa', email: 'o@x.com', profile: 4, institutionId: 'i_forca' })).toThrow(Forbidden)
  })

  it('aprovar o cadastro de um representante ativa a representação com os poderes da instituição', () => {
    const w = world()
    const id = w.as('', 'signup', { name: 'Representante Novo', birth: '1980-01-01', email: 'rep@x.com', phone: '21999990000', city: 'Rio', uf: 'RJ', profile: 9, institutionId: 'i_guanabara' })
    expect(w.db.representations.find((r) => r.personId === id)?.status).toBe('pendente')
    w.as('p_rafael', 'setPersonStatus', { id, to: 'ativo' })
    const r = w.db.representations.find((x) => x.personId === id)!
    expect(r.status).toBe('ativo')
    expect(r.powers).toContain('gerir_vinculos')
  })
})
