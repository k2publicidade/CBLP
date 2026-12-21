import type { DemandStatus, DocStatus, Priority, ProfileId, Situacao, InstitutionType, DemandFlow } from './types'

export const PROFILES: Record<ProfileId, { name: string; short: string; desc: string }> = {
  1: { name: 'Gestor', short: 'Gestor', desc: 'Supervisiona a operação, acompanha indicadores e decide encaminhamentos.' },
  2: { name: 'Interno / RH', short: 'Interno', desc: 'Funcionários da CBLP, organizados em setores. A Secretaria valida os cadastros.' },
  3: { name: 'Iniciante / base', short: 'Iniciante', desc: 'Recebe treinos, faz requerimentos à Secretaria e fala com o treinador e a entidade.' },
  4: { name: 'Atleta', short: 'Atleta', desc: 'Compete por uma entidade: treinos, categorias, resultados e convocações.' },
  5: { name: 'Treinador', short: 'Treinador', desc: 'Prescreve treinos, registra o peso dos iniciantes e inscreve seus atletas.' },
  6: { name: 'Árbitro', short: 'Árbitro', desc: 'Vê as escalas, registra atuações e acompanha a validade do nível.' },
  7: { name: 'Profissional auxiliar', short: 'Prof. auxiliar', desc: 'Medicina, fisioterapia, nutrição, psicologia ou educação física: registra atendimentos.' },
  8: { name: 'Federação', short: 'Federação', desc: 'Confirma vínculos do seu estado e inscreve atletas em competições nacionais.' },
  9: { name: 'Entidade', short: 'Entidade', desc: 'Clube, associação ou núcleo: confirma vínculos e inscreve atletas.' },
}

type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'primary' | 'gold'

export const SITUACAO: Record<Situacao, { label: string; tone: Tone }> = {
  pendente: { label: 'Pendente', tone: 'warn' },
  em_analise: { label: 'Em análise', tone: 'info' },
  complementacao: { label: 'Com exigência', tone: 'warn' },
  ativo: { label: 'Ativo', tone: 'ok' },
  rejeitado: { label: 'Rejeitado', tone: 'danger' },
  suspenso: { label: 'Suspenso', tone: 'danger' },
  vencido: { label: 'Vencido', tone: 'danger' },
  inativo: { label: 'Inativo', tone: 'neutral' },
}

/** O que cada situação significa para quem se cadastrou. */
export const SITUACAO_HINT: Record<Situacao, string> = {
  pendente: 'Cadastro enviado. Aguarda a confirmação do vínculo pela entidade, pela federação ou pela CBLP.',
  em_analise: 'A Secretaria está conferindo os dados e os documentos.',
  complementacao: 'Falta corrigir ou enviar algo. Depois do envio, o cadastro volta para análise.',
  ativo: 'Dados e documentos conferidos.',
  rejeitado: 'Cadastro não aprovado. Fale com a Secretaria.',
  suspenso: 'Suspenso por decisão administrativa ou disciplinar.',
  vencido: 'A validade do atestado ou do registro acabou. Envie o documento novo para reativar.',
  inativo: 'Cadastro encerrado.',
}

export const DEMAND_STATUS: Record<DemandStatus, { label: string; tone: Tone; hint: string }> = {
  aberta: { label: 'Aberta', tone: 'primary', hint: 'Protocolo registrado e encaminhado à fila.' },
  triagem: { label: 'Em triagem', tone: 'info', hint: 'Classificação, setor e responsável sendo definidos.' },
  atendimento: { label: 'Em atendimento', tone: 'gold', hint: 'Análise ou execução em andamento.' },
  aguardando_complemento: { label: 'Aguardando complemento', tone: 'warn', hint: 'Falta uma informação de quem precisa responder.' },
  aguardando_decisao: { label: 'Aguardando decisão', tone: 'warn', hint: 'Com a pessoa que tem competência para decidir.' },
  concluida: { label: 'Concluída', tone: 'ok', hint: 'Resultado registrado.' },
  cancelada: { label: 'Cancelada', tone: 'neutral', hint: 'Encerrada com justificativa.' },
}

export const DEMAND_FLOW: Record<DemandFlow, { label: string; desc: string }> = {
  atendimento: { label: 'Atendimento', desc: 'Solicitação de usuário para a equipe interna' },
  interno: { label: 'Tratamento interno', desc: 'Atividade entre setores da equipe' },
  gestao: { label: 'Gestão → usuário', desc: 'Pedido da gestão para um usuário' },
}

export const PRIORITY: Record<Priority, { label: string; tone: Tone }> = {
  baixa: { label: 'Baixa', tone: 'neutral' },
  normal: { label: 'Normal', tone: 'info' },
  alta: { label: 'Alta', tone: 'warn' },
  urgente: { label: 'Urgente', tone: 'danger' },
}

export const DOC_STATUS: Record<DocStatus, { label: string; tone: Tone }> = {
  em_analise: { label: 'Em análise', tone: 'info' },
  aprovado: { label: 'Aprovado', tone: 'ok' },
  rejeitado: { label: 'Rejeitado', tone: 'danger' },
  pendente: { label: 'Pendente de envio', tone: 'warn' },
  vencido: { label: 'Vencido', tone: 'danger' },
}

export const INSTITUTION_TYPE: Record<InstitutionType, string> = {
  confederacao: 'Confederação',
  federacao: 'Federação',
  clube: 'Clube',
  associacao: 'Associação',
  nucleo: 'Núcleo',
}

export const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']

export type { Tone }
