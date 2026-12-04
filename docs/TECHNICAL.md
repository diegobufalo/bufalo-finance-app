# Detalhes técnicos — Bufalo Finance (app)

## Stack e versões

| Camada           | Pacote                                 | Versão        |
| ---------------- | -------------------------------------- | ------------- |
| Runtime          | React Native                           | 0.85.3        |
| Framework        | Expo (managed)                         | ~56.0.11      |
| UI lib           | React                                  | 19.2.3        |
| Navegação        | expo-router                            | ~56.2.10      |
| Banco            | expo-sqlite                            | ~56.0.5       |
| ORM              | drizzle-orm                            | ^0.45.2       |
| Migrations (CLI) | drizzle-kit                            | ^0.31.10      |
| Estado de UI     | zustand                                | ^5.0.14       |
| Datas            | date-fns                               | ^4.4.0        |
| Ícones           | @expo/vector-icons (Ionicons)          | ^15.0.2       |
| Date picker      | @react-native-community/datetimepicker | 9.1.0         |
| Animação         | react-native-reanimated / -worklets    | 4.3.1 / 0.8.3 |
| Gestos           | react-native-gesture-handler           | ~2.31.1       |
| Cripto (UUID)    | expo-crypto                            | ~56.0.4       |
| Linguagem        | TypeScript                             | ~6.0.3        |

> As versões nativas são gerenciadas pelo Expo — instale novos pacotes com
> `npx expo install <pkg>` para travar versões compatíveis com o SDK.

## Mapa de diretórios

```
app/                         # rotas (Expo Router)
  _layout.tsx                # Stack raiz: migrations + seed + materialização + modais
  (drawer)/
    _layout.tsx              # Drawer (hambúrguer)
    (tabs)/{_layout,index,income,expenses}.tsx
    {accounts,categories,recurrences,sync,settings}.tsx
  {transaction,account,category,recurrence}/{new,[id]}.tsx   # modais criar/editar
src/
  components/
    ui · form · filters · charts · dialogs · EmptyState · Fab · HamburgerButton ·
    LockGate · ReminderSync · ThemeProvider · TransactionList
    form.tsx                 # primitivas de formulário (ver abaixo)
  constants/defaultCategories.ts
  db/
    schema.ts                # tabelas Drizzle (fonte da verdade do modelo)
    client.ts                # conexão SQLite + instância Drizzle
    queries.ts               # hooks de leitura (useLiveQuery)
    mutations.ts             # escrita
    recurrence.ts            # geração de datas + materialização
    seed.ts                  # dados padrão
    migrations/              # SQL + migrations.js (gerados pelo drizzle-kit)
  forms/                     # Transaction/Account/Category/Recurrence Form
  lib/                       # money · currency · period · balance · uuid
  theme/index.ts             # cores, spacing, radius, tipografia
```

## Convenções

- **Alias de import**: `@/*` → `src/*` (ver `tsconfig.json`).
- **Dinheiro**: inteiro em centavos. Formate/parseie com `src/domain/money.ts`:
  - `formatMoney(minor, currency)` → `"R$ 1.234,56"`
  - `formatAmount(minor, currency)` → `"1.234,56"`
  - `parseMoneyToMinor(input)` → centavos (lida com `.`/`,`)
- **IDs**: `uuid()` (`src/lib/uuid.ts`, via expo-crypto).
- **Soft delete**: filtre por `isNull(deletedAt)` em toda leitura.
- **Datas**: `occurred_on`/`start_date`/etc. são strings ISO `yyyy-MM-dd`; auditoria
  (`created_at`/`updated_at`/`deleted_at`) é epoch em ms (`timestamp_ms` no Drizzle).

## API de dados

### Leitura — `src/db/queries.ts` (todas reativas via `useLiveQuery`)

| Hook                                               | Retorna                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| `useCategories(kind?)`                             | categorias ativas (opcionalmente por tipo)                           |
| `useAccounts()`                                    | contas ativas (não arquivadas)                                       |
| `useAccountsWithBalance()`                         | contas + `balanceMinor` calculado                                    |
| `useConfirmedFlows()`                              | fluxos confirmados (`type, amount, currency, occurredOn, accountId`) |
| `useProjectedTransactions()`                       | boletos (`PROJECTED`) com conta e categoria                          |
| `useRecurrences()`                                 | regras de recorrência (com conta/categoria)                          |
| `useTransactionsByType(type)`                      | transações de um tipo, com categoria                                 |
| `use{Account,Category,Transaction,Recurrence}(id)` | um registro (para edição)                                            |

### Escrita — `src/db/mutations.ts`

- Transações: `createTransaction` · `updateTransaction` · `deleteTransaction` · `confirmTransaction` (PROJECTED→CONFIRMED)
- Contas: `createAccount` · `updateAccount` · `setAccountArchived`
- Categorias: `createCategory` · `updateCategory` · `deleteCategory`
- Recorrências: `createRecurrence` · `updateRecurrence` · `setRecurrenceActive` · `deleteRecurrence`
- Suporte à materialização: `insertGeneratedTransactions` · `markRecurrenceGenerated`

`update*` sempre seta `updatedAt`; `delete*` é soft (seta `deletedAt`).

## Algoritmos

### Saldo - `src/domain/balance.ts`

`computeBalances(accounts, ledger)` parte do `opening_balance_minor` e aplica, por linha
do razão **confirmado**: `INCOME (+)`, `EXPENSE (−)`, `TRANSFER (− na origem, + no destino)`.
`totalsByCurrency` soma por moeda (nunca entre moedas).

### Recorrência — `src/db/recurrence.ts`

`generateDates(rule, until)` usa `addDays/addWeeks/addMonths/addYears` (date-fns) a partir
de `start_date`, passo `interval_count`, até `until` (hoje) ou `end_date`. Pula datas ≤
`last_generated_date`. Trava `MAX_OCCURRENCES = 1000`. `materializeRecurrences()` insere as
transações (`CONFIRMED`, com `recurrence_id`) e atualiza `last_generated_date`.

### Filtros da Home - `src/domain/period.ts`

`Period = { mode: 'month' | 'all', ref: Date }`. `isInPeriod(iso, period)` testa o
intervalo do mês (`startOfMonth..endOfMonth`) ou aceita tudo. `shiftPeriod`/`togglePeriodMode`
controlam o navegador. O filtro de conta é aplicado em memória na Home.

## Primitivas de formulário — `src/components/form.tsx`

`Field`, `TextField`, `MoneyInput` (estilo calculadora: dígitos viram centavos),
`Segmented`, `PickerField` (modal bottom-sheet), `DateField` (date picker nativo),
`ColorPicker`, `IconPicker`, `PrimaryButton`, `DangerButton`. Os formulários em `src/forms/`
compõem essas peças e aceitam um `id` opcional para alternar entre **criar** e **editar**.

## Banco e migrations

- **Conexão**: `openDatabaseSync('bufalo.db', { enableChangeListener: true })` →
  `drizzle(sqlite, { schema })` em `src/db/client.ts`.
- **Fluxo de migration**: alterou `schema.ts`? Rode `npm run db:generate` (drizzle-kit gera
  o `.sql` + `meta/` + `migrations.js`). As migrations são aplicadas no boot por
  `useMigrations` em `app/_layout.tsx`.
- O `migrations.js` é importado direto no app via `babel-plugin-inline-import` (empacota o
  `.sql`); o Metro reconhece `.sql` por `config.resolver.sourceExts.push('sql')`.

## Build e validação

Sem emulador, dá para validar a integridade do projeto em qualquer máquina:

```bash
npx tsc --noEmit                       # tipos (deve sair com código 0)
npx expo export --platform android     # empacota tudo (Metro + babel) — código 0 = ok
```

## Armadilhas e decisões de toolchain

- **SDK 58 + expo-router**: NÃO importe `@react-navigation/*` diretamente (não resolve e o
  expo-router bloqueia). Use `Stack`/`Drawer`/`Tabs` de `expo-router`. O botão de abrir o
  drawer é o `HamburgerButton` (chama `openDrawer()` da navegação).
- **reanimated 4** exige o pacote separado `react-native-worklets`; o plugin de Babel é
  injetado pelo `babel-preset-expo` (não adicione manualmente).
- **babel.config.js** carrega `babel-preset-expo` + `babel-plugin-inline-import` (para os
  `.sql`). `babel-preset-expo` precisa estar nas dependências (resolvível na raiz).

## Tema - `src/theme/index.ts`

Tokens `colors` (claro e escuro, com `income`, `expense`, `warning` para previstos e
`transfer`), `spacing`, `radius` e `fontSize`. O `ThemeProvider` escolhe o tema pela
configuração (sistema, claro ou escuro); componentes leem os tokens via `p.theme` nos
estilos ou `useAppTheme()` para ícones e navegação. Telas não usam cor solta.

## Idiomas - `src/i18n`

`pt-BR.json` e `en.json` têm as mesmas chaves. Textos da UI vêm de `t('...')`; datas e
valores de `useFormat()`. Erros de validação do zod são chaves `errors.<código>`.
