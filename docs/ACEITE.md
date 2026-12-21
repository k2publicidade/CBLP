# Roteiro de aceite

Baseado em *Critérios de aceite e definições funcionais* do briefing. Cada item tem um teste automatizado
(`tests/` = regras, `tests-api/` = servidor, `e2e*/` = telas em iPhone, Android e computador). Para a demonstração ao cliente,
use as contas de demonstração (homologação) indicadas.

## Fase 1 · Cadastro e vínculos

| Demonstração | Conta | Teste |
|---|---|---|
| Cadastrar pessoa (com responsável, se menor) | Criar conta | `permissoes › cadastro novo entra pendente` · `api › cadastro exige e-mail confirmado` |
| Cadastrar instituição | Marcos (gestor), Roberto (federação) | `permissoes › CBLP cadastra federação…` |
| Validar perfis e representação | Rafael (Secretaria) | `permissoes › só o Registro ou a gestão aprova` · `› aprovar representante ativa a representação` |
| Acumular funções sem duplicidade | Carlos (treinador + árbitro) | `permissoes › só o gestor concede funções` |
| Importar lote com pendências | Tatiane (entidade) | `permissoes › importação em lote só no âmbito e sempre pendente` |
| Identificação digital | Ana (atleta) | `mobile › carteirinha e conferência` · `api › conferência pública mostra só o mínimo` |
| Revogar acesso ao encerrar vínculo | Rafael | `permissoes › transferência aprovada encerra o vínculo anterior…` |

### Cadastro de perfis (documento complementar)

| Demonstração | Conta | Teste |
|---|---|---|
| Criar conta em 7 etapas, com documentos do perfil e aceites | Criar conta | `mobile › cadastro de atleta: sete etapas…` · `cadastro › exige os campos, os documentos…` |
| Entidade confirma o vínculo e a Secretaria confere, exige ou aprova | Tatiane → Rafael (cadastro de Yuri) | `cadastro › fluxo completo: pendente → … → ativo` |
| Corrigir uma exigência e reenviar | João | `cadastro › fluxo completo…` |
| Registro vencido e renovação | Bruno | `cadastro › fim da validade do atestado vence o registro…` |
| Integridade pede suspensão; acessos a documentos | Denise | `cadastro › Integridade pede a suspensão…` · `› abrir documento fica registrado…` |
| Setores, supervisor e auxiliar | Marcos | `cadastro › cada setor tem 1 Supervisor e 1 Auxiliar…` |
| Competições: inscrição, escala e resultados | Igor, Tatiane, Fernanda | `cadastro › iniciante inscrito em campeonato passa a atleta…` |
| Mensagens entre perfis | Ana, Carlos | `mobile › mensagem do treinador chega ao atleta` |

### Versão de computador

| Demonstração | Conta | Teste |
|---|---|---|
| Menu lateral, tabelas e janelas | Marcos | `desktop › todas as telas do menu abrem e cabem na janela` |
| Busca geral (Ctrl+K) | Marcos | `desktop › busca geral com Ctrl+K leva à pessoa` |

## Fase 2 · Demandas

| Demonstração | Conta | Teste |
|---|---|---|
| Receber solicitação dos perfis 3 a 9 | Ana → Juliana | `e2e-servidor › demanda chega à fila da equipe` |
| Distribuir no perfil 2 e encaminhar ao perfil 1 | Juliana → Marcos | `permissoes › fluxo completo…` |
| Pedir complemento e concluir | Juliana / Lucas | `permissoes › prazo suspenso enquanto aguarda complemento` |
| Perfis 1 e 2 demandam usuários, respostas individuais | Juliana | `permissoes › vários destinatários… um não conclui os outros` |
| Notas internas restritas | Ana não vê | `visibilidade › atleta não recebe notas internas` · `api › o servidor filtra` |

## Fase 3 · Treinamento

| Demonstração | Conta | Teste |
|---|---|---|
| Publicar treino e preservar versões | Carlos | `permissoes › sessão publicada alterada vira nova versão` |
| Registrar execução e enviar vídeo | Ana | `mobile › registra o treino de hoje` |
| Receber devolutiva | Carlos → Ana | `permissoes › treinador sem vínculo não prescreve nem comenta` |
| Consulta e registro sem conexão, sincronização sem duplicidade | Ana | `permissoes › registro sem conexão sincroniza sem duplicar` |
| Bloqueio a treinador sem vínculo | Diego | `visibilidade › treinos: treinador vinculado e comissão sim; treinador sem vínculo e gestão não` |

## Fase 4 · Cursos

| Demonstração | Conta | Teste |
|---|---|---|
| Matricular aluno autorizado | Carlos / Helena | `permissoes › matrícula respeita público e pré-requisito` |
| Realizar atividades e registrar progresso | Ana | `mobile › curso e aula` |
| Emitir certificado ao cumprir os critérios | Ana | `permissoes › nota calculada… certificado só ao cumprir tudo` · `api › nota calculada no servidor` |
| Alternativa externa | Curso "Antidopagem" | Tela do curso explica que o redirecionamento não traz o progresso de volta |

## Verificações comuns

| Item | Teste |
|---|---|
| Recuperação de acesso (código por e-mail) | `api › login por código` |
| Isolamento entre instituições | `permissoes › entidade gerencia vínculos só do próprio âmbito` · `visibilidade › federação vê o seu âmbito` |
| Proteção de anexos | `api › arquivo enviado só pode ser baixado por quem vê o documento` |
| Alteração de vínculos | `permissoes › transferência aprovada…` |
| Autenticação administrativa | Sessão de 12 h para contas administrativas (`server/auth.ts`) |
| Exportação autorizada | Gestão → Cadastros → CSV (registrada na auditoria) |
| Restauração de dados | `scripts/verificar-restauracao.sh` |
| Comportamento após perda de conexão | `permissoes › registro sem conexão…` · `e2e-servidor › sair apaga os dados do aparelho` |
| Auditoria imutável | `api › o banco recusa alterar ou apagar registros de auditoria` |
