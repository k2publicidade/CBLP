// Menu do computador: tudo o que o perfil pode abrir, em grupos. No telefone, as mesmas telas ficam nas abas e em Gestão e Conta.
import { Award, BarChart3, BookOpen, Building2, ClipboardCheck, Dumbbell, Eye, FileText, GraduationCap, Home, Inbox, Link2, Megaphone, MessageCircle, Network, QrCode, ScrollText, Stethoscope, Trophy, Upload, Users } from 'lucide-react'
import { canImport, canManageCourses, canSeeAccessLog, canSendAnnouncements, has, isStaff, tabsFor, type Ctx } from '../data/permissions'
import type { Route, RouteName } from '../data/types'

export interface MenuItem { label: string; icon: typeof Home; route: Route; /** Telas que mantêm este item marcado. */ covers?: RouteName[] }
export interface MenuGroup { title?: string; items: MenuItem[] }

export function menuFor(c: Ctx): MenuGroup[] {
  const tabs = tabsFor(c).map((t) => t.key)
  const manages = isStaff(c) || has(c, 8, 9)
  const on = (ok: boolean, item: MenuItem) => (ok ? [item] : [])
  const daily: MenuItem[] = [
    { label: 'Início', icon: Home, route: { name: 'home' } },
    { label: 'Demandas', icon: Inbox, route: { name: 'demandas' }, covers: ['demanda', 'nova-demanda'] },
    { label: 'Mensagens', icon: MessageCircle, route: { name: 'mensagens' }, covers: ['conversa'] },
    { label: 'Competições', icon: Trophy, route: { name: 'competicoes' }, covers: ['competicao'] },
    ...on(tabs.includes('treinos'), { label: 'Treinos', icon: Dumbbell, route: { name: 'treinos' }, covers: ['sessao', 'registrar-execucao', 'execucao', 'atleta-treino', 'plano', 'novo-plano', 'exercicios'] }),
    { label: 'Cursos', icon: GraduationCap, route: { name: 'cursos' }, covers: ['curso', 'aula', 'avaliacao', 'certificado'] },
    ...on(has(c, 7), { label: 'Atendimentos', icon: Stethoscope, route: { name: 'atendimentos' } }),
  ]
  const manage: MenuItem[] = manages ? [
    { label: 'Painel da gestão', icon: BarChart3, route: { name: 'gestao' }, covers: ['indicadores'] },
    { label: 'Cadastros', icon: Users, route: { name: 'cadastros' }, covers: ['pessoa', 'importacao'] },
    { label: 'Instituições', icon: Building2, route: { name: 'instituicoes' }, covers: ['instituicao'] },
    ...on(canSendAnnouncements(c), { label: 'Comunicados', icon: Megaphone, route: { name: 'comunicados' }, covers: ['novo-comunicado'] }),
    ...on(canManageCourses(c), { label: 'Gestão de cursos', icon: BookOpen, route: { name: 'gestao-cursos' }, covers: ['editar-curso'] }),
    ...on(isStaff(c), { label: 'Equipe e setores', icon: Network, route: { name: 'equipe' } }),
    { label: 'Auditoria', icon: ScrollText, route: { name: 'auditoria' } },
    ...on(canSeeAccessLog(c), { label: 'Acessos a documentos', icon: Eye, route: { name: 'acessos' } }),
  ] : []
  const mine: MenuItem[] = [
    { label: 'Meu cadastro', icon: ClipboardCheck, route: { name: 'meu-cadastro' } },
    { label: 'Carteirinha', icon: QrCode, route: { name: 'carteirinha' }, covers: ['verificar'] },
    { label: 'Documentos', icon: FileText, route: { name: 'documentos' } },
    { label: 'Vínculos', icon: Link2, route: { name: 'vinculos' }, covers: ['novo-vinculo', 'representacao'] },
    ...on(has(c, 8, 9), { label: 'Minha instituição', icon: Building2, route: { name: 'minha-instituicao' } }),
  ]
  return [{ items: daily }, ...(manage.length ? [{ title: 'Gestão', items: manage }] : []), { title: 'Meus dados', items: mine }]
}

/** Atalhos que só a busca mostra. */
export const extraPages = (c: Ctx): MenuItem[] => [
  { label: 'Nova solicitação', icon: Inbox, route: { name: 'nova-demanda' } },
  { label: 'Certificados', icon: Award, route: { name: 'cursos', tab: 'certificados' } },
  { label: 'Conferir carteirinha ou certificado', icon: QrCode, route: { name: 'verificar' } },
  { label: 'Notificações', icon: Inbox, route: { name: 'notificacoes' } },
  { label: 'Minha conta', icon: Users, route: { name: 'conta' } },
  { label: 'Privacidade e dados', icon: Eye, route: { name: 'privacidade' } },
  ...(canImport(c) ? [{ label: 'Importação em lote', icon: Upload, route: { name: 'importacao' } as Route }] : []),
]

/** Nome curto de cada tela, para o caminho no topo e o título da aba do navegador. */
export const PAGE: Record<RouteName, string> = {
  home: 'Início', carteirinha: 'Carteirinha', verificar: 'Conferir autenticidade', 'meu-cadastro': 'Meu cadastro', vinculos: 'Vínculos', 'novo-vinculo': 'Solicitar vínculo', documentos: 'Documentos', 'minhas-atividades': 'Minhas atividades', 'minha-instituicao': 'Minha instituição',
  demandas: 'Demandas', demanda: 'Demanda', 'nova-demanda': 'Nova demanda', treinos: 'Treinos', sessao: 'Sessão', 'registrar-execucao': 'Registrar treino', execucao: 'Registro', 'atleta-treino': 'Atleta', plano: 'Plano', 'novo-plano': 'Novo plano', exercicios: 'Exercícios',
  cursos: 'Cursos', curso: 'Curso', aula: 'Aula', avaliacao: 'Avaliação', certificado: 'Certificado', 'gestao-cursos': 'Gestão de cursos', 'editar-curso': 'Editar curso', gestao: 'Painel da gestão', cadastros: 'Cadastros', pessoa: 'Cadastro', instituicoes: 'Instituições', instituicao: 'Instituição', importacao: 'Importação em lote',
  comunicados: 'Comunicados', 'novo-comunicado': 'Novo comunicado', auditoria: 'Auditoria', indicadores: 'Indicadores', notificacoes: 'Notificações', conta: 'Conta', contexto: 'Atuar como', privacidade: 'Privacidade e dados', representacao: 'Representação', mais: 'Conta', equipe: 'Equipe e setores', acessos: 'Acessos a documentos',
  aceites: 'Termos aceitos', termo: 'Termo', competicoes: 'Competições', competicao: 'Competição', mensagens: 'Mensagens', conversa: 'Conversa', atendimentos: 'Atendimentos',
}
