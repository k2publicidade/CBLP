import type { DemandStatus, DocStatus, Priority, ProfileId, Situacao, InstitutionType, DemandFlow } from './types'

export const PROFILES: Record<ProfileId, { name: string; short: string; desc: string }> = {
  1: { name: 'Gestor', short: 'Gestor', desc: 'Supervisiona a operação, acompanha indicadores e decide encaminhamentos.' },
  2: { name: 'Interno / RH', short: 'Interno', desc: 'Recebe e trata solicitações, distribui atividades entre setores.' },
  3: { name: 'Iniciante / base', short: 'Iniciante', desc: 'Faz solicitações, recebe treinos e acessa cursos permitidos.' },
  4: { name: 'Atleta', short: 'Atleta', desc: 'Mantém dados esportivos, registra treinos e atividades educacionais.' },
  5: { name: 'Treinador', short: 'Treinador', desc: 'Prescreve e acompanha treinos de praticantes vinculados.' },
  6: { name: 'Árbitro', short: 'Árbitro', desc: 'Mantém qualificações, acessa formação e certificados.' },
  7: { name: 'Profissional auxiliar', short: 'Prof. auxiliar', desc: 'Nutrição, fisioterapia, medicina ou psicologia, em atividades autorizadas.' },
  8: { name: 'Federação', short: 'Federação', desc: 'Representante identificado administra informações da federação.' },
  9: { name: 'Entidade', short: 'Entidade', desc: 'Representante identificado atua em nome de clube, associação ou núcleo.' },
}

type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'primary' | 'gold'

export const SITUACAO: Record<Situacao, { label: string; tone: Tone }> = {
  pendente: { label: 'Pendente de análise', tone: 'warn' },
  complementacao: { label: 'Em complementação', tone: 'info' },
  ativo: { label: 'Ativo', tone: 'ok' },
  rejeitado: { label: 'Rejeitado', tone: 'danger' },
  suspenso: { label: 'Suspenso', tone: 'danger' },
  inativo: { label: 'Inativo', tone: 'neutral' },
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
