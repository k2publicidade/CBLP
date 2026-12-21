import type { Route } from './data/types'
import * as Home from './screens/home'
import * as Cad from './screens/cadastro'
import * as Dem from './screens/demandas'
import * as Tr from './screens/treinos'
import * as Cur from './screens/cursos'
import * as Ges from './screens/gestao'
import * as Conta from './screens/conta'
import * as Ope from './screens/operacao'

/** Tabela de rotas: cada tela recebe a rota já tipada. */
export function renderRoute(r: Route) {
  switch (r.name) {
    case 'home': return <Home.Home />
    case 'notificacoes': return <Home.Notificacoes />
    case 'carteirinha': return <Cad.Carteirinha />
    case 'verificar': return <Cad.Verificar code={r.code} />
    case 'meu-cadastro': return <Cad.MeuCadastro />
    case 'vinculos': return <Cad.Vinculos />
    case 'novo-vinculo': return <Cad.NovoVinculo />
    case 'documentos': return <Cad.Documentos />
    case 'minhas-atividades': return <Cad.MinhasAtividades />
    case 'minha-instituicao': return <Cad.MinhaInstituicao id={r.id} />
    case 'representacao': return <Cad.Representacao />
    case 'demandas': return <Dem.Demandas tab={r.tab} />
    case 'demanda': return <Dem.DemandaDetalhe id={r.id} />
    case 'nova-demanda': return <Dem.NovaDemanda flow={r.flow} recipientId={r.recipientId} />
    case 'treinos': return <Tr.Treinos />
    case 'sessao': return <Tr.SessaoView id={r.id} />
    case 'registrar-execucao': return <Tr.RegistrarExecucao sessionId={r.sessionId} />
    case 'execucao': return <Tr.ExecucaoView id={r.id} />
    case 'atleta-treino': return <Tr.AtletaTreino personId={r.personId} />
    case 'plano': return <Tr.PlanoView id={r.id} />
    case 'novo-plano': return <Tr.NovoPlano athleteId={r.athleteId} />
    case 'exercicios': return <Tr.Exercicios />
    case 'cursos': return <Cur.Cursos tab={r.tab} />
    case 'curso': return <Cur.CursoDetalhe id={r.id} />
    case 'aula': return <Cur.Aula courseId={r.courseId} lessonId={r.lessonId} />
    case 'avaliacao': return <Cur.Avaliacao courseId={r.courseId} />
    case 'certificado': return <Cur.CertificadoView id={r.id} />
    case 'gestao-cursos': return <Cur.GestaoCursos />
    case 'editar-curso': return <Cur.EditarCurso id={r.id} />
    case 'gestao': return <Ges.Gestao />
    case 'cadastros': return <Ges.Cadastros />
    case 'pessoa': return <Ges.PessoaView id={r.id} />
    case 'instituicoes': return <Ges.Instituicoes />
    case 'instituicao': return <Ges.InstituicaoView id={r.id} />
    case 'importacao': return <Ges.Importacao />
    case 'comunicados': return <Ges.Comunicados />
    case 'novo-comunicado': return <Ges.NovoComunicado />
    case 'auditoria': return <Ges.Auditoria />
    case 'indicadores': return <Ges.Indicadores />
    case 'equipe': return <Ges.Equipe />
    case 'acessos': return <Ges.Acessos />
    case 'aceites': return <Cad.Aceites />
    case 'termo': return <Cad.Termo id={r.id} />
    case 'competicoes': return <Ope.Competicoes />
    case 'competicao': return <Ope.CompeticaoView id={r.id} />
    case 'mensagens': return <Ope.Mensagens />
    case 'conversa': return <Ope.Conversa with={r.with} as={r.as} />
    case 'atendimentos': return <Ope.Atendimentos />
    case 'conta': return <Conta.Conta />
    case 'mais': return <Conta.Conta />
    case 'contexto': return <Conta.Contexto />
    case 'privacidade': return <Conta.Privacidade />
  }
}
