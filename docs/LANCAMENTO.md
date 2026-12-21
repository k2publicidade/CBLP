# Lançamento do App CBLP

## Pronto

| Área | Situação |
|---|---|
| As 4 fases do briefing, 9 perfis, menor/responsável, comissão técnica, atuação em nome de instituição | Pronto |
| Regras de permissão verificadas no servidor em cada ação e consulta | Pronto · 69 testes |
| Servidor: login por código no e-mail, sessão segura, Postgres, auditoria imutável, arquivos com permissão | Pronto · 20 testes contra Postgres |
| Vercel + Supabase: função serverless, várias instâncias ao mesmo tempo, arquivos no Supabase Storage, RLS | Pronto · incluídos nos testes acima |
| Modo produção do app: cadastro com e-mail confirmado, envio real de arquivos, fila sem conexão, contas de demonstração na homologação | Pronto · 10 testes ponta a ponta |
| Cadastro de perfis: documentos por perfil, setores e cargos, termos LGPD, competições, mensagens, atendimentos | Pronto |
| Versão de PC: menu lateral, tabelas, busca geral, telas em colunas, modo escuro | Pronto · 16 testes |
| Celulares: iPhone (WebKit) e Android (Chromium), tamanhos grande e pequeno | Pronto · 44 testes |
| Logo em vetor e animação de entrada (app e arquivos para o site) | Pronto · proposta, aguarda aprovação da CBLP |
| PWA: instalável, ícones Android/iOS, funciona sem conexão, nunca guarda dados da API em cache | Pronto |
| Estrutura de produção: cadastro de instituições, convites para a equipe, primeiro gestor automático | Pronto |
| Termos de uso e política de privacidade | Minutas prontas, aguardam revisão jurídica |
| Publicação: Vercel (região São Paulo) + Supabase, guia passo a passo em `docs/DEPLOY.md`, CI no GitHub | Pronto |
| Backups: diário no GitHub Actions (banco + arquivos, criptografado, com restauração verificada) | Pronto · liga ao cadastrar os segredos |
| Documentação: deploy, manual por perfil, roteiro de aceite, teste em celulares | Pronto |
| Vídeos de apresentação (9:16) | Prontos |

## Antes de abrir para os usuários (K2, no dia da publicação)

1. Criar os projetos no Supabase e na Vercel e preencher as variáveis (`docs/DEPLOY.md`, ~20 min por ambiente).
2. Conferir em homologação o roteiro `docs/ACEITE.md` com a CBLP.
3. Testar o login por e-mail de verdade (SMTP) e a instalação num iPhone e num Android reais.
4. Publicar produção, entrar como primeiro gestor, cadastrar federações e convidar a equipe interna.
5. Cadastrar os segredos do backup no GitHub e rodar **Actions → Backup diário → Run workflow** uma vez.
6. Configurar o monitor externo de `/api/health`.

## O que depende da CBLP

### Contas e acessos
1. **Repositório no GitHub:** `k2publicidade/CBLP` (da K2), já com os testes automáticos.
2. **Contas na Vercel e no Supabase** em nome da CBLP (ou da K2), com cartão. Produção exige planos pagos: **Vercel Pro**
   (o Hobby gratuito proíbe uso comercial) ≈ US$ 20/mês e **Supabase Pro** (backup diário, sem pausa) ≈ US$ 25/mês.
   Homologação pode ficar nos planos gratuitos. Confirmar valores atuais.
3. **Domínio:** acesso ao DNS de `cblp.org.br` para criar `app.cblp.org.br` (registro CNAME).
4. **E-mail transacional:** conta num serviço SMTP (Amazon SES, Resend, Brevo ou Google Workspace) e registros SPF/DKIM no DNS.
5. **Primeiro gestor:** nome e e-mail de quem será o primeiro acesso de gestão.

### Jurídico e LGPD
6. **Revisão jurídica** de `public/termos.html` e `public/privacidade.html`: razão social, CNPJ, endereço, foro, bases legais.
7. **Encarregado de dados (DPO):** nome e e-mail.
8. **Prazos de guarda:** confirmar vídeos (sugerido 180 dias), dados cadastrais após o fim do vínculo (sugerido 5 anos) e registros de acesso.

### Definições do briefing ("Definições antes da implementação")
9. **Cadastro:** campos obrigatórios, documentos exigidos por perfil, regras de filiação e de representação de menores. O app usa padrões razoáveis que podem ser ajustados.
10. **Demandas:** setores e catálogo de assuntos com prazos. O app vem com 10 setores e 14 tipos (lista em `src/data/seed.ts`).
11. **Treinamento:** limites de vídeo (sugerido 60 s / 100 MB) e alcance da comissão técnica.
12. **Cursos:** usar o próprio app (recomendado) ou integrar uma plataforma externa.

### Conteúdo e dados reais
13. **Identidade visual oficial:** a logo criada para o sistema é uma proposta. Se a CBLP tiver logotipo oficial, enviar em vetor (SVG/PDF): troca-se um arquivo só.
14. **Federações e entidades:** planilha com nome, sigla, CNPJ, UF, município e representantes, para carga inicial.
15. **Base de atletas existente,** se houver, para importação em lote.
16. **Conteúdo dos cursos e vídeos demonstrativos dos exercícios.**

### Aprovação
17. **Aceite em homologação** (roteiro em `docs/ACEITE.md`). Pela proposta, a CBLP tem 3 dias corridos para apontar falhas do escopo.

## Fora do escopo desta entrega (conforme a proposta)

- Rankings, núcleos com mapa e assistente com IA.
- Publicação nas lojas Apple e Google (a entrega é PWA instalável).
- Notificações push com envio pelo servidor: a estrutura no aparelho existe; falta escolher o serviço e gerar as chaves.
