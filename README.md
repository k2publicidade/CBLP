# App CBLP

Aplicativo da Confederação Brasileira de Levantamento de Pesos, construído a partir do *Briefing consolidado v2.0*.
Um cadastro único atende às quatro fases: **Cadastro e vínculos**, **Gestão de demandas**, **Treinamento** e **Cursos**,
com os 9 perfis de acesso, representação de menores, comissão técnica e atuação em nome de federações e entidades.

É um **PWA**: funciona no navegador do celular (Android e iPhone) e do computador, e pode ser instalado na tela inicial.

## Como funciona

```
Celular / navegador  ──HTTPS──▶  Servidor Node (API + PWA)  ──▶  Postgres
  app React (PWA)                 · login por código no e-mail       · registros por coleção (JSONB)
  · cópia limitada offline        · regras de negócio (src/domain)   · auditoria imutável (trigger)
  · fila de envio sem conexão     · filtro de visibilidade           disco: documentos e vídeos
```

- **Regras de negócio** em `src/domain/actions.ts`: cada ação verifica a permissão de quem age antes de alterar o banco.
  O mesmo código roda no aparelho (resposta imediata) e no servidor (decisão final).
- **Visibilidade** em `src/domain/visibility.ts`: o servidor entrega a cada pessoa só o que o perfil e o vínculo permitem.
  Notas internas, dados de saúde, treinos de terceiros e gabaritos de avaliação não saem do servidor para quem não pode vê-los.
- **Dois modos**: *demonstração* (dados fictícios, tudo no aparelho, contas de exemplo para os 9 perfis) e *produção* (servidor real).

## Rodar

```bash
npm install
```

| Comando | O que faz |
|---|---|
| `npm run dev` | App em modo demonstração em `http://localhost:5173` |
| `npm run server:dev` + `npx vite --mode server` | App em modo produção falando com a API local (banco em arquivo `data/db.json`) |
| `npm run dev:celular` | HTTPS na rede local para abrir no celular (ver `docs/TESTE-MOBILE.md`) |
| `npm run build:app && npm run build:server` | Build de produção (`dist/` + `server-dist/`) |
| `npm run build:single` | Um único HTML de demonstração |

## Testes

| Comando | Cobertura |
|---|---|
| `npm test` | 39 testes de permissão, visibilidade, migração do banco e conexão |
| `npm run test:api` | 11 testes da API real (login, permissões, arquivos, persistência) + 4 de concorrência entre duas instâncias; com `TEST_DATABASE_URL` usa Postgres |
| `npm run test:mobile` | 28 testes em iPhone 15, iPhone SE (WebKit) e Pixel 7, Galaxy S9+ (Chromium) |
| `npm run test:e2e:servidor` | 8 testes ponta a ponta no modo produção, em iPhone e Android |

O GitHub Actions (`.github/workflows/ci.yml`) roda tudo a cada envio.

## Documentação

- `docs/LANCAMENTO.md` — checklist de lançamento e o que depende da CBLP
- `docs/DEPLOY.md` — publicar na Vercel com Supabase (passo a passo), variáveis, e-mail, domínio, backups
- `docs/MANUAL.md` — guia de uso por perfil
- `docs/ACEITE.md` — roteiro de aceite por fase, com o teste automatizado de cada item
- `docs/TESTE-MOBILE.md` — testar no Android e no iOS a partir de um PC Windows

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `src/domain/` | Regras de negócio, visibilidade, conferência pública |
| `src/data/` | Tipos, permissões, store do app, conexão com a API, dados de demonstração |
| `src/screens/` | Telas por módulo |
| `src/ui/` | Design system (claro/escuro) |
| `server/` | API (Hono), login por código, Postgres, arquivos |
| `tests/`, `tests-api/`, `e2e/`, `e2e-server/` | Testes |
| `scripts/` | Backup, restauração verificada, scripts para Windows |
| `public/` | Manifest, service worker, ícones, termos e política de privacidade |
