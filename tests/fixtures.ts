import type { ProfileId } from '../src/data/types'
import type { SignupArgs } from '../src/domain/actions'
import { institutionDocs, personDocs } from '../src/data/campos'
import { demoCnpj, demoCpf } from '../src/data/seedCadastro'

const year = new Date().getFullYear()
export const FUTURO = `${year + 1}-12-01`
const DATA: Partial<Record<ProfileId, Record<string, string>>> = {
  3: { atestadoValidade: FUTURO },
  4: { atestadoValidade: FUTURO, antidopagemValidade: FUTURO },
  5: { cref: 'CREF 000001-G/RJ', crefValidade: FUTURO, formacao: 'Educação Física', certificacao: 'CBLP Nível 1', antidopagemValidade: FUTURO },
  6: { nivel: 'Estadual', exame: '2025-05-01', nivelValidade: FUTURO, antidopagemValidade: FUTURO },
  7: { profissao: 'Fisioterapeuta', conselho: 'CREFITO', conselhoNumero: '12345', conselhoUf: 'RJ' },
}

/** Cadastro completo de pessoa física, pronto para enviar. */
export function signupArgs(profile: ProfileId, o: { minor?: boolean; email?: string; n?: number } = {}): SignupArgs {
  const n = o.n ?? 900
  const person: SignupArgs['person'] = {
    name: 'Maria Teste da Silva', cpf: demoCpf(n), rg: '12.345.678-9', rgIssuer: 'SSP/RJ', birth: o.minor ? `${year - 14}-01-01` : '1995-03-10', birthplace: 'Rio de Janeiro/RJ', nationality: 'Brasileira', gender: 'F',
    parent1: 'Joana Teste', parent2: 'Pedro da Silva', zip: '20040-002', address: 'Rua A, 10', city: 'Rio de Janeiro', uf: 'RJ', phone: '(21) 99999-0000', email: o.email ?? 'maria.teste@x.com',
    emergency: { name: 'Joana Teste', phone: '(21) 98888-0000', relation: 'Mãe' },
    guardian: o.minor ? { name: 'Joana Teste', cpf: demoCpf(n + 50), relation: 'Mãe', phone: '(21) 98888-0000', email: 'joana.teste@x.com', inParents: true } : undefined,
  }
  return {
    profile, person, institutionId: profile === 6 ? 'i_flperj' : 'i_forca', data: DATA[profile] ?? {},
    docs: personDocs(person, profile).filter((d) => !d.waivable).map((d, i) => ({ type: d.type, fileName: `doc-${i}.pdf`, size: 1000 })),
    consents: { privacidade: '1.0', uso: '1.0', ...(o.minor ? { responsavel: '1.0' } : {}) },
  }
}

export function institutionArgs(profile: 8 | 9, o: { email?: string; cpf?: string } = {}): SignupArgs {
  return {
    profile, person: { name: 'Rita Representante', birth: '', cpf: o.cpf ?? demoCpf(910), zip: '20040-002', address: 'Rua B, 20', city: 'Rio de Janeiro', uf: 'RJ', phone: '(21) 97777-0000', email: o.email ?? 'rita@x.com' },
    institution: { name: 'Associação Teste de Levantamento de Pesos', shortName: 'AT LPO', type: profile === 8 ? 'federacao' : 'associacao', cnpj: demoCnpj(90), uf: 'RJ', city: 'Rio de Janeiro', zip: '20040-002', address: 'Rua C, 30', email: 'at@x.com', phone: '(21) 2222-0000', parentId: profile === 9 ? 'i_flperj' : undefined },
    data: profile === 8 ? { mandatoInicio: '2025-01-01', mandatoFim: FUTURO, certidoesValidade: FUTURO } : { localTreino: 'Rua C, 30', responsavelTecnico: 'Carlos Menezes' },
    docs: institutionDocs(profile).map((d, i) => ({ type: d.type, fileName: `pj-${i}.pdf`, size: 1000 })), consents: { privacidade: '1.0', uso: '1.0' },
  }
}
