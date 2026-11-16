# Publicar o App CBLP

O app é uma única imagem Docker (PWA + API) mais um banco Postgres e um disco para arquivos.
Há dois ambientes, como pede o briefing: **homologação** (testes, pode ter dados de demonstração) e **produção** (dados reais).

## Opção recomendada: Render (render.com)

O arquivo `render.yaml` já descreve os dois ambientes, cada um com banco Postgres 16 e disco.

1. Suba o repositório para o GitHub da CBLP (privado).
2. Na Render: **New → Blueprint** → escolha o repositório. Ela cria `cblp-producao`, `cblp-homologacao` e os dois bancos.
3. Preencha as variáveis marcadas como pendentes (veja a tabela abaixo) nos dois serviços.
4. Em **cblp-producao → Settings → Custom Domain**, adicione `app.cblp.org.br` e crie no DNS o registro CNAME indicado.
   O certificado HTTPS é emitido automaticamente.
5. Abra `https://app.cblp.org.br`, entre com o `ADMIN_EMAIL`: o código chega no e-mail. Esse é o primeiro gestor.
6. Como gestor: **Gestão → Instituições → Nova instituição** para cadastrar as federações; **Gestão → Cadastros → Convidar pessoa**
   para a equipe interna (perfil 2, com setor). Federações cadastram as próprias entidades.

Homologação recebe cada envio para o GitHub automaticamente; produção só publica quando alguém clica em **Manual Deploy**
(depois de conferir em homologação).

### Custo estimado (referência, cobrado pela Render em nome da CBLP)

| Item | Plano | Valor aproximado |
|---|---|---|
| Serviço de produção | Starter | US$ 7/mês |
| Banco de produção | Basic 256 MB (com backup diário) | US$ 6/mês |
| Disco de produção | 10 GB | US$ 2,50/mês |
| Homologação | Starter + banco gratuito | US$ 7/mês |

Confirme os valores atuais no site da Render antes de contratar.

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | sim | Conexão Postgres (a Render preenche) |
| `SESSION_SECRET` | sim | Segredo das sessões (a Render gera) |
| `PUBLIC_URL` | sim | Endereço público, ex. `https://app.cblp.org.br` |
| `ADMIN_EMAIL`, `ADMIN_NAME` | sim (produção) | Primeiro gestor, criado quando o banco está vazio |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | sim | Envio dos códigos de acesso por e-mail |
| `APP_ENV` | sim | `producao` ou `homologacao` |
| `DEMO_DATA` | não | `true` só em homologação |
| `UPLOAD_DIR` | não | Pasta dos arquivos (padrão `/data/uploads`, no disco persistente) |
| `ALLOWED_ORIGINS` | não | Outros domínios autorizados a usar a API |

Modelo completo em `.env.example`.

## E-mail (códigos de acesso)

Qualquer serviço SMTP serve. Sugestões: **Amazon SES** (mais barato em volume), **Resend** ou **Brevo** (configuração simples)
ou o **Google Workspace** da CBLP. É preciso validar o domínio `cblp.org.br` no serviço (registros SPF e DKIM no DNS) para
os e-mails não caírem no spam. Sem SMTP o servidor sobe, mas avisa no log e os códigos só aparecem no log.

## Outro servidor (VPS, Azure, AWS, Google Cloud)

```bash
docker build -t cblp-app .
```

```bash
docker run -d --name cblp -p 8787:8787 --env-file .env -v cblp-dados:/data cblp-app
```

Coloque um proxy HTTPS na frente (Caddy, Nginx ou o balanceador do provedor) e use um Postgres gerenciado.

## Backups

- **Automático:** o Postgres da Render (planos pagos) faz backup diário com restauração em um clique.
- **Cópia isolada:** `scripts/backup.sh` gera `pg_dump` + arquivos enviados + soma de verificação. Rode diariamente
  (cron da Render ou de outro servidor) e copie a pasta para um armazenamento separado (S3, Backblaze, Google Drive).
- **Restauração verificada:** `scripts/verificar-restauracao.sh` restaura o último backup num banco temporário,
  confere as coleções e apaga o temporário. Rode uma vez por mês e registre o resultado.

## Monitoramento

- `GET /api/health` responde `{"ok": true, "storage": "postgres", ...}`. A Render reinicia o serviço se falhar.
- Recomendado: um monitor externo gratuito (UptimeRobot, Better Stack) apontando para `/api/health`, com alerta por e-mail.

## Atualizar o app

1. Envie as mudanças para o GitHub; o CI roda todos os testes.
2. Homologação publica sozinha. Confira lá.
3. Em produção, **Manual Deploy**. O service worker troca de versão sozinho; quem estiver com o app aberto recebe a versão nova
   na próxima abertura.

## Limites desta versão

- **Uma instância do servidor:** o banco é mantido em memória e gravado a cada alteração. Atende com folga milhares de usuários
  (o volume previsto da CBLP). Para várias instâncias em paralelo, o próximo passo é mover as consultas para SQL por coleção.
- **Arquivos em disco:** os arquivos enviados ficam no disco do servidor e entram no backup pelo `scripts/backup.sh`.
  Para grande volume de vídeos, migrar para armazenamento de objetos (S3/R2).
- **Notificações push no celular:** o service worker já mostra notificações. Falta configurar as chaves VAPID e o envio
  pelo servidor, o que depende da decisão da CBLP sobre o serviço de notificações.
