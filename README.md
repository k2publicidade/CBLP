# App CBLP

Aplicativo (PWA) da Confederação Brasileira de Levantamento de Pesos, construído a partir do *Briefing consolidado v2.0*.
Um cadastro único atende às quatro fases: **Cadastro e vínculos**, **Gestão de demandas**, **Treinamento** e **Cursos**.

## Rodar

```bash
npm install
npm run dev          # desenvolvimento
npm run build        # PWA instalável em dist/ (manifest + service worker)
npm run build:single # um único HTML de demonstração em dist-single/
```

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `src/data/types.ts` | Modelo de dados (pessoa, perfis, vínculos, demandas, treinos, cursos, auditoria) |
| `src/data/permissions.ts` | Regras de acesso por perfil, instituição, setor, vínculo e informação consultada |
| `src/data/store.ts` | Estado e ações (cada ação registra auditoria e notificações) |
| `src/data/seed.ts` | Dados fictícios de demonstração |
| `src/ui/` | Design system: componentes, tokens claro/escuro |
| `src/screens/` | Telas por módulo: auth, home, cadastro, demandas, treinos, cursos, gestao, conta |

## Contas de demonstração

A tela de entrada lista 12 contas que cobrem os 9 perfis, acumulação de funções (treinador + árbitro),
responsável por menor, comissão técnica e representantes de federação e entidade. Os dados ficam no
`localStorage` do aparelho e podem ser restaurados pela própria tela de entrada.

## Próximo passo para produção

Esta versão roda inteira no aparelho. Para produção, a camada `src/data/store.ts` é substituída por uma API
(as mesmas regras de `permissions.ts` passam a ser verificadas no servidor a cada consulta), com autenticação,
armazenamento de arquivos e envio de notificações push/e-mail.
