# Lançamento do App CBLP

## Pronto

| Área | Situação |
|---|---|
| As 4 fases do briefing, 9 perfis, menor/responsável, comissão técnica, atuação em nome de instituição | Pronto |
| Regras de permissão verificadas no servidor em cada ação e consulta | Pronto · 36 testes |
| Servidor: login por código no e-mail, sessão segura, Postgres, auditoria imutável, arquivos com permissão | Pronto · 11 testes contra Postgres |
| Modo produção do app: cadastro com e-mail confirmado, envio real de arquivos, fila sem conexão | Pronto · 6 testes ponta a ponta |
| Celulares: iPhone (WebKit) e Android (Chromium), tamanhos grande e pequeno | Pronto · 28 testes |
| PWA: instalável, ícones Android/iOS, funciona sem conexão, nunca guarda dados da API em cache | Pronto |
| Estrutura de produção: cadastro de instituições, convites para a equipe, primeiro gestor automático | Pronto |
| Termos de uso e política de privacidade | Minutas prontas, aguardam revisão jurídica |
| Publicação: Dockerfile, Render (homologação + produção), CI no GitHub | Pronto |
| Backups: script de cópia + restauração verificada (testada com Postgres) | Pronto |
| Documentação: deploy, manual por perfil, roteiro de aceite, teste em celulares | Pronto |
| Vídeos de apresentação (9:16) | Prontos |

## Antes de abrir para os usuários (K2, no dia da publicação)

1. Criar os serviços pelo `render.yaml` e preencher as variáveis.
2. Conferir em homologação o roteiro `docs/ACEITE.md` com a CBLP.
3. Testar o login por e-mail de verdade (SMTP) e a instalação num iPhone e num Android reais.
4. Publicar produção, entrar como primeiro gestor, cadastrar federações e convidar a equipe interna.
5. Rodar `scripts/backup.sh` e `scripts/verificar-restauracao.sh` uma vez e agendar o backup diário.
6. Configurar o monitor externo de `/api/health`.

## O que depende da CBLP

### Contas e acessos
1. **Repositório no GitHub** da CBLP (ou da K2) para receber o código e rodar o CI.
2. **Conta na hospedagem** (Render sugerida) em nome da CBLP, com cartão para cobrança (≈ US$ 25/mês para os dois ambientes; confirmar valores).
3. **Domínio:** acesso ao DNS de `cblp.org.br` para criar `app.cblp.org.br` (registro CNAME).
4. **E-mail transacional:** conta num serviço SMTP (Amazon SES, Resend, Brevo ou Google Workspace) e registros SPF/DKIM no DNS.
5. **Primeiro gestor:** nome e e-mail de quem será o primeiro acesso de gestão.

### Jurídico e LGPD
6. **Revisão jurídica** de `public/termos.html` e `public/privacidade.html`: razão social, CNPJ, endereço, foro, bases legais.
7. **Encarregado de dados (DPO):** nome e e-mail.
8. **Prazos de guarda:** confirmar vídeos (sugerido 180 dias), dados cadastrais após o fim do vínculo (sugerido 5 anos) e registros de acesso.

### Definições do briefing ("Definições antes da implementação")
9. **Cadastro:** campos obrigatórios, documentos exigidos por perfil, regras de filiação e de representação de menores. O app usa padrões razoáveis que podem ser ajustados.
10. **Demandas:** setores e catálogo de assuntos com prazos. O app vem com 6 setores e 11 tipos (lista em `src/data/seed.ts`).
11. **Treinamento:** limites de vídeo (sugerido 60 s / 100 MB) e alcance da comissão técnica.
12. **Cursos:** usar o próprio app (recomendado) ou integrar uma plataforma externa.

### Conteúdo e dados reais
13. **Identidade visual oficial:** logotipo da CBLP em vetor (SVG/PDF). Hoje há uma marca provisória (barra com anilhas).
14. **Federações e entidades:** planilha com nome, sigla, CNPJ, UF, município e representantes, para carga inicial.
15. **Base de atletas existente,** se houver, para importação em lote.
16. **Conteúdo dos cursos e vídeos demonstrativos dos exercícios.**

### Aprovação
17. **Aceite em homologação** (roteiro em `docs/ACEITE.md`). Pela proposta, a CBLP tem 3 dias corridos para apontar falhas do escopo.

## Fora do escopo desta entrega (conforme a proposta)

- Competições, rankings, núcleos com mapa e assistente com IA.
- Publicação nas lojas Apple e Google (a entrega é PWA instalável).
- Notificações push com envio pelo servidor: a estrutura no aparelho existe; falta escolher o serviço e gerar as chaves.
