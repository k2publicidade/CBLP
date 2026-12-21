# Publicar o App CBLP (Vercel + Supabase)

O app roda na **Vercel** (telas + API como função, região São Paulo `gru1`) com banco Postgres e arquivos no **Supabase**
(região São Paulo `sa-east-1`). Há dois ambientes, como pede o briefing, cada um com seu projeto na Vercel e no Supabase:

| Ambiente | Para quê | Dados |
|---|---|---|
| **Homologação** | Testes e apresentação ao cliente | Fictícios (`DEMO_DATA=true`), código de acesso aparece na tela (`SHOW_CODES=true`) |
| **Produção** | Uso real | Começa vazio, só com o primeiro gestor (`ADMIN_EMAIL`) |

Tempo estimado: 20 minutos por ambiente. Nada precisa ser instalado no computador.

## 1. Supabase (banco e arquivos)

1. Em [supabase.com](https://supabase.com) → **New project**. Nome `cblp-homologacao` (depois repita com `cblp-producao`),
   região **South America (São Paulo)**, senha do banco forte (guarde num cofre de senhas).
2. Nada mais: na primeira requisição o app cria as tabelas, liga o RLS e cria o bucket privado `arquivos` sozinho.
   (Quem preferir a CLI do Supabase pode aplicar `supabase/migrations/` com `supabase db push`; o resultado é o mesmo.)

## 2. Vercel (hospedagem)

1. Em [vercel.com](https://vercel.com) → **Add New → Project** → importe o repositório `k2publicidade/CBLP`.
   Nome do projeto: `cblp-homologacao` (depois `cblp-producao`). Não mude nada em Build: o `vercel.json` já define tudo.
2. Antes de clicar em Deploy, abra **Environment Variables** e cadastre (ambiente *Production* do projeto):

| Variável | Homologação | Produção | Onde pegar |
|---|---|---|---|
| `DATABASE_URL` | sim | sim | Supabase → **Connect** → *Transaction pooler* (porta **6543**), com a senha do banco no lugar de `[YOUR-PASSWORD]` |
| `SUPABASE_URL` | sim | sim | Supabase → **Project Settings → API** → Project URL (`https://xxxx.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | sim | sim | Supabase → **Project Settings → API Keys** → `service_role` (secreta: só na Vercel, nunca no código) |
| `SESSION_SECRET` | sim | sim | Gere em [generate-secret.vercel.app/64](https://generate-secret.vercel.app/64) (um diferente por ambiente) |
| `APP_ENV` | `homologacao` | `producao` | — |
| `DEMO_DATA` | `true` | não cadastrar | — |
| `SHOW_CODES` | `true` | não cadastrar (é ignorada em produção) | — |
| `ADMIN_EMAIL`, `ADMIN_NAME` | opcional | **sim** | Primeiro gestor, criado quando o banco está vazio |
| `PUBLIC_URL` | opcional | sim, com o domínio | ex. `https://app.cblp.org.br`. Sem ela, vale o endereço `*.vercel.app` do projeto |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | opcional | **sim** | Serviço de e-mail (veja abaixo) |

   Atalho: em vez de `DATABASE_URL`, `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, dá para usar a aba **Storage → Supabase**
   da Vercel, que cria e liga o projeto Supabase e preenche `POSTGRES_URL`, `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
   O app aceita `POSTGRES_URL` no lugar de `DATABASE_URL`. Escolha a região São Paulo.
   Sem nenhuma dessas variáveis o projeto publica a **demonstração** (dados de exemplo no navegador, sem banco). Depois de
   cadastrá-las, use **Deployments → ⋯ → Redeploy** para ligar o sistema ao banco. Se faltar alguma, `/api/health` diz qual.
3. **Deploy.** Ao terminar, abra `https://<projeto>.vercel.app/api/health`. Deve responder
   `{"ok":true,"storage":"postgres","files":"supabase",...}`.
4. Homologação: abra o endereço do projeto e toque numa das contas de demonstração, ou entre com o e-mail de uma delas
   (o código aparece na própria tela).
5. Produção: **Settings → Domains** → `app.cblp.org.br` e crie no DNS o registro indicado (CNAME). HTTPS é automático.
   Entre com o `ADMIN_EMAIL`: o código chega no e-mail. Como gestor, cadastre as federações em **Gestão → Instituições**
   e convide a equipe interna em **Gestão → Cadastros → Convidar pessoa**.

A Vercel só publica envios cujo autor ela reconhece no GitHub. Junte as mudanças ao `main` pelo botão **Merge** do GitHub,
com a conta `k2publicidade`: assim a publicação sai sozinha. Os envios do branch de trabalho aparecem como bloqueados na Vercel, e isso é esperado.

Cada envio para o branch `main` publica nos dois projetos. Para publicar produção só manualmente, em
`cblp-producao` → **Settings → Git** → desligue o deploy automático e use **Deployments → Redeploy** depois de conferir
a homologação.

## Planos e custos (confirme os valores atuais nos sites)

| Serviço | Plano | Por quê | Referência |
|---|---|---|---|
| Vercel produção | **Pro** | O plano Hobby (grátis) é só para uso pessoal e não comercial | US$ 20/mês por membro |
| Supabase produção | **Pro** | Backup diário automático, sem pausa por inatividade | US$ 25/mês |
| Homologação | Hobby / Free | Só testes | grátis (o Supabase Free pausa após 7 dias sem uso: basta reativar no painel) |

## E-mail (códigos de acesso)

Qualquer SMTP serve: **Resend** (mais simples com a Vercel), **Amazon SES**, **Brevo** ou o **Google Workspace** da CBLP.
Valide o domínio `cblp.org.br` no serviço (registros SPF e DKIM no DNS) para os e-mails não caírem no spam.
Sem SMTP o app funciona, mas em produção ninguém recebe o código de acesso.

## Backups

- **Supabase Pro:** backup diário automático do banco, com restauração pelo painel.
- **Cópia isolada (GitHub Actions):** o fluxo `.github/workflows/backup.yml` roda todo dia às 03:17 (Brasília): copia o banco
  e os arquivos do Storage, **restaura a cópia num Postgres limpo para provar que funciona**, criptografa (AES-256) e guarda
  por 30 dias nos artefatos do GitHub. Para ligar, cadastre em GitHub → **Settings → Secrets and variables → Actions**:
  - `SUPABASE_DB_URL`: conexão do projeto de produção em modo **Session pooler** (porta 5432);
  - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` de produção;
  - `BACKUP_PASSPHRASE`: senha longa da criptografia. **Guarde fora do GitHub**: sem ela o backup não abre.
  Para abrir um backup: `gpg -d cblp-backup-AAAAMMDD-HHMM.tar.gpg | tar -x`.

## Monitoramento

- `GET /api/health` responde se o banco está acessível.
- Recomendado: monitor externo gratuito (UptimeRobot, Better Stack) apontando para `/api/health`, com alerta por e-mail.
- Erros da API aparecem em Vercel → projeto → **Logs**.

## Segurança

- O banco do Supabase só é acessado pelo servidor do app. As tabelas têm RLS ligado sem nenhuma política e as permissões dos
  papéis públicos (`anon`, `authenticated`) foram retiradas: a chave pública do Supabase não lê nada.
- Os arquivos ficam num bucket **privado**. O envio vai direto do aparelho ao Supabase por URL assinada de uso único;
  o download passa pela checagem de permissão do app e recebe um link válido por 2 minutos.
- A `SUPABASE_SERVICE_ROLE_KEY` e a `SESSION_SECRET` só existem nas variáveis da Vercel.

## Outra hospedagem (alternativa)

O mesmo código também roda como servidor Node comum (`Dockerfile`, `render.yaml`): `npm run build:app && npm run build:server`
e `node server-dist/index.mjs`, com `DATABASE_URL` de qualquer Postgres. Sem as variáveis do Supabase, os arquivos ficam
em disco (`UPLOAD_DIR`).
