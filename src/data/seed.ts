import type {
  Announcement, AuditEntry, Certificate, Course, Demand, DemandType, DocumentRec, Enrollment, Exercise, Execution,
  Guardianship, Institution, Notification, Person, Plan, Representation, RoleGrant, Sector, Session, Vinculo, ImportReport,
} from './types'
import { DOC } from './campos'
import { rel, relDate } from './util'

// Dados de demonstração. Todos os nomes são fictícios.

const sc = (to: Person['status'], by = 'p_rafael', days = -200, reason?: string) => ({ at: rel(days), by, to, reason })

export const seedPeople: Person[] = [
  { id: 'p_marcos', name: 'Marcos Vianna', birth: '1974-03-12', email: 'marcos.vianna@cblp.org.br', phone: '(21) 99812-4410', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-000014', status: 'ativo', statusHistory: [sc('ativo', 'p_marcos', -900)], createdAt: rel(-900), lgpdConsentAt: rel(-900), avatarHue: 215, mfaEnabled: true, gender: 'M' },
  { id: 'p_juliana', name: 'Juliana Prado', birth: '1989-07-02', email: 'juliana.prado@cblp.org.br', phone: '(21) 98744-1022', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-000087', status: 'ativo', statusHistory: [sc('ativo', 'p_marcos', -600)], createdAt: rel(-600), lgpdConsentAt: rel(-600), avatarHue: 330, mfaEnabled: true, gender: 'F' },
  { id: 'p_rafael', name: 'Rafael Nogueira', birth: '1992-11-19', email: 'rafael.nogueira@cblp.org.br', phone: '(21) 99120-7781', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-000102', status: 'ativo', statusHistory: [sc('ativo', 'p_marcos', -500)], createdAt: rel(-500), lgpdConsentAt: rel(-500), avatarHue: 170, mfaEnabled: true, gender: 'M' },
  { id: 'p_helena', name: 'Helena Duarte', birth: '1985-01-30', email: 'helena.duarte@cblp.org.br', phone: '(21) 99001-3344', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-000110', status: 'ativo', statusHistory: [sc('ativo', 'p_marcos', -420)], createdAt: rel(-420), lgpdConsentAt: rel(-420), avatarHue: 20, mfaEnabled: true, gender: 'F' },
  { id: 'p_ana', name: 'Ana Beatriz Costa', birth: '2001-05-14', email: 'anabeatriz.costa@email.com', phone: '(21) 98231-5590', city: 'Niterói', uf: 'RJ', address: 'Rua Gavião Peixoto, 120 — Icaraí', cblpId: 'CBLP-024318', status: 'ativo', statusHistory: [sc('pendente', 'p_ana', -720), sc('ativo', 'p_rafael', -716)], createdAt: rel(-720), lgpdConsentAt: rel(-720), avatarHue: 280, bodyweightCategory: '61 kg', gender: 'F' },
  { id: 'p_lucas', name: 'Lucas Ferreira Alves', birth: '2006-09-08', email: 'lucas.alves@email.com', phone: '(21) 97412-8830', city: 'São Gonçalo', uf: 'RJ', cblpId: 'CBLP-025901', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -300)], createdAt: rel(-302), lgpdConsentAt: rel(-302), avatarHue: 140, bodyweightCategory: '75 kg', gender: 'M' },
  { id: 'p_pedro', name: 'Pedro Henrique Lima', birth: '2011-02-21', email: 'pedro.lima@email.com', phone: '(21) 97001-2299', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-027744', status: 'ativo', statusHistory: [sc('pendente', 'p_claudia', -120), sc('complementacao', 'p_rafael', -118, 'Falta o documento do responsável'), sc('ativo', 'p_rafael', -110)], createdAt: rel(-120), lgpdConsentAt: rel(-120), avatarHue: 30, gender: 'M' },
  { id: 'p_claudia', name: 'Cláudia Lima', birth: '1980-06-10', email: 'claudia.lima@email.com', phone: '(21) 99332-1100', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-027745', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -118)], createdAt: rel(-120), lgpdConsentAt: rel(-120), avatarHue: 350, gender: 'F' },
  { id: 'p_carlos', name: 'Carlos Menezes', birth: '1983-10-04', email: 'carlos.menezes@email.com', phone: '(21) 98822-6611', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-008812', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -1500)], createdAt: rel(-1500), lgpdConsentAt: rel(-1500), avatarHue: 200, refereeLevel: 'Estadual', professionalRegistry: 'CREF 012345-G/RJ', gender: 'M' },
  { id: 'p_diego', name: 'Diego Saraiva', birth: '1987-04-17', email: 'diego.saraiva@email.com', phone: '(11) 98123-4567', city: 'Campinas', uf: 'SP', cblpId: 'CBLP-011230', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -800)], createdAt: rel(-800), lgpdConsentAt: rel(-800), avatarHue: 100, professionalRegistry: 'CREF 098765-G/SP', gender: 'M' },
  { id: 'p_fernanda', name: 'Fernanda Ribeiro', birth: '1990-12-01', email: 'fernanda.ribeiro@email.com', phone: '(31) 99456-7788', city: 'Belo Horizonte', uf: 'MG', cblpId: 'CBLP-015507', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -650)], createdAt: rel(-650), lgpdConsentAt: rel(-650), avatarHue: 10, refereeLevel: 'Nacional', gender: 'F' },
  { id: 'p_luiza', name: 'Dra. Luiza Andrade', birth: '1986-08-25', email: 'luiza.nutri@email.com', phone: '(21) 99765-4321', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-019920', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -400)], createdAt: rel(-400), lgpdConsentAt: rel(-400), avatarHue: 160, specialty: 'Nutricionista esportiva', professionalRegistry: 'CRN-4 12345', gender: 'F' },
  { id: 'p_roberto', name: 'Roberto Sales', birth: '1968-02-14', email: 'presidencia@flperj.org.br', phone: '(21) 3322-1010', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-002201', status: 'ativo', statusHistory: [sc('ativo', 'p_marcos', -1100)], createdAt: rel(-1100), lgpdConsentAt: rel(-1100), avatarHue: 225, mfaEnabled: true, gender: 'M' },
  { id: 'p_tatiane', name: 'Tatiane Moura', birth: '1984-09-09', email: 'secretaria@forcacarioca.com.br', phone: '(21) 2611-9090', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-006650', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -1000)], createdAt: rel(-1000), lgpdConsentAt: rel(-1000), avatarHue: 300, mfaEnabled: true, gender: 'F' },
  { id: 'p_mariana', name: 'Mariana Okada', birth: '1999-03-03', email: 'mariana.okada@email.com', phone: '(11) 97777-1212', city: 'São Paulo', uf: 'SP', cblpId: 'CBLP-021145', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -900)], createdAt: rel(-900), lgpdConsentAt: rel(-900), avatarHue: 260, bodyweightCategory: '69 kg', gender: 'F' },
  { id: 'p_bruno', name: 'Bruno Tavares', birth: '1997-07-27', email: 'bruno.tavares@email.com', phone: '(21) 98000-4545', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-017733', status: 'ativo', statusHistory: [sc('ativo', 'p_rafael', -1300)], createdAt: rel(-1300), lgpdConsentAt: rel(-1300), avatarHue: 50, bodyweightCategory: '95 kg', gender: 'M' },
  { id: 'p_camila', name: 'Camila de Souza Reis', birth: '2004-04-11', email: 'camila.reis@email.com', phone: '(21) 96655-3030', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-028010', status: 'pendente', statusHistory: [{ at: rel(-2), by: 'p_camila', to: 'pendente' }], createdAt: rel(-2), lgpdConsentAt: rel(-2), avatarHue: 190, bodyweightCategory: '57 kg', gender: 'F' },
  { id: 'p_camila2', name: 'Camila Souza Reis', birth: '2004-04-11', email: 'camilasreis@email.com', phone: '(21) 96655-3030', city: 'Niterói', uf: 'RJ', cblpId: 'CBLP-022400', status: 'inativo', statusHistory: [{ at: rel(-700), by: 'p_rafael', to: 'ativo' }, { at: rel(-380), by: 'p_rafael', to: 'inativo', reason: 'Sem renovação do registro' }], createdAt: rel(-700), lgpdConsentAt: rel(-700), avatarHue: 190, gender: 'F' },
  { id: 'p_joao', name: 'João Victor Batista', birth: '2012-08-30', email: 'familia.batista@email.com', phone: '(21) 95544-2211', city: 'Rio de Janeiro', uf: 'RJ', cblpId: 'CBLP-028022', status: 'complementacao', statusHistory: [{ at: rel(-5), by: 'p_tatiane', to: 'pendente' }, { at: rel(-4), by: 'p_rafael', to: 'complementacao', reason: 'O documento do responsável está ilegível. Envie de novo, frente e verso.' }], createdAt: rel(-5), avatarHue: 75, gender: 'M' },
]

const g = (id: string, personId: string, profile: RoleGrant['profile'], extra: Partial<RoleGrant> = {}): RoleGrant => ({
  id, personId, profile, status: 'ativo', start: relDate(-400), history: [{ at: rel(-400), by: 'p_marcos', to: 'ativo' }], ...extra,
})

export const seedGrants: RoleGrant[] = [
  g('g1', 'p_marcos', 1, { institutionId: 'i_cblp', scope: 'nacional' }),
  g('g2', 'p_juliana', 2, { institutionId: 'i_cblp', sectorId: 's_sec', cargo: 'Auxiliar', scope: 'nacional' }),
  g('g3', 'p_rafael', 2, { institutionId: 'i_cblp', sectorId: 's_sec', cargo: 'Supervisor', scope: 'nacional' }),
  g('g3b', 'p_helena', 2, { institutionId: 'i_cblp', sectorId: 's_tec', cargo: 'Supervisor', scope: 'nacional' }),
  g('g4', 'p_ana', 4, { institutionId: 'i_forca' }),
  g('g5', 'p_lucas', 4, { institutionId: 'i_forca' }),
  g('g6', 'p_pedro', 3, { institutionId: 'i_forca' }),
  g('g7', 'p_carlos', 5, { institutionId: 'i_forca' }),
  g('g8', 'p_carlos', 6, { institutionId: 'i_flperj', scope: 'estadual' }),
  g('g9', 'p_diego', 5, { institutionId: 'i_ferro' }),
  g('g10', 'p_fernanda', 6, { institutionId: 'i_fmglp', scope: 'nacional' }),
  g('g11', 'p_luiza', 7, { institutionId: 'i_forca' }),
  g('g12', 'p_roberto', 8, { institutionId: 'i_flperj', scope: 'estadual' }),
  g('g13', 'p_tatiane', 9, { institutionId: 'i_forca', scope: 'institucional' }),
  g('g14', 'p_mariana', 4, { institutionId: 'i_ferro' }),
  g('g15', 'p_bruno', 4, { institutionId: 'i_guanabara' }),
  g('g16', 'p_camila', 4, { institutionId: 'i_forca', status: 'pendente', history: [{ at: rel(-2), by: 'p_camila', to: 'pendente' }], start: relDate(-2), data: { atestadoValidade: relDate(300), antidopagemValidade: relDate(350) } }),
  g('g17', 'p_joao', 3, { institutionId: 'i_mare', status: 'complementacao', history: [{ at: rel(-4), by: 'p_rafael', to: 'complementacao' }], start: relDate(-5) }),
]

export const seedInstitutions: Institution[] = [
  { id: 'i_cblp', name: 'Confederação Brasileira de Levantamento de Pesos', shortName: 'CBLP', type: 'confederacao', uf: 'RJ', city: 'Rio de Janeiro', email: 'contato@cblp.org.br', status: 'ativo' },
  { id: 'i_flperj', name: 'Federação de Levantamento de Pesos do Estado do Rio de Janeiro', shortName: 'FLPERJ', type: 'federacao', uf: 'RJ', city: 'Rio de Janeiro', parentId: 'i_cblp', email: 'contato@flperj.org.br', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(200) } },
  { id: 'i_fplp', name: 'Federação Paulista de Levantamento de Pesos', shortName: 'FPLP', type: 'federacao', uf: 'SP', city: 'São Paulo', parentId: 'i_cblp', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(160) } },
  { id: 'i_fmglp', name: 'Federação Mineira de Levantamento de Pesos', shortName: 'FMGLP', type: 'federacao', uf: 'MG', city: 'Belo Horizonte', parentId: 'i_cblp', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(90) } },
  { id: 'i_forca', name: 'Clube Força Carioca', shortName: 'Força Carioca', type: 'clube', uf: 'RJ', city: 'Niterói', address: 'Av. Visconde do Rio Branco, 880 — Centro, Niterói/RJ', parentId: 'i_flperj', email: 'secretaria@forcacarioca.com.br', phone: '(21) 2611-9090', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(24) } },
  { id: 'i_guanabara', name: 'Associação Atlética Guanabara', shortName: 'AA Guanabara', type: 'associacao', uf: 'RJ', city: 'Rio de Janeiro', parentId: 'i_flperj', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(140) } },
  { id: 'i_mare', name: 'Núcleo Maré em Movimento', shortName: 'Núcleo Maré', type: 'nucleo', uf: 'RJ', city: 'Rio de Janeiro', parentId: 'i_flperj', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(300) } },
  { id: 'i_ferro', name: 'Equipe Ferro Paulista', shortName: 'Ferro Paulista', type: 'clube', uf: 'SP', city: 'Campinas', parentId: 'i_fplp', status: 'ativo', affiliation: { status: 'ativo', validUntil: relDate(70) } },
]

export const seedRepresentations: Representation[] = [
  { id: 'r1', personId: 'p_roberto', institutionId: 'i_flperj', role: 'Presidente', powers: ['gerir_vinculos', 'enviar_demandas', 'ver_indicadores', 'importar_lote', 'enviar_comunicados'], start: relDate(-1100), status: 'ativo' },
  { id: 'r2', personId: 'p_tatiane', institutionId: 'i_forca', role: 'Secretária-geral', powers: ['gerir_vinculos', 'enviar_demandas', 'importar_lote', 'ver_indicadores'], start: relDate(-1000), status: 'ativo' },
]

export const seedVinculos: Vinculo[] = [
  { id: 'v1', personId: 'p_ana', kind: 'atleta', institutionId: 'i_forca', coachId: 'p_carlos', start: relDate(-716), status: 'ativo', history: [{ at: rel(-716), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v2', personId: 'p_lucas', kind: 'atleta', institutionId: 'i_forca', coachId: 'p_carlos', start: relDate(-300), status: 'ativo', history: [{ at: rel(-300), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v3', personId: 'p_pedro', kind: 'iniciante', institutionId: 'i_forca', coachId: 'p_carlos', start: relDate(-110), status: 'ativo', history: [{ at: rel(-110), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v4', personId: 'p_carlos', kind: 'treinador', institutionId: 'i_forca', start: relDate(-1500), status: 'ativo', history: [{ at: rel(-1500), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v5', personId: 'p_mariana', kind: 'atleta', institutionId: 'i_ferro', coachId: 'p_diego', start: relDate(-900), status: 'ativo', history: [{ at: rel(-900), by: 'p_rafael', to: 'ativo' }] },
  // Bruno: transferência preserva histórico (vínculo anterior encerrado, novo aponta para a origem)
  { id: 'v6', personId: 'p_bruno', kind: 'atleta', institutionId: 'i_forca', coachId: 'p_carlos', start: relDate(-1300), end: relDate(-200), status: 'inativo', history: [{ at: rel(-1300), by: 'p_rafael', to: 'ativo' }, { at: rel(-200), by: 'p_rafael', to: 'inativo', reason: 'Transferência para AA Guanabara' }] },
  { id: 'v7', personId: 'p_bruno', kind: 'atleta', institutionId: 'i_guanabara', start: relDate(-200), status: 'ativo', originVinculoId: 'v6', history: [{ at: rel(-200), by: 'p_rafael', to: 'ativo', reason: 'Transferência aprovada' }] },
  { id: 'v8', personId: 'p_camila', kind: 'atleta', institutionId: 'i_forca', coachId: 'p_carlos', start: relDate(-2), status: 'pendente', history: [{ at: rel(-2), by: 'p_camila', to: 'pendente' }], requestedAt: rel(-2) },
  { id: 'v9', personId: 'p_joao', kind: 'iniciante', institutionId: 'i_mare', start: relDate(-5), status: 'complementacao', history: [{ at: rel(-4), by: 'p_rafael', to: 'complementacao', reason: 'Documento do responsável' }] },
  { id: 'v10', personId: 'p_luiza', kind: 'profissional', institutionId: 'i_forca', start: relDate(-400), status: 'ativo', history: [{ at: rel(-400), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v11', personId: 'p_fernanda', kind: 'arbitro', institutionId: 'i_fmglp', category: 'Árbitra nacional', start: relDate(-650), status: 'ativo', history: [{ at: rel(-650), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v12', personId: 'p_carlos', kind: 'arbitro', institutionId: 'i_flperj', category: 'Árbitro estadual', start: relDate(-700), status: 'ativo', history: [{ at: rel(-700), by: 'p_rafael', to: 'ativo' }] },
  { id: 'v13', personId: 'p_diego', kind: 'treinador', institutionId: 'i_ferro', start: relDate(-800), status: 'ativo', history: [{ at: rel(-800), by: 'p_rafael', to: 'ativo' }] },
]

export const seedGuardianships: Guardianship[] = [
  { id: 'gd1', kind: 'responsavel', holderId: 'p_claudia', subjectId: 'p_pedro', relation: 'Mãe', powers: ['ver_cadastro', 'ver_treinos', 'abrir_demandas', 'assinar_documentos'], start: relDate(-120), status: 'ativo' },
  { id: 'gd2', kind: 'comissao', holderId: 'p_luiza', subjectId: 'p_ana', relation: 'Nutricionista da comissão técnica', powers: ['ver_treinos', 'ver_execucoes'], start: relDate(-180), end: relDate(120), status: 'ativo' },
]

const dv = (fileName: string, days: number, by: string, size = 380000) => ({ v: 1, fileName, size, at: rel(days), by })

export const seedDocuments: DocumentRec[] = [
  { id: 'doc1', ownerKind: 'pessoa', ownerId: 'p_ana', type: DOC.id, status: 'aprovado', required: true, versions: [dv('rg-ana-beatriz.pdf', -716, 'p_ana')], reviewedBy: 'p_rafael' },
  { id: 'doc2', ownerKind: 'pessoa', ownerId: 'p_ana', type: DOC.medical, status: 'aprovado', required: true, restricted: true, validUntil: relDate(12), versions: [{ v: 1, fileName: 'atestado-2025.pdf', size: 210000, at: rel(-720), by: 'p_ana' }, { v: 2, fileName: 'atestado-2026.pdf', size: 245000, at: rel(-353), by: 'p_ana', note: 'Renovação anual' }], reviewedBy: 'p_rafael' },
  { id: 'doc3', ownerKind: 'pessoa', ownerId: 'p_ana', type: 'Comprovante de residência', status: 'aprovado', required: true, versions: [dv('comprovante-icarai.pdf', -360, 'p_ana')] },
  { id: 'doc4', ownerKind: 'pessoa', ownerId: 'p_pedro', type: DOC.guardianId, status: 'aprovado', required: true, versions: [dv('rg-claudia-lima.pdf', -112, 'p_claudia')] },
  { id: 'doc5', ownerKind: 'pessoa', ownerId: 'p_pedro', type: DOC.medical, status: 'aprovado', required: true, restricted: true, validUntil: relDate(6), versions: [dv('atestado-pedro.pdf', -359, 'p_claudia')] },
  { id: 'doc6', ownerKind: 'pessoa', ownerId: 'p_pedro', type: DOC.id, status: 'aprovado', required: true, versions: [dv('certidao-pedro.pdf', -118, 'p_claudia')] },
  { id: 'doc7', ownerKind: 'pessoa', ownerId: 'p_fernanda', type: DOC.referee, status: 'aprovado', versions: [dv('certificado-arbitragem.pdf', -600, 'p_fernanda')], validUntil: relDate(410) },
  { id: 'doc8', ownerKind: 'instituicao', ownerId: 'i_forca', type: DOC.statute, status: 'aprovado', required: true, versions: [dv('estatuto-forca-carioca.pdf', -1000, 'p_tatiane', 1200000)] },
  { id: 'doc9', ownerKind: 'instituicao', ownerId: 'i_forca', type: 'Ata de eleição da diretoria', status: 'em_analise', required: true, versions: [dv('ata-eleicao-2026.pdf', -1, 'p_tatiane', 640000)] },
  { id: 'doc10', ownerKind: 'pessoa', ownerId: 'p_camila', type: DOC.id, status: 'em_analise', required: true, versions: [dv('rg-camila.jpg', -2, 'p_camila', 1800000)] },
  { id: 'doc11', ownerKind: 'pessoa', ownerId: 'p_camila', type: DOC.medical, status: 'em_analise', required: true, restricted: true, validUntil: relDate(300), versions: [dv('atestado-camila.pdf', -2, 'p_camila')] },
  { id: 'doc12', ownerKind: 'pessoa', ownerId: 'p_luiza', type: DOC.council, status: 'aprovado', versions: [dv('crn-luiza.pdf', -400, 'p_luiza')] },
  { id: 'doc13', ownerKind: 'pessoa', ownerId: 'p_carlos', type: DOC.cref, status: 'aprovado', validUntil: relDate(220), versions: [dv('cref-carlos.pdf', -500, 'p_carlos')] },
  { id: 'doc14', ownerKind: 'pessoa', ownerId: 'p_joao', type: DOC.guardianId, status: 'pendente', required: true, versions: [] },
  { id: 'doc15', ownerKind: 'pessoa', ownerId: 'p_lucas', type: DOC.medical, status: 'aprovado', required: true, restricted: true, validUntil: relDate(4), versions: [dv('atestado-lucas.pdf', -361, 'p_lucas')] },
]

/** Organograma do perfil Interno: 10 setores, todos ligados à Presidência. */
export const seedSectors: Sector[] = [
  { id: 's_pres', name: 'Presidência', description: 'Consulta a tudo: relatórios, cadastros e atividades. Só executa o que os setores delegarem' },
  { id: 's_sec', name: 'Secretaria', description: 'Operação administrativa: recebe e encaminha demandas, valida e suspende cadastros' },
  { id: 's_oper', name: 'Operacional', description: 'Competições, inscrições e resultados' },
  { id: 's_tec', name: 'Técnico', description: 'Atletas, iniciantes, treinadores e árbitros; estatutos e contratos sociais' },
  { id: 's_fin', name: 'Financeiro', description: 'Contas a receber e a pagar' },
  { id: 's_integ', name: 'Integridade e Compliance', description: 'Antidopagem, denúncias, código de conduta, auditoria interna e registro de acessos' },
  { id: 's_jur', name: 'Jurídico', description: 'Termos LGPD, contratos, pedidos dos titulares, ações e prestação de contas' },
  { id: 's_inst', name: 'Integração', description: 'Relacionamento com federações, entidades, COB, IWF e poder público' },
  { id: 's_mkt', name: 'Marketing', description: 'Comunicação e patrocinadores' },
  { id: 's_proj', name: 'Projetos', description: 'Projetos ao COB e a entidades públicas e privadas, Lei de Incentivo e editais' },
]

export const seedDemandTypes: DemandType[] = [
  { id: 't_decl', name: 'Declaração ou documento', sectorId: 's_sec', slaDays: 3, description: 'Declaração de vínculo, participação ou filiação' },
  { id: 't_cad', name: 'Atualização cadastral', sectorId: 's_sec', slaDays: 3, description: 'Correção de dados que exigem nova análise' },
  { id: 't_transf', name: 'Transferência de vínculo', sectorId: 's_sec', slaDays: 10, description: 'Mudança de entidade ou federação' },
  { id: 't_filia', name: 'Filiação ou renovação', sectorId: 's_sec', slaDays: 7, description: 'Filiação de federação ou entidade' },
  { id: 't_evento', name: 'Competições e inscrições', sectorId: 's_oper', slaDays: 5, description: 'Campeonatos, seletivas e resultados' },
  { id: 't_arb', name: 'Arbitragem', sectorId: 's_tec', slaDays: 7, description: 'Habilitação, escala e mudança de nível' },
  { id: 't_fin', name: 'Financeiro', sectorId: 's_fin', slaDays: 5, description: 'Contas a pagar, a receber e reembolsos' },
  { id: 't_curso', name: 'Cursos e certificados', sectorId: 's_tec', slaDays: 4, description: 'Matrícula, correção de certificado' },
  { id: 't_integ', name: 'Integridade e antidopagem', sectorId: 's_integ', slaDays: 5, description: 'Denúncias, conduta e curso antidopagem' },
  { id: 't_lgpd', name: 'Meus dados pessoais (LGPD)', sectorId: 's_jur', slaDays: 15, description: 'Acesso, correção ou eliminação de dados. Resposta em até 15 dias' },
  { id: 't_duvida', name: 'Dúvida ou orientação', sectorId: 's_sec', slaDays: 2, description: 'Perguntas gerais sobre procedimentos' },
  { id: 't_outros', name: 'Outras demandas', sectorId: 's_sec', slaDays: 5, description: 'Qualquer assunto que não esteja nesta lista' },
  { id: 't_doc', name: 'Envio de documento', sectorId: 's_sec', slaDays: 5, description: 'Pedido da CBLP para envio de documento' },
  { id: 't_susp', name: 'Pedido de suspensão', sectorId: 's_sec', slaDays: 2, description: 'Pedido de Integridade e Compliance à Secretaria' },
  { id: 't_int', name: 'Tarefa interna', sectorId: 's_sec', slaDays: 3, description: 'Tarefa entre setores' },
]

const ev = (id: string, days: number, by: string, kind: Demand['events'][number]['kind'], text?: string, visibility: 'publica' | 'interna' = 'publica', extra: Partial<Demand['events'][number]> = {}) => ({ id, at: rel(days, 9 + (Math.abs(days * 7) % 8), 15), by, kind, text, visibility, ...extra })

export const seedDemands: Demand[] = [
  {
    id: 'd1', protocol: 'CBLP-2026-004812', flow: 'atendimento', authorId: 'p_ana', type: 't_decl', subject: 'Declaração de vínculo para o Bolsa Atleta',
    description: 'Preciso de uma declaração de vínculo ativo com o Clube Força Carioca e participação no Campeonato Brasileiro 2026 para anexar ao pedido do Bolsa Atleta. O prazo do edital termina no fim do mês.',
    sectorId: 's_sec', assigneeId: 'p_juliana', priority: 'alta', dueAt: rel(1, 18), status: 'atendimento', createdAt: rel(-2, 9), updatedAt: rel(-1, 15), firstResponseAt: rel(-2, 14),
    events: [
      ev('e1', -2, 'p_ana', 'criada', 'Solicitação registrada.'),
      ev('e2', -2, 'p_juliana', 'atribuicao', 'Atribuída a Juliana Prado (Secretaria).', 'publica', { from: 'aberta', to: 'atendimento' }),
      ev('e3', -2, 'p_juliana', 'mensagem', 'Olá, Ana. Já estamos preparando a declaração. Você precisa que conste o resultado do Brasileiro ou apenas a participação?'),
      ev('e4', -1, 'p_ana', 'mensagem', 'Só a participação e o vínculo ativo, por favor.'),
      ev('e5', -1, 'p_juliana', 'nota', 'Vínculo conferido no cadastro: ativo desde 2024, sem pendências. Assinatura do presidente necessária — pedir ao Marcos na sexta.', 'interna'),
    ],
  },
  {
    id: 'd2', protocol: 'CBLP-2026-004790', flow: 'atendimento', authorId: 'p_tatiane', actingInstitutionId: 'i_forca', type: 't_filia', subject: 'Renovação da filiação anual 2027 — Força Carioca',
    description: 'Encaminhamos a ata de eleição da nova diretoria e o comprovante de filiação para renovação da filiação do clube.',
    sectorId: 's_sec', assigneeId: 'p_rafael', priority: 'normal', dueAt: rel(3, 18), status: 'aguardando_decisao', createdAt: rel(-4, 10), updatedAt: rel(-1, 11), firstResponseAt: rel(-4, 16),
    events: [
      ev('e6', -4, 'p_tatiane', 'criada', 'Solicitação registrada em nome de Clube Força Carioca.'),
      ev('e7', -4, 'p_tatiane', 'anexo', undefined, 'publica', { attachment: { fileName: 'ata-eleicao-2026.pdf', size: 640000, docId: 'doc9' } }),
      ev('e8', -4, 'p_juliana', 'atribuicao', 'Triagem: setor Secretaria, responsável Rafael Nogueira.', 'publica', { from: 'aberta', to: 'triagem' }),
      ev('e9', -3, 'p_rafael', 'status', 'Análise documental iniciada.', 'publica', { from: 'triagem', to: 'atendimento' }),
      ev('e10', -1, 'p_rafael', 'nota', 'Documentação completa. Mudança de presidente exige homologação do gestor antes de renovar.', 'interna'),
      ev('e11', -1, 'p_rafael', 'encaminhamento', 'Encaminhada a Marcos Vianna para decisão.', 'publica', { from: 'atendimento', to: 'aguardando_decisao' }),
    ],
  },
  {
    id: 'd3', protocol: 'CBLP-2026-004833', flow: 'atendimento', authorId: 'p_fernanda', type: 't_arb', subject: 'Credenciamento para o Sul-Americano Interclubes',
    description: 'Gostaria de ser considerada para a equipe de arbitragem do Sul-Americano Interclubes. Meu certificado nacional está válido.',
    priority: 'normal', dueAt: rel(6, 18), status: 'aberta', createdAt: rel(0, 8, 40), updatedAt: rel(0, 8, 40),
    events: [ev('e12', 0, 'p_fernanda', 'criada', 'Solicitação registrada.')],
  },
  {
    id: 'd4', protocol: 'CBLP-2026-004829', flow: 'atendimento', authorId: 'p_roberto', actingInstitutionId: 'i_flperj', type: 't_evento', subject: 'Inscrição coletiva — Campeonato Brasileiro Sub-17',
    description: 'Envio da relação de 14 atletas da FLPERJ para o Campeonato Brasileiro Sub-17. Solicitamos conferência de filiação de todos.',
    sectorId: 's_oper', priority: 'alta', dueAt: rel(2, 18), status: 'triagem', createdAt: rel(-1, 11), updatedAt: rel(-1, 11),
    events: [ev('e13', -1, 'p_roberto', 'criada', 'Solicitação registrada em nome de FLPERJ.'), ev('e14', -1, 'p_juliana', 'status', 'Encaminhada ao setor Operacional.', 'publica', { from: 'aberta', to: 'triagem' })],
  },
  {
    id: 'd5', protocol: 'CBLP-2026-004650', flow: 'atendimento', authorId: 'p_carlos', type: 't_duvida', subject: 'Vínculo de atleta transferido continua na minha lista?',
    description: 'O atleta Bruno Tavares foi transferido para a AA Guanabara. Ele ainda deveria aparecer para mim?',
    sectorId: 's_sec', assigneeId: 'p_juliana', priority: 'baixa', dueAt: rel(-18), status: 'concluida', createdAt: rel(-21), updatedAt: rel(-19), firstResponseAt: rel(-20), closedAt: rel(-19),
    events: [
      ev('e15', -21, 'p_carlos', 'criada', 'Solicitação registrada.'),
      ev('e16', -20, 'p_juliana', 'mensagem', 'Oi, Carlos. Com a transferência o vínculo antigo foi encerrado e o acesso aos treinos do Bruno foi revogado. O histórico do período em que ele treinou com você continua preservado.'),
      ev('e17', -19, 'p_juliana', 'status', 'Concluída: orientação prestada.', 'publica', { from: 'atendimento', to: 'concluida' }),
    ],
  },
  // Gestão → usuários: um pedido para vários destinatários gera acompanhamentos individuais
  {
    id: 'd6', protocol: 'CBLP-2026-004801', flow: 'gestao', authorId: 'p_juliana', type: 't_doc', subject: 'Atestado médico atualizado para o Brasileiro',
    description: 'Para confirmar a inscrição no Campeonato Brasileiro, envie o atestado médico de aptidão com validade até a data da competição.',
    sectorId: 's_sec', priority: 'alta', dueAt: rel(5, 18), status: 'atendimento', createdAt: rel(-3, 14), updatedAt: rel(-3, 14),
    events: [ev('e18', -3, 'p_juliana', 'criada', 'Pedido enviado a 3 destinatários.')],
  },
  { id: 'd6a', parentId: 'd6', protocol: 'CBLP-2026-004801-1', flow: 'gestao', authorId: 'p_juliana', recipientId: 'p_ana', type: 't_doc', subject: 'Atestado médico atualizado para o Brasileiro', description: 'Para confirmar a inscrição no Campeonato Brasileiro, envie o atestado médico de aptidão com validade até a data da competição.', sectorId: 's_sec', priority: 'alta', dueAt: rel(5, 18), status: 'aguardando_complemento', createdAt: rel(-3, 14), updatedAt: rel(-3, 14), events: [ev('e19', -3, 'p_juliana', 'criada', 'Pedido recebido.'), ev('e19b', -3, 'p_ana', 'leitura', 'Lido por Ana Beatriz Costa.')] },
  { id: 'd6b', parentId: 'd6', protocol: 'CBLP-2026-004801-2', flow: 'gestao', authorId: 'p_juliana', recipientId: 'p_lucas', type: 't_doc', subject: 'Atestado médico atualizado para o Brasileiro', description: 'Para confirmar a inscrição no Campeonato Brasileiro, envie o atestado médico de aptidão com validade até a data da competição.', sectorId: 's_sec', priority: 'alta', dueAt: rel(5, 18), status: 'concluida', createdAt: rel(-3, 14), updatedAt: rel(-1, 9), closedAt: rel(-1, 9), firstResponseAt: rel(-2, 20), events: [ev('e20', -3, 'p_juliana', 'criada', 'Pedido recebido.'), ev('e21', -2, 'p_lucas', 'anexo', 'Segue atestado.', 'publica', { attachment: { fileName: 'atestado-lucas-2026.pdf', size: 230000 } }), ev('e22', -1, 'p_rafael', 'status', 'Documento conferido.', 'publica', { from: 'aguardando_complemento', to: 'concluida' })] },
  { id: 'd6c', parentId: 'd6', protocol: 'CBLP-2026-004801-3', flow: 'gestao', authorId: 'p_juliana', recipientId: 'p_pedro', type: 't_doc', subject: 'Atestado médico atualizado para o Brasileiro', description: 'Para confirmar a inscrição no Campeonato Brasileiro, envie o atestado médico de aptidão com validade até a data da competição.', sectorId: 's_sec', priority: 'alta', dueAt: rel(5, 18), status: 'aguardando_complemento', createdAt: rel(-3, 14), updatedAt: rel(-3, 14), events: [ev('e23', -3, 'p_juliana', 'criada', 'Pedido recebido.')] },
  {
    id: 'd7', protocol: 'CBLP-2026-004815', flow: 'interno', authorId: 'p_juliana', type: 't_int', subject: 'Conferir lote importado pela Força Carioca',
    description: 'O clube importou 6 cadastros. Dois ficaram em revisão por possível duplicidade. Favor conferir antes da ativação.',
    sectorId: 's_sec', assigneeId: 'p_rafael', priority: 'normal', dueAt: rel(-1, 18), status: 'atendimento', createdAt: rel(-3, 11), updatedAt: rel(-2, 10), firstResponseAt: rel(-2, 10),
    events: [ev('e24', -3, 'p_juliana', 'criada', 'Atividade interna criada para a Secretaria.', 'interna'), ev('e25', -2, 'p_rafael', 'nota', 'Iniciando a conferência. Camila de Souza Reis parece ser a mesma pessoa do cadastro inativo CBLP-022400.', 'interna')],
  },
  {
    id: 'd8', protocol: 'CBLP-2026-004702', flow: 'atendimento', authorId: 'p_mariana', type: 't_fin', subject: 'Reembolso de passagem para a seletiva',
    description: 'Comprei a passagem para a seletiva nacional e tenho o comprovante. Solicito o reembolso previsto na convocação.',
    sectorId: 's_fin', priority: 'normal', dueAt: rel(-3, 18), status: 'triagem', createdAt: rel(-9), updatedAt: rel(-8), firstResponseAt: rel(-8),
    events: [ev('e26', -9, 'p_mariana', 'criada', 'Solicitação registrada.'), ev('e27', -8, 'p_juliana', 'status', 'Encaminhada ao Financeiro.', 'publica', { from: 'aberta', to: 'triagem' })],
  },
  {
    id: 'd9', protocol: 'CBLP-2026-004780', flow: 'atendimento', authorId: 'p_lucas', type: 't_cad', subject: 'Correção da data de nascimento',
    description: 'Minha data de nascimento está errada no cadastro (aparece 2006-09-08, o correto é 2006-08-09).',
    sectorId: 's_sec', assigneeId: 'p_rafael', priority: 'normal', dueAt: rel(1, 18), status: 'aguardando_complemento', slaPaused: true, createdAt: rel(-5), updatedAt: rel(-4), firstResponseAt: rel(-4),
    events: [ev('e28', -5, 'p_lucas', 'criada', 'Solicitação registrada.'), ev('e29', -4, 'p_rafael', 'mensagem', 'Lucas, para alterar a data de nascimento precisamos de uma foto do documento de identidade com a data correta. O prazo fica suspenso até o envio.', 'publica', { from: 'atendimento', to: 'aguardando_complemento' })],
  },
  {
    id: 'd10', protocol: 'CBLP-2026-004600', flow: 'atendimento', authorId: 'p_ana', type: 't_evento', subject: 'Inscrição no Open de Verão',
    description: 'Quero me inscrever no Open de Verão em janeiro.', priority: 'baixa', dueAt: rel(-30), status: 'cancelada', createdAt: rel(-35), updatedAt: rel(-34), closedAt: rel(-34),
    events: [ev('e30', -35, 'p_ana', 'criada', 'Solicitação registrada.'), ev('e31', -34, 'p_ana', 'status', 'Cancelada pela solicitante: inscrição feita pelo clube.', 'publica', { from: 'aberta', to: 'cancelada' })],
  },
]

export const seedExercises: Exercise[] = [
  { id: 'x1', name: 'Arranco', group: 'Arranco', cues: ['Barra próxima ao corpo', 'Extensão completa de quadril', 'Receber em agachamento estável'], videoMinutes: 2 },
  { id: 'x2', name: 'Arranco suspenso (acima do joelho)', group: 'Arranco', cues: ['Tronco à frente da barra', 'Puxada vertical', 'Cotovelos altos e para fora'], videoMinutes: 2 },
  { id: 'x3', name: 'Arremesso (primeiro e segundo tempo)', group: 'Arremesso', cues: ['Primeira puxada controlada', 'Receber na posição de frente', 'Mergulho e impulsão retos'], videoMinutes: 3 },
  { id: 'x4', name: 'Primeiro tempo', group: 'Arremesso', cues: ['Pés na largura do quadril', 'Cotovelos rápidos', 'Levantar do agachamento com tronco firme'], videoMinutes: 2 },
  { id: 'x5', name: 'Segundo tempo dividido (jerk)', group: 'Arremesso', cues: ['Mergulho curto', 'Afastamento ântero-posterior', 'Travar cotovelos'], videoMinutes: 2 },
  { id: 'x6', name: 'Agachamento frontal', group: 'Agachamento', cues: ['Cotovelos altos', 'Joelhos alinhados com os pés', 'Descer controlado'], videoMinutes: 1 },
  { id: 'x7', name: 'Agachamento livre (barra atrás)', group: 'Agachamento', cues: ['Abdômen ativo', 'Profundidade completa', 'Subida com quadril e tronco juntos'], videoMinutes: 1 },
  { id: 'x8', name: 'Agachamento com barra acima da cabeça', group: 'Agachamento', cues: ['Pegada de arranco', 'Ombros ativos', 'Barra sobre o meio do pé'], videoMinutes: 2 },
  { id: 'x9', name: 'Puxada de arranco', group: 'Puxadas', cues: ['Mesma trajetória do arranco', 'Extensão completa', 'Sem flexionar cotovelos cedo'], videoMinutes: 1 },
  { id: 'x10', name: 'Puxada de arremesso', group: 'Puxadas', cues: ['Peso nos calcanhares no início', 'Encolhimento no final'], videoMinutes: 1 },
  { id: 'x11', name: 'Levantamento terra romeno', group: 'Acessórios', cues: ['Joelhos levemente flexionados', 'Coluna neutra'], videoMinutes: 1 },
  { id: 'x12', name: 'Desenvolvimento militar', group: 'Acessórios', cues: ['Glúteos contraídos', 'Barra passa próxima ao rosto'], videoMinutes: 1 },
  { id: 'x13', name: 'Prancha frontal', group: 'Acessórios', cues: ['Quadril alinhado', 'Respiração contínua'], videoMinutes: 1 },
  { id: 'x14', name: 'Mobilidade de tornozelo e quadril', group: 'Mobilidade', cues: ['Movimentos lentos', 'Sem dor'], videoMinutes: 4 },
  { id: 'x15', name: 'Técnica com bastão (sequência de arranco)', group: 'Mobilidade', cues: ['Posições de passagem', 'Ritmo constante'], videoMinutes: 3 },
]

export const seedPlans: Plan[] = [
  { id: 'pl1', coachId: 'p_carlos', athleteIds: ['p_ana'], title: 'Ciclo preparatório — Brasileiro Adulto', goal: 'Elevar o total para 195 kg mantendo a técnica do arranco acima de 85%.', start: relDate(-14), end: relDate(21), status: 'publicado', createdAt: rel(-16), publishedAt: rel(-15) },
  { id: 'pl2', coachId: 'p_carlos', athleteIds: ['p_pedro', 'p_lucas'], title: 'Base técnica — grupo de formação', goal: 'Consolidar as posições do arranco e do arremesso com cargas leves.', start: relDate(-7), end: relDate(28), status: 'publicado', createdAt: rel(-9), publishedAt: rel(-8) },
  { id: 'pl3', coachId: 'p_carlos', athleteIds: ['p_ana'], title: 'Transição pós-competição', goal: 'Recuperação ativa e mobilidade após o Brasileiro.', start: relDate(22), end: relDate(36), status: 'rascunho', createdAt: rel(-1) },
  { id: 'pl4', coachId: 'p_diego', athleteIds: ['p_mariana'], title: 'Bloco de força — Mariana', goal: 'Força máxima no agachamento.', start: relDate(-10), end: relDate(20), status: 'publicado', createdAt: rel(-11), publishedAt: rel(-11) },
]

const it = (id: string, exerciseId: string, sets: number, reps: string, load: string, rest = '2 min', notes?: string) => ({ id, exerciseId, sets, reps, load, rest, notes })
const ver = (by: string, days: number) => [{ v: 1, at: rel(days), by, summary: 'Sessão publicada' }]

export const seedSessions: Session[] = [
  { id: 'ss1', planId: 'pl1', date: relDate(-3), title: 'Arranco técnico + agachamento', guidance: 'Foco em velocidade sob a barra. Pare a série se perder a posição de recepção.', items: [it('i1', 'x14', 1, '10 min', '—', '—'), it('i2', 'x1', 6, '2', '75%'), it('i3', 'x9', 4, '3', '90%'), it('i4', 'x6', 5, '3', '80%', '3 min')], version: 1, versions: ver('p_carlos', -15) },
  { id: 'ss2', planId: 'pl1', date: relDate(-1), title: 'Arremesso pesado', guidance: 'Subir até 85% com boa execução. Registre vídeo da série mais pesada.', items: [it('i5', 'x15', 1, '5 min', 'bastão', '—'), it('i6', 'x3', 5, '1+1', '85%', '2 min 30 s'), it('i7', 'x10', 4, '3', '100%'), it('i8', 'x7', 4, '4', '78%', '3 min')], version: 2, versions: [{ v: 1, at: rel(-15), by: 'p_carlos', summary: 'Sessão publicada' }, { v: 2, at: rel(-4), by: 'p_carlos', summary: 'Arremesso de 80% para 85%' }] },
  { id: 'ss3', planId: 'pl1', date: relDate(0), title: 'Arranco pesado + acessórios', guidance: 'Aqueça bem os ombros. Se o arranco a 82% passar com folga, faça mais 2 séries simples a 85%.', items: [it('i9', 'x14', 1, '10 min', '—', '—'), it('i10', 'x2', 3, '2', '70%'), it('i11', 'x1', 5, '1', '82%', '2 min 30 s'), it('i12', 'x8', 3, '3', '60%'), it('i13', 'x13', 3, '45 s', 'peso corporal', '1 min')], version: 1, versions: ver('p_carlos', -15) },
  { id: 'ss4', planId: 'pl1', date: relDate(2), title: 'Recuperação ativa', items: [it('i14', 'x14', 1, '20 min', '—', '—'), it('i15', 'x15', 3, '5', 'bastão', '1 min')], version: 1, versions: ver('p_carlos', -15) },
  { id: 'ss5', planId: 'pl1', date: relDate(3), title: 'Simulado de competição', guidance: 'Três tentativas no arranco e três no arremesso, com intervalos de competição.', items: [it('i16', 'x1', 3, '1', '88% / 92% / 95%', '3 min'), it('i17', 'x3', 3, '1', '88% / 92% / 95%', '3 min')], version: 1, versions: ver('p_carlos', -15) },
  { id: 'ss6', planId: 'pl2', date: relDate(-2), title: 'Posições do arranco', items: [it('i18', 'x15', 4, '5', 'bastão', '1 min'), it('i19', 'x8', 4, '5', 'barra vazia', '1 min 30 s'), it('i20', 'x9', 3, '5', '20 kg')], version: 1, versions: ver('p_carlos', -8) },
  { id: 'ss7', planId: 'pl2', date: relDate(0), title: 'Primeiro tempo e agachamento frontal', guidance: 'Movimento antes da carga. Filmem uma série de primeiro tempo de lado.', items: [it('i21', 'x14', 1, '8 min', '—', '—'), it('i22', 'x4', 5, '3', '25 kg'), it('i23', 'x6', 4, '5', '30 kg')], version: 1, versions: ver('p_carlos', -8) },
  { id: 'ss8', planId: 'pl2', date: relDate(2), title: 'Arranco com cargas leves', items: [it('i24', 'x2', 5, '3', '20 kg'), it('i25', 'x13', 3, '30 s', 'peso corporal', '1 min')], version: 1, versions: ver('p_carlos', -8) },
  { id: 'ss9', planId: 'pl3', date: relDate(23), title: 'Mobilidade geral', items: [it('i26', 'x14', 1, '25 min', '—', '—')], version: 1, versions: [] },
  { id: 'ss10', planId: 'pl4', date: relDate(0), title: 'Agachamento pesado', items: [it('i27', 'x7', 5, '3', '85%', '3 min')], version: 1, versions: ver('p_diego', -11) },
]

export const seedExecutions: Execution[] = [
  {
    id: 'ex1', sessionId: 'ss1', athleteId: 'p_ana', sessionVersion: 1, status: 'realizado', rpe: 7, at: rel(-3, 19), clientId: 'c-ex1', notes: 'Arranco fluindo bem. Agachamento pesou na última série.',
    results: [{ itemId: 'i1', done: 'sim', setsDone: 1, loadUsed: '—' }, { itemId: 'i2', done: 'sim', setsDone: 6, loadUsed: '64 kg' }, { itemId: 'i3', done: 'sim', setsDone: 4, loadUsed: '77 kg' }, { itemId: 'i4', done: 'sim', setsDone: 5, loadUsed: '92 kg' }],
    videos: [], feedback: [{ id: 'f1', by: 'p_carlos', at: rel(-2, 8), text: 'Boa sessão. No agachamento, mantenha os cotovelos altos na saída do buraco.' }],
  },
  {
    id: 'ex2', sessionId: 'ss2', athleteId: 'p_ana', sessionVersion: 2, status: 'parcial', rpe: 9, at: rel(-1, 20), clientId: 'c-ex2', notes: 'Errei duas vezes no segundo tempo a 85%. Fiz as outras séries a 82%.',
    results: [{ itemId: 'i5', done: 'sim', setsDone: 1, loadUsed: 'bastão' }, { itemId: 'i6', done: 'parcial', setsDone: 3, loadUsed: '90 kg' }, { itemId: 'i7', done: 'sim', setsDone: 4, loadUsed: '106 kg' }, { itemId: 'i8', done: 'nao', setsDone: 0, loadUsed: '—', note: 'Cansaço' }],
    videos: [{ id: 'vd1', fileName: 'arremesso-90kg.mp4', sizeMb: 38, durationSec: 22, itemId: 'i6', status: 'enviado', progress: 100 }], feedback: [],
  },
  {
    id: 'ex3', sessionId: 'ss6', athleteId: 'p_pedro', sessionVersion: 1, status: 'realizado', rpe: 5, at: rel(-2, 18), clientId: 'c-ex3',
    results: [{ itemId: 'i18', done: 'sim', setsDone: 4, loadUsed: 'bastão' }, { itemId: 'i19', done: 'sim', setsDone: 4, loadUsed: 'barra 15 kg' }, { itemId: 'i20', done: 'sim', setsDone: 3, loadUsed: '20 kg' }],
    videos: [], feedback: [{ id: 'f2', by: 'p_carlos', at: rel(-1, 9), text: 'Muito bem, Pedro! Na próxima, segure 2 segundos na posição de recepção.' }],
  },
  {
    id: 'ex4', sessionId: 'ss6', athleteId: 'p_lucas', sessionVersion: 1, status: 'realizado', rpe: 6, at: rel(-2, 19), clientId: 'c-ex4',
    results: [{ itemId: 'i18', done: 'sim', setsDone: 4, loadUsed: 'bastão' }, { itemId: 'i19', done: 'sim', setsDone: 4, loadUsed: '20 kg' }, { itemId: 'i20', done: 'sim', setsDone: 3, loadUsed: '40 kg' }],
    videos: [], feedback: [],
  },
]

const lessons = (prefix: string, items: [string, Lesson['kind'], number, string][]) => items.map(([title, kind, minutes, body], i) => ({ id: `${prefix}l${i + 1}`, title, kind, minutes, body }))
type Lesson = Course['modules'][number]['lessons'][number]

export const seedCourses: Course[] = [
  {
    id: 'c1', title: 'Fundamentos do Levantamento Olímpico', summary: 'As posições, as fases do arranco e do arremesso e os princípios de segurança no treino com barra.', audience: [3, 4, 5], requirements: 'Cadastro ativo como iniciante, atleta ou treinador.', hours: 12, enrollment: 'livre', availability: 'Disponível o ano todo', completionRule: 'Concluir todas as aulas e atingir 70% na avaliação final.', status: 'publicado', authorId: 'p_helena', instructorIds: ['p_carlos'], coverHue: 215, delivery: 'app',
    modules: [
      { id: 'c1m1', title: 'O esporte e a segurança', lessons: lessons('c1m1', [['Como funciona uma competição', 'video', 9, 'Cada atleta tem três tentativas no arranco e três no arremesso. O total é a soma da melhor tentativa válida de cada movimento. As categorias são definidas por peso corporal e idade.'], ['Equipamento e área de treino', 'texto', 6, 'Barra olímpica de 20 kg (masculina) ou 15 kg (feminina), anilhas emborrachadas, presilhas e plataforma. Nunca treine sem presilhas a partir de cargas submáximas.'], ['Aquecimento e mobilidade', 'video', 12, 'Mobilidade de tornozelo, quadril e ombros. Sequência com bastão antes da barra.']]) },
      { id: 'c1m2', title: 'O arranco', lessons: lessons('c1m2', [['Posição inicial e primeira puxada', 'video', 14, 'Pés na largura do quadril, pegada larga, ombros à frente da barra. A primeira puxada leva a barra até acima dos joelhos sem pressa.'], ['Segunda puxada e recepção', 'video', 15, 'Extensão completa de quadril, joelhos e tornozelos, seguida de puxada rápida para baixo da barra.'], ['Erros comuns no arranco', 'material', 8, 'Guia ilustrado em PDF com os 8 erros mais frequentes e exercícios corretivos.']]) },
      { id: 'c1m3', title: 'O arremesso', lessons: lessons('c1m3', [['Primeiro tempo', 'video', 13, 'Recepção na posição de frente com cotovelos altos.'], ['Segundo tempo dividido', 'video', 12, 'Mergulho curto, impulsão e afastamento das pernas.'], ['Encontro ao vivo: tira-dúvidas', 'ao_vivo', 60, 'Encontro on-line com o instrutor. Data e link aparecem aqui quando a turma for aberta.']]) },
    ],
    quiz: { passPercent: 70, maxAttempts: 3, questions: [
      { id: 'q1', text: 'Quantas tentativas cada atleta tem em cada movimento numa competição?', options: ['Duas', 'Três', 'Quatro', 'Ilimitadas até acertar'], correct: 1 },
      { id: 'q2', text: 'O total olímpico é:', options: ['A média das tentativas', 'A soma da melhor tentativa válida do arranco e do arremesso', 'A maior carga levantada no dia', 'A soma de todas as tentativas'], correct: 1 },
      { id: 'q3', text: 'Na recepção do primeiro tempo, os cotovelos devem ficar:', options: ['Apontados para baixo', 'Altos, à frente da barra', 'Colados ao tronco', 'Estendidos'], correct: 1 },
      { id: 'q4', text: 'Qual item de segurança deve ser usado a partir de cargas submáximas?', options: ['Luvas', 'Presilhas na barra', 'Cinto obrigatório', 'Joelheiras'], correct: 1 },
      { id: 'q5', text: 'A segunda puxada termina com:', options: ['Extensão completa de quadril, joelhos e tornozelos', 'Flexão de cotovelos', 'Agachamento parcial', 'Pausa no joelho'], correct: 0 },
    ] },
  },
  {
    id: 'c2', title: 'Arbitragem Estadual — Nível 1', summary: 'Regras técnicas, julgamento de tentativas, uso do sistema de luzes e conduta do árbitro.', audience: [5, 6], requirements: 'Perfil de árbitro ou treinador ativo.', hours: 20, enrollment: 'liberacao', availability: 'Turma 2026.2 — até 15/12', completionRule: 'Todas as aulas e avaliação com 80%.', status: 'publicado', authorId: 'p_helena', instructorIds: ['p_fernanda'], coverHue: 10, delivery: 'app', turma: '2026.2',
    modules: [
      { id: 'c2m1', title: 'Regras técnicas', lessons: lessons('c2m1', [['Movimentos válidos e inválidos', 'video', 18, 'Critérios de julgamento: extensão de cotovelos, contato com a plataforma, término do movimento.'], ['Sinal de descida', 'video', 10, 'Quando e como o árbitro central autoriza a descida da barra.'], ['Regulamento comentado', 'material', 30, 'Documento de referência com as regras vigentes e casos práticos.']]) },
      { id: 'c2m2', title: 'Prática de julgamento', lessons: lessons('c2m2', [['Análise de vídeos de competição', 'video', 25, '20 tentativas reais para julgar e comparar com a decisão oficial.'], ['Conduta e comunicação', 'texto', 12, 'Postura, imparcialidade e comunicação com a mesa e os técnicos.']]) },
    ],
    quiz: { passPercent: 80, maxAttempts: 2, questions: [
      { id: 'q6', text: 'Quem autoriza a descida da barra?', options: ['O treinador', 'O árbitro central', 'O próprio atleta', 'O locutor'], correct: 1 },
      { id: 'q7', text: 'Tocar a plataforma com o joelho durante a recepção é:', options: ['Permitido', 'Movimento inválido', 'Permitido só no arremesso', 'Decidido pelo júri depois'], correct: 1 },
      { id: 'q8', text: 'Uma tentativa é válida com:', options: ['Uma luz branca', 'Duas ou três luzes brancas', 'Somente três luzes brancas', 'Decisão do público'], correct: 1 },
    ] },
  },
  {
    id: 'c3', title: 'Prevenção de lesões e recuperação', summary: 'Sono, nutrição, controle de carga e sinais de alerta para atletas e treinadores.', audience: [3, 4, 5, 7], requirements: 'Livre para os públicos indicados.', hours: 6, enrollment: 'livre', availability: 'Disponível o ano todo', completionRule: 'Concluir as aulas e atingir 60% na avaliação.', status: 'publicado', authorId: 'p_helena', instructorIds: ['p_luiza'], coverHue: 160, delivery: 'app',
    modules: [{ id: 'c3m1', title: 'Recuperação', lessons: lessons('c3m1', [['Sono e desempenho', 'video', 11, 'Quantas horas, rotina e impacto no treino.'], ['Nutrição no dia de treino', 'video', 14, 'Distribuição de carboidratos e proteínas ao longo do dia.'], ['Percepção de esforço (PSE)', 'texto', 7, 'Como usar a escala de 1 a 10 para registrar o treino e ajudar o treinador a ajustar a carga.']]) }],
    quiz: { passPercent: 60, maxAttempts: 3, questions: [
      { id: 'q9', text: 'Na escala de percepção de esforço, 10 significa:', options: ['Esforço muito leve', 'Esforço máximo', 'Descanso', 'Esforço moderado'], correct: 1 },
      { id: 'q10', text: 'Um sinal de alerta para o treinador é:', options: ['Dor que persiste e piora com a carga', 'Fome após o treino', 'Suor', 'Vontade de treinar'], correct: 0 },
    ] },
  },
  {
    id: 'c4', title: 'Treinador Nível 1 — Iniciação esportiva', summary: 'Planejamento de treinos para iniciantes, pedagogia do movimento e segurança com menores.', audience: [5], requirements: 'Ter concluído Fundamentos do Levantamento Olímpico.', prerequisiteCourseId: 'c1', hours: 30, enrollment: 'liberacao', availability: 'Turma 2027.1 — inscrições abertas', completionRule: 'Aulas, estudo de caso e avaliação com 70%.', status: 'publicado', authorId: 'p_helena', instructorIds: ['p_carlos'], coverHue: 40, delivery: 'app', turma: '2027.1',
    modules: [{ id: 'c4m1', title: 'Planejamento', lessons: lessons('c4m1', [['Periodização para iniciantes', 'video', 20, 'Ciclos simples de 4 semanas com progressão técnica.'], ['Trabalho com menores de idade', 'texto', 15, 'Autorizações, presença do responsável e comunicação.']]) }],
    quiz: { passPercent: 70, maxAttempts: 3, questions: [{ id: 'q11', text: 'Para iniciantes, a prioridade é:', options: ['Carga máxima', 'Técnica e segurança', 'Volume alto', 'Competir logo'], correct: 1 }] },
  },
  {
    id: 'c5', title: 'Antidopagem: direitos e deveres do atleta', summary: 'Curso oferecido em plataforma parceira. O app registra a sua matrícula e o link de acesso.', audience: [3, 4, 5, 7], requirements: 'Livre.', hours: 4, enrollment: 'livre', availability: 'Plataforma externa', completionRule: 'Conforme a plataforma parceira.', status: 'publicado', authorId: 'p_helena', instructorIds: [], coverHue: 260, delivery: 'externa', externalUrl: 'https://example.org/curso-antidopagem',
    modules: [], quiz: { passPercent: 0, maxAttempts: 0, questions: [] },
  },
  {
    id: 'c6', title: 'Gestão de clubes e núcleos', summary: 'Rotinas de secretaria, filiação, prestação de contas e uso do app pela entidade.', audience: [8, 9], requirements: 'Representante de federação ou entidade.', hours: 8, enrollment: 'livre', availability: 'Em revisão', completionRule: 'Concluir as aulas.', status: 'em_revisao', authorId: 'p_helena', instructorIds: ['p_rafael'], coverHue: 120, delivery: 'app',
    modules: [{ id: 'c6m1', title: 'Secretaria', lessons: lessons('c6m1', [['Filiação anual', 'texto', 10, 'Documentos e prazos.']]) }], quiz: { passPercent: 0, maxAttempts: 0, questions: [] },
  },
]

export const seedEnrollments: Enrollment[] = [
  { id: 'en1', courseId: 'c1', personId: 'p_ana', status: 'ativa', enrolledAt: rel(-40), enrolledBy: 'p_ana', completedLessonIds: ['c1m1l1', 'c1m1l2', 'c1m1l3', 'c1m2l1', 'c1m2l2'], lastLessonId: 'c1m2l3', attempts: [] },
  { id: 'en2', courseId: 'c2', personId: 'p_fernanda', status: 'concluida', enrolledAt: rel(-200), enrolledBy: 'p_helena', completedLessonIds: ['c2m1l1', 'c2m1l2', 'c2m1l3', 'c2m2l1', 'c2m2l2'], attempts: [{ at: rel(-170), score: 100, passed: true }], certificateId: 'cert1' },
  { id: 'en3', courseId: 'c1', personId: 'p_carlos', status: 'concluida', enrolledAt: rel(-500), enrolledBy: 'p_carlos', completedLessonIds: ['c1m1l1', 'c1m1l2', 'c1m1l3', 'c1m2l1', 'c1m2l2', 'c1m2l3', 'c1m3l1', 'c1m3l2', 'c1m3l3'], attempts: [{ at: rel(-480), score: 60, passed: false }, { at: rel(-478), score: 100, passed: true }], certificateId: 'cert2' },
  { id: 'en4', courseId: 'c1', personId: 'p_pedro', status: 'ativa', enrolledAt: rel(-60), enrolledBy: 'p_claudia', completedLessonIds: ['c1m1l1'], lastLessonId: 'c1m1l2', attempts: [] },
  { id: 'en5', courseId: 'c3', personId: 'p_lucas', status: 'concluida', enrolledAt: rel(-90), enrolledBy: 'p_lucas', completedLessonIds: ['c3m1l1', 'c3m1l2', 'c3m1l3'], attempts: [{ at: rel(-80), score: 100, passed: true }], certificateId: 'cert3' },
  { id: 'en6', courseId: 'c2', personId: 'p_carlos', status: 'solicitada', enrolledAt: rel(-1), enrolledBy: 'p_carlos', completedLessonIds: [], attempts: [] },
]

export const seedCertificates: Certificate[] = [
  { id: 'cert1', code: 'CBLP-CERT-7Q2K-91XA', courseId: 'c2', personId: 'p_fernanda', issuedAt: rel(-170), hours: 20, status: 'valido' },
  { id: 'cert2', code: 'CBLP-CERT-3HPD-44TM', courseId: 'c1', personId: 'p_carlos', issuedAt: rel(-478), hours: 12, status: 'valido' },
  { id: 'cert3', code: 'CBLP-CERT-8ZRW-02LB', courseId: 'c3', personId: 'p_lucas', issuedAt: rel(-80), hours: 6, status: 'valido' },
]

const n = (id: string, personId: string, kind: Notification['kind'], title: string, body: string, days: number, route?: Notification['route'], read = false): Notification => ({ id, personId, kind, title, body, at: rel(days, 8 + (id.length % 10), 10), route, readAt: read ? rel(days, 20) : undefined })

export const seedNotifications: Notification[] = [
  n('n1', 'p_ana', 'demanda', 'Nova mensagem no protocolo 004812', 'Juliana Prado respondeu sua solicitação.', -2, { name: 'demanda', id: 'd1' }),
  n('n2', 'p_ana', 'demanda', 'Pedido da CBLP: atestado médico', 'Envie o atestado atualizado até a data indicada.', -3, { name: 'demanda', id: 'd6a' }),
  n('n3', 'p_ana', 'treino', 'Treino de hoje publicado', 'Arranco pesado + acessórios', 0, { name: 'sessao', id: 'ss3' }),
  n('n4', 'p_ana', 'vencimento', 'Atestado médico vence em 12 dias', 'Envie a renovação para manter a carteirinha ativa.', -1, { name: 'documentos' }),
  n('n5', 'p_ana', 'treino', 'Carlos comentou seu treino', '“Boa sessão. No agachamento…”', -2, { name: 'execucao', id: 'ex1' }, true),
  n('n6', 'p_carlos', 'treino', 'Ana registrou o treino', 'Arremesso pesado — parcial, PSE 9, 1 vídeo', -1, { name: 'execucao', id: 'ex2' }),
  n('n7', 'p_carlos', 'curso', 'Matrícula aguardando liberação', 'Arbitragem Estadual — Nível 1', -1, { name: 'curso', id: 'c2' }),
  n('n8', 'p_juliana', 'demanda', 'Nova solicitação na fila', 'Credenciamento para o Sul-Americano Interclubes', 0, { name: 'demanda', id: 'd3' }),
  n('n9', 'p_juliana', 'demanda', 'Demanda vencida', 'Reembolso de passagem para a seletiva', -1, { name: 'demanda', id: 'd8' }),
  n('n10', 'p_marcos', 'demanda', 'Decisão pendente', 'Renovação da filiação — Força Carioca', -1, { name: 'demanda', id: 'd2' }),
  n('n11', 'p_rafael', 'cadastro', '2 cadastros aguardando análise', 'Camila de Souza Reis e João Victor Batista', -1, { name: 'cadastros' }),
  n('n12', 'p_tatiane', 'documento', 'Ata de eleição em análise', 'A Secretaria está conferindo o documento.', -1, { name: 'minha-instituicao' }),
  n('n13', 'p_pedro', 'treino', 'Treino de hoje publicado', 'Primeiro tempo e agachamento frontal', 0, { name: 'sessao', id: 'ss7' }),
  n('n14', 'p_claudia', 'vencimento', 'Atestado do Pedro vence em 6 dias', 'Envie um novo atestado para o registro não vencer.', -1, { name: 'documentos' }),
  n('n15', 'p_fernanda', 'curso', 'Certificado disponível', 'Arbitragem Estadual — Nível 1', -170, { name: 'certificado', id: 'cert1' }, true),
  n('n16', 'p_luiza', 'treino', 'Novo registro de Ana Beatriz', 'Arremesso pesado — parcial', -1, { name: 'atleta-treino', personId: 'p_ana' }),
  n('n17', 'p_roberto', 'demanda', 'Solicitação em triagem', 'Inscrição coletiva — Brasileiro Sub-17', -1, { name: 'demanda', id: 'd4' }),
]

export const seedAnnouncements: Announcement[] = [
  { id: 'a1', title: 'Inscrições abertas: Campeonato Brasileiro Adulto', body: 'As inscrições vão até o dia 30. Confira se seu atestado médico e seu registro estão válidos — o app avisa se houver pendência.', authorId: 'p_marcos', institutionId: 'i_cblp', segment: { profiles: [4, 5] }, at: rel(-5, 9), recipients: ['p_ana', 'p_lucas', 'p_mariana', 'p_bruno', 'p_carlos', 'p_diego'], delivered: ['p_ana', 'p_lucas', 'p_mariana', 'p_bruno', 'p_carlos', 'p_diego'], read: ['p_ana', 'p_carlos', 'p_mariana', 'p_diego'], channels: ['app', 'email'] },
  { id: 'a2', title: 'Clínica de arbitragem no Rio', body: 'A FLPERJ realiza clínica de atualização para árbitros no dia 06/12, das 9h às 13h.', authorId: 'p_roberto', institutionId: 'i_flperj', segment: { profiles: [6], ufs: ['RJ'] }, at: rel(-8, 15), recipients: ['p_carlos'], delivered: ['p_carlos'], read: [], channels: ['app'] },
]

export const seedAudit: AuditEntry[] = [
  { id: 'au1', at: rel(-1, 11), actorId: 'p_rafael', action: 'Encaminhou demanda', target: 'CBLP-2026-004790', detail: 'Para Marcos Vianna (decisão)' },
  { id: 'au2', at: rel(-2, 10), actorId: 'p_tatiane', actingInstitutionId: 'i_forca', action: 'Importou cadastros em lote', target: 'importacao-forca-nov.csv', detail: '4 aceitos · 1 rejeitado · 1 em revisão' },
  { id: 'au3', at: rel(-4, 9), actorId: 'p_rafael', action: 'Devolveu cadastro com exigência', target: 'João Victor Batista', detail: 'Documento do responsável legal' },
  { id: 'au4', at: rel(-200, 12), actorId: 'p_rafael', action: 'Aprovou transferência de vínculo', target: 'Bruno Tavares', detail: 'Força Carioca → AA Guanabara; acesso do treinador anterior revogado' },
  { id: 'au5', at: rel(-400, 9), actorId: 'p_marcos', action: 'Concedeu perfil', target: 'Juliana Prado', detail: 'Perfil 2 · Secretaria, Auxiliar' },
]

export const seedImports: ImportReport[] = [
  { id: 'imp1', at: rel(-2, 10), by: 'p_tatiane', institutionId: 'i_forca', fileName: 'importacao-forca-nov.csv', accepted: 4, rejected: 1, review: 1, rows: [
    { line: 2, name: 'Gabriel Rocha', result: 'aceito' }, { line: 3, name: 'Isabela Martins', result: 'aceito' }, { line: 4, name: 'Thiago Pires', result: 'aceito' }, { line: 5, name: 'Larissa Gomes', result: 'aceito' },
    { line: 6, name: 'Camila de Souza Reis', result: 'revisao', reason: 'Possível duplicidade com CBLP-022400' }, { line: 7, name: '(sem nome)', result: 'rejeitado', reason: 'Nome e nascimento ausentes' },
  ] },
]
