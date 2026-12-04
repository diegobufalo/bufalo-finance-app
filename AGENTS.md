# Bufalo Finance - app mobile (Expo)

App de controle financeiro **offline-first** (React Native / Expo SDK 58 + TypeScript strict).
Espelha o domínio do servidor `../bufalo-finance-api` para facilitar sync futuro.

Docs detalhados: `docs/ARCHITECTURE.md`, `docs/TECHNICAL.md`, `docs/SETUP.md` (índice no `README.md`).

> **Expo mudou.** Consulte a doc versionada em
> https://docs.expo.dev/versions/v58.0.0/ antes de escrever código.

## Convenções

- **Dinheiro em centavos** (inteiro), sempre. Colunas `*_minor`. Formate com `useFormat()`
  (`src/i18n`) ou `src/domain/money.ts`; nunca trabalhe com float.
- **Regras de negócio em `src/domain/`**: funções puras, sem React, React Native, Expo ou
  banco (regra de lint). Cobertura mínima no CI: 90% de linhas, 85% de ramos.
- **IDs** via `uuid()` em `src/lib/uuid.ts`; ocorrências de recorrência usam
  `occurrenceId()` (UUID v3 de `regra:data`).
- **Soft delete**: filtre por `isNull(deletedAt)` nas queries.
- **Imports** usam o alias `@/*` → `src/*`.
- **Dados reativos**: `useLiveQuery` (ver `src/db/queries.ts`).
- **Navegação**: NÃO importe `@react-navigation/*` diretamente. Use `Stack`/`Drawer`/`Tabs`
  de `expo-router`.
- **UI**: só `src/components` importa `styled-components/native` (regra de lint). Telas e
  formulários usam esses componentes; cores vêm do tema (`src/theme`), nunca soltas.
- **Textos**: sempre via i18n (`src/i18n/pt-BR.json` e `en.json`, mesmas chaves).
- **Validação**: esquemas zod em `src/domain/schemas.ts`; mensagens são chaves `errors.*`.
- **Comentários** em pt-BR, escritos para quem abre o arquivo pela primeira vez.

## Rotas

- Raiz é um **Stack** (`app/_layout.tsx`): migrations → `ensureSettings` → idioma →
  materialização das recorrências. Sem onboarding feito, só `app/onboarding.tsx` fica
  acessível (`Stack.Protected`).
- Formulários (`transaction|account|category|recurrence/{new,[id]}.tsx` e
  `transaction/occurrence.tsx?ruleId=&date=`) são modais. Escrita no banco só por
  `src/db/mutations.ts`.
- **Saldo** não é persistido: `src/domain/balance.ts` (só `CONFIRMED` com data até hoje).
  **Projeção** em `src/domain/projection.ts`.
- **Recorrências**: `src/db/recurrence.ts` grava como `PROJECTED` as ocorrências até hoje
  (`CONFIRMED` se a regra tem `autoConfirm`); as futuras são virtuais e aparecem nas listas
  via `useEntries`. Editar/excluir uma ocorrência pergunta "só esta" ou "esta e as
  próximas" (`editOccurrence`/`deleteOccurrence`).

## Banco

- Alterou `src/db/schema.ts`? Rode `npm run db:generate` e revise o SQL gerado.
- Testes de banco usam sql.js com as migrations reais (`src/db/__tests__/testDb.ts`).

## Ambiente

- Node 24, de preferência no dev container (`.devcontainer/`, ver `docs/SETUP.md`).
- Instale com `npm ci`; não há `legacy-peer-deps` nem script de instalação necessário.
- Antes de commitar: `npm run typecheck && npm run lint && npm test`.
- Validação de build: `npx expo export --platform android` deve sair com código 0.
- Sentry só liga com `EXPO_PUBLIC_SENTRY_DSN` definido.
- Publicação: tag `v*` roda `.github/workflows/release.yml` (EAS Build + Submit); correção só
  de JavaScript sai por `.github/workflows/update.yml` (EAS Update). Ambos precisam do segredo
  `EXPO_TOKEN`. Ao mudar código nativo ou dependência nativa, suba a `version` do `app.json`.
