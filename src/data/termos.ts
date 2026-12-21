// Termos LGPD: textos versionados. A versão aceita fica gravada em cada registro de aceite;
// mudar `version` de um termo pede novo aceite no próximo acesso.
// Minuta 1.0: precisa da revisão da assessoria jurídica. Trechos entre colchetes são dados a preencher.
import type { Consent, TermoId } from './types'

export interface Termo { id: TermoId; title: string; version: string; date: string; required: boolean; intro?: string; sections: { h?: string; p?: string; items?: string[] }[]; accept: string }

export const TERMOS: Record<TermoId, Termo> = {
  privacidade: {
    id: 'privacidade', title: 'Aviso de privacidade', version: '1.0', date: '[data]', required: true,
    accept: 'Li e aceito o Aviso de Privacidade, versão 1.0.',
    sections: [
      { h: 'Controlador', p: 'Confederação Brasileira de Levantamento de Pesos (CBLP), CNPJ [ ], [endereço].' },
      { h: 'Encarregado de dados', p: 'O Gestor do sistema, [nome], pelo e-mail [ ]. É o canal para dúvidas, pedidos dos titulares e comunicações da ANPD.' },
      { h: 'Dados tratados', items: [
        'Pessoa física: nome e nome social, CPF, RG, passaporte, nascimento, naturalidade, nacionalidade, sexo, filiação, foto, endereço, celular, e-mail, contato de emergência e cópias dos documentos de identidade.',
        'Dados do perfil: entidade, federação, treinador, categorias, peso, resultados, registros profissionais, cursos e certificações.',
        'Dados de saúde (sensíveis): atestado médico ou declaração de saúde.',
        'Menores de 18 anos: os mesmos dados, mais os dados e o documento do responsável legal.',
        'Pessoa jurídica: dados da federação ou entidade e do seu representante legal.',
        'Uso do sistema: data, hora e IP de acessos e aceites, mensagens e requerimentos.',
      ] },
      { h: 'Finalidades', p: 'Identificar a pessoa e evitar cadastro duplicado; registrar e validar vínculos com federações e entidades; definir categorias de idade e de peso; organizar inscrições, competições, resultados e convocações; verificar a aptidão para a prática esportiva; cumprir regras de integridade e antidopagem; prestar contas de projetos e convênios; comunicar-se com o titular.' },
      { h: 'Bases legais (a confirmar pelo jurídico)', p: 'Cumprimento de obrigação legal ou regulatória e execução do vínculo com a CBLP (art. 7º, II e V); para dados de saúde, cumprimento de obrigação legal ou regulatória e proteção da vida e da integridade física (art. 11, II, a e e); para menores, o consentimento do responsável e o melhor interesse do menor (art. 14).' },
      { h: 'Compartilhamento', p: 'Com a federação e a entidade a que a pessoa está vinculada, o COB, a IWF, as autoridades antidopagem e, quando a lei exigir, órgãos públicos e financiadores de projetos. Nunca para fins comerciais.' },
      { h: 'Acesso interno', p: 'Só funcionários da CBLP, conforme o setor, com registro de cada acesso. Os documentos dos funcionários são vistos só pelo Gestor, pela Secretaria e pelo Jurídico.' },
      { h: 'Guarda', p: 'Enquanto o cadastro estiver ativo e por 5 anos depois do fim do vínculo. Depois disso os dados são apagados ou anonimizados, salvo obrigação legal de guarda.' },
      { h: 'Direitos do titular (art. 18)', p: 'Confirmar o tratamento, acessar, corrigir, pedir anonimização ou eliminação do que for desnecessário, saber com quem os dados são compartilhados e revogar o consentimento. Pedidos ao encarregado, respondidos em até 15 dias.' },
      { h: 'Segurança e incidentes', p: 'Arquivos criptografados, acesso por perfil e registro de acessos. Incidentes relevantes são comunicados à ANPD e aos titulares (art. 48).' },
      { h: 'Alterações', p: 'Cada versão deste aviso tem número e data. Mudança relevante pede novo aceite no próximo acesso. Versão 1.0, de [data].' },
    ],
  },
  uso: {
    id: 'uso', title: 'Termo de uso', version: '1.0', date: '[data]', required: true,
    accept: 'Li e aceito o Termo de Uso, versão 1.0.',
    sections: [{ items: [
      'O cadastro é pessoal. Login e senha não podem ser compartilhados.',
      'O usuário declara que os dados e documentos enviados são verdadeiros e se compromete a mantê-los atualizados.',
      'O cadastro só fica ativo depois da confirmação do vínculo e da validação pela Secretaria da CBLP, que pode pedir correções ou suspender o cadastro.',
      'Mensagens e requerimentos devem tratar de assuntos ligados ao esporte e respeitar o código de conduta da CBLP.',
      'Documento falso, uso indevido do sistema ou violação de regras de integridade e antidopagem podem levar à suspensão do cadastro, sem prejuízo de outras medidas.',
      'A CBLP pode atualizar este termo. Mudança relevante pede novo aceite.',
      'Fica eleito o foro de [cidade/UF].',
    ] }],
  },
  responsavel: {
    id: 'responsavel', title: 'Consentimento do responsável legal', version: '1.0', date: '[data]', required: true,
    intro: 'Exigido para todo cadastro de menor de 18 anos, em qualquer perfil (art. 14, §1º, da LGPD).',
    accept: 'Li e concordo com este termo, versão 1.0, de [data].',
    sections: [{ p: 'Eu, {responsavel}, CPF {cpf}, na condição de {parentesco} de {menor}, nascido em {nascimento}, declaro que:', items: [
      'Sou responsável legal pelo menor e anexei meu documento de identidade e, se for o caso, o termo de guarda ou tutela.',
      'Autorizo a CBLP a tratar os dados pessoais do menor descritos no Aviso de Privacidade, inclusive o atestado médico ou a declaração de saúde, para as finalidades ali indicadas.',
      'Autorizo o compartilhamento desses dados com a federação, a entidade, o COB, a IWF e as autoridades antidopagem, quando necessário à prática esportiva.',
      'Sei que posso revogar este consentimento a qualquer momento pelo e-mail do encarregado, e que a revogação pode impedir a participação do menor em competições.',
      'Ao completar 18 anos, o próprio titular fará um novo aceite.',
    ] }],
  },
  imagem: {
    id: 'imagem', title: 'Autorização de uso de imagem', version: '1.0', date: '[data]', required: false,
    intro: 'Opcional e separada dos demais termos. A foto da carteirinha serve só para identificação e não depende desta autorização.',
    accept: 'Autorizo o uso da imagem, versão 1.0.',
    sections: [{ p: 'Autorizo a CBLP a usar, sem custo, minha imagem (ou a do menor sob minha responsabilidade) captada em treinos e competições, em seus canais institucionais e de divulgação do esporte, pelo prazo de [ ] anos. Posso revogar a autorização a qualquer momento, sem efeito sobre o que já foi publicado.' }],
  },
}

export const REVOKE_EFFECT: Record<TermoId, string> = {
  privacidade: 'Sem este aceite a CBLP não pode manter seu registro em uso: o cadastro fica suspenso. Para voltar, fale com a Secretaria.',
  uso: 'Sem este aceite o acesso ao sistema fica bloqueado: o cadastro fica suspenso. Para voltar, fale com a Secretaria.',
  responsavel: 'Sem o consentimento do responsável o cadastro do menor fica suspenso, o que impede treinos e competições pelo sistema.',
  imagem: 'A CBLP deixa de usar novas imagens. O que já foi publicado não é afetado. O cadastro continua normal.',
}

export const activeConsent = (list: Consent[], personId: string, kind: TermoId) => list.filter((c) => c.personId === personId && c.kind === kind && !c.revokedAt).sort((a, b) => b.at.localeCompare(a.at))[0]

/** Termos que a pessoa ainda precisa aceitar: versão nova, nunca aceitou, ou completou 18 anos depois do aceite do responsável. */
export function missingConsents(list: Consent[], p: { id: string; birth: string }, now = new Date().toISOString()): TermoId[] {
  const out: TermoId[] = []
  const b = /^\d{4}-/.test(p.birth) ? p.birth : ''
  const at18 = b ? `${Number(b.slice(0, 4)) + 18}${b.slice(4)}` : ''
  const adult = !at18 || at18 <= now.slice(0, 10)
  for (const k of ['privacidade', 'uso'] as const) {
    const c = activeConsent(list, p.id, k)
    // Aceite feito enquanto menor não vale depois dos 18: a própria pessoa aceita de novo.
    if (!c || c.version !== TERMOS[k].version || (adult && at18 && c.at.slice(0, 10) < at18)) out.push(k)
  }
  if (!adult) { const c = activeConsent(list, p.id, 'responsavel'); if (!c || c.version !== TERMOS.responsavel.version) out.push('responsavel') }
  return out
}
