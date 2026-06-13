# Bufalo Finance — app mobile (Expo)

App de controle financeiro **offline-first** (React Native / Expo SDK 56 + TypeScript).
Espelha o domínio do servidor `../bufalo-finance` para facilitar sync futuro.

Docs detalhados: `docs/ARCHITECTURE.md`, `docs/TECHNICAL.md`, `docs/SETUP.md` (índice no `README.md`).

> **Expo mudou.** Consulte a doc versionada em
> https://docs.expo.dev/versions/v56.0.0/ antes de escrever código.

## Convenções

- **Dinheiro em centavos** (inteiro), sempre. Colunas `*_minor`. Use `src/lib/money.ts`
  para formatar/parsear; nunca trabalhe com float.
- **IDs** via `uuid()` em `src/lib/uuid.ts` (expo-crypto).
- **Soft delete**: filtre por `isNull(deletedAt)` nas queries.
- **Imports** usam o alias `@/*` → `src/*`.
- **Dados reativos**: use `useLiveQuery` (ver `src/db/queries.ts`); a UI re-renderiza
  sozinha ao mudar o banco.
- **Navegação**: SDK 56 — NÃO importe `@react-navigation/*` diretamente (não resolve e o
  expo-router bloqueia). Use `Stack`/`Drawer`/`Tabs` de `expo-router`.
- **Tema**: cores/spacing/tipografia em `src/theme`. Visual inspirado no Instagram.

## Rotas

- Raiz é um **Stack** (`app/_layout.tsx`) com o grupo **`(drawer)`** dentro; os
  formulários (`transaction|account|category/{new,[id]}.tsx`) são telas com
  `presentation: 'modal'`. Para abrir: `router.push('/transaction/new?type=EXPENSE')`;
  para editar: `router.push('/account/<id>')`.
- Escrita no banco: `src/db/mutations.ts`. Formulários compartilhados em `src/forms/`
  (aceitam id opcional → criam ou editam). Primitivas de UI de form em
  `src/components/form.tsx`.
- **Saldo** não é persistido: calcule via `src/lib/balance.ts` (hook
  `useAccountsWithBalance`). Só transações `CONFIRMED` contam.
- **Recorrências**: regras em `recurrence_rules`; `src/db/recurrence.ts` materializa as
  realizadas (até hoje) no boot e após criar/editar uma regra. **Boletos** = transações
  `PROJECTED` (toggle no form); a Home lista vencimentos e "Pagar" faz `confirmTransaction`.

## Banco

- Alterou `src/db/schema.ts`? Rode `npm run db:generate` (gera SQL + `migrations.js`).
- Migrations aplicadas no boot em `app/_layout.tsx`; seed em `src/db/seed.ts`.

## Ambiente

- Node fica em `S:\Node` (winget) e pode não estar no PATH inicial do shell.
- npm usa `legacy-peer-deps=true` (`.npmrc`) por causa de conflitos de peers do Expo SDK.
- Validação rápida de build: `npx expo export --platform android` deve sair com código 0.
- Há um dev container em `.devcontainer/` (Node 24, usuário não-root, `node_modules` em
  volume) para isolar supply-chain — install/tooling/Metro rodam isolados; device via
  `expo start --tunnel`. Funciona local (Docker) ou no Codespaces.
