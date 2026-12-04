# Arquitetura — Bufalo Finance (app)

## Visão geral

App mobile de controle financeiro pessoal, **offline-first**: todos os dados vivem
num banco SQLite local, sem nenhuma dependência de rede para funcionar. O modelo de
dados **espelha o servidor** [`bufalo-finance`](../../bufalo-finance) (Java/Spring/Postgres)
de propósito — assim, quando entrar a sincronização (backup no Google Drive e depois
um SaaS), o mapeamento entre cliente e servidor é quase 1:1.

### Princípios

| Princípio                 | O que significa na prática                                                  |
| ------------------------- | --------------------------------------------------------------------------- |
| **Offline-first**         | Nenhuma chamada de rede no caminho crítico. O SQLite é a fonte da verdade.  |
| **Dinheiro em centavos**  | Valores são inteiros (`*_minor`); nunca `float`. Formatação só na exibição. |
| **Soft delete**           | Registros têm `deleted_at`; nada é apagado fisicamente (facilita sync).     |
| **Multi-moeda por conta** | Cada conta tem uma moeda (BRL/USD/EUR); totais nunca misturam moedas.       |
| **Single-user local**     | Sem tabela de usuários no app; o escopo de usuário entra na camada de sync. |
| **UI reativa ao banco**   | Telas usam `useLiveQuery`; ao gravar no banco, a tela re-renderiza sozinha. |

## Camadas

```
┌─────────────────────────────────────────────────────────────┐
│  UI / Navegação (Expo Router)                                │
│  app/  ── rotas (Stack raiz → Drawer → Tabs + modais)         │
│  src/components/  ── UI reutilizável (Card, Fab, form.tsx…)   │
│  src/forms/       ── formulários (Transaction/Account/…)      │
│  src/theme/       ── cores, spacing, tipografia               │
└───────────────┬─────────────────────────────────────────────┘
                │  hooks de leitura (useLiveQuery) / funções de escrita
┌───────────────▼─────────────────────────────────────────────┐
│  Acesso a dados                                              │
│  src/db/queries.ts    ── hooks reativos de leitura            │
│  src/db/mutations.ts  ── escrita (create/update/delete)       │
│  src/db/recurrence.ts ── materialização de recorrências       │
│  src/db/seed.ts       ── dados padrão na 1ª execução          │
└───────────────┬─────────────────────────────────────────────┘
                │  Drizzle ORM
┌───────────────▼─────────────────────────────────────────────┐
│  Persistência                                                │
│  src/db/schema.ts + migrations/  ── SQLite via expo-sqlite    │
└──────────────────────────────────────────────────────────────┘

Suporte transversal: src/lib/ (money, currency, period, balance, uuid)
```

## Navegação

A raiz é um **Stack** (para abrir formulários como modais por cima de tudo). Dentro
dele, um **Drawer** (menu hambúrguer) cujo item principal é o grupo de **Tabs**.

```
Stack (app/_layout.tsx)  ── roda migrations + seed + materialização no boot
├── (drawer)  ── Drawer / hambúrguer
│   ├── (tabs)            ── bottom tabs (header próprio com botão hambúrguer)
│   │   ├── index         → Início (resumos + filtros + boletos)
│   │   ├── income        → Entradas
│   │   └── expenses      → Saídas
│   ├── accounts          → Contas e Cartões
│   ├── categories        → Categorias
│   ├── recurrences       → Recorrências
│   ├── sync              → Sincronização
│   └── settings          → Configurações
├── transaction/new · transaction/[id]   ── modais (criar/editar)
├── account/new     · account/[id]
├── category/new    · category/[id]
└── recurrence/new  · recurrence/[id]
```

## Modelo de dados

```mermaid
erDiagram
    accounts ||--o{ transactions : "account_id"
    accounts ||--o{ recurrence_rules : "account_id"
    categories ||--o{ transactions : "category_id"
    categories ||--o{ recurrence_rules : "category_id"
    categories ||--o{ categories : "parent_id"
    recurrence_rules ||--o{ transactions : "recurrence_id (gerada)"

    accounts {
        text id PK
        text name
        text type "WALLET | BANK_CHECKING | BANK_CREDIT"
        text currency "BRL | USD | EUR"
        int  opening_balance_minor
        int  credit_limit_minor "só BANK_CREDIT"
        int  closing_day "só BANK_CREDIT"
        int  due_day "só BANK_CREDIT"
        bool archived
        int  deleted_at
    }
    categories {
        text id PK
        text name
        text kind "INCOME | EXPENSE"
        text parent_id "hierarquia"
        bool is_default
        int  deleted_at
    }
    recurrence_rules {
        text id PK
        text type "INCOME | EXPENSE"
        int  amount_minor
        text frequency "DAILY | WEEKLY | MONTHLY | YEARLY"
        int  interval_count
        text start_date
        text end_date
        text last_generated_date
        bool active
    }
    transactions {
        text id PK
        text type "INCOME | EXPENSE | TRANSFER"
        text status "CONFIRMED | PROJECTED"
        text source "MANUAL | OPEN_FINANCE"
        int  amount_minor
        text currency
        text occurred_on
        text transfer_account_id "destino, só TRANSFER"
        text external_id "dedup no sync futuro"
        int  deleted_at
    }
```

Notas de modelagem:

- **Cartão de crédito** é uma conta com `type = BANK_CREDIT` (usa limite/fechamento/vencimento).
- **Boletos** (água, luz, telefone…) são `transactions` `EXPENSE` com `status = PROJECTED`;
  `occurred_on` carrega o vencimento e a transação vira `CONFIRMED` quando paga.
- **Transferência** é uma única linha `TRANSFER` com `account_id` (origem) e
  `transfer_account_id` (destino).
- `external_id` e `source = OPEN_FINANCE` existem reservados para o futuro sync; o app
  offline usa sempre `MANUAL`.

## Fluxos principais

### Inicialização (boot)

`app/_layout.tsx` orquestra, antes de renderizar a UI:

1. **Migrations** do Drizzle (`useMigrations`) criam/atualizam o schema.
2. **Seed** (`seedDefaultsIfEmpty`) — categorias padrão + uma carteira "Carteira" (BRL),
   só se as tabelas estiverem vazias (idempotente).
3. **Materialização** (`materializeRecurrences`) gera as transações das recorrências ativas.

### Reatividade

Leituras usam `useLiveQuery` (Drizzle + `enableChangeListener` no SQLite). Qualquer
escrita por `mutations.ts` dispara re-render automático das telas que observam os dados —
não há gerenciamento manual de cache.

### Cálculo de saldo (não persistido)

`src/domain/balance.ts` calcula em memória: `saldo = saldo_inicial + Σ entradas − Σ saídas`,
com transferências saindo da origem e entrando no destino. **Só** transações `CONFIRMED`
com data até hoje contam; transferência só entre contas da mesma moeda. O saldo projetado
(`src/domain/projection.ts`) soma ao atual os previstos e as ocorrências virtuais das
recorrências até a data pedida.

### Materialização de recorrência

Cada data é `start_date + n × interval_count` na frequência (dia 31 vira o último dia dos
meses curtos, sem deslocar os seguintes). O id de cada ocorrência é um UUID v3 de
`regra:data` (igual ao `UUID.nameUUIDFromBytes` do Java), e o índice único
`(recurrence_id, occurrence_date)` impede duplicatas. `src/db/recurrence.ts` grava como
`PROJECTED`, numa transação, as ocorrências até hoje que `last_generated_date` ainda não
cobriu; roda no boot, ao voltar ao app e após salvar uma regra. Editar ou excluir "só esta"
grava uma linha para aquela data; "esta e as próximas" encerra a regra na véspera e cria
uma nova.

### Ciclo do boleto

`PROJECTED` (criado pelo toggle "previsto" no formulário) → aparece em "Próximos
vencimentos" na Home → botão **Pagar** chama `confirmTransaction` → vira `CONFIRMED` e
passa a contar no saldo.

## Decisões de arquitetura

- **Expo Router (file-based)** em vez de navegação imperativa: estrutura previsível e
  familiar a quem conhece Next.js.
- **Drizzle + expo-sqlite** em vez de um ORM pesado: type-safe, migrations versionadas e
  `useLiveQuery` para reatividade sem Redux/observables.
- **Saldo calculado, não armazenado**: evita inconsistências; o custo é recalcular em
  memória (trivial para o volume de um app pessoal).
- **styled-components com tema próprio** em vez de uma lib de UI: tokens em `src/theme`,
  claro/escuro, e só `src/components` importa styled-components (regra de lint).
- **Regras de negócio em `src/domain`**: funções puras, sem React nem banco, com cobertura
  mínima exigida no CI.
- **Espelhar o servidor** no schema: troca o custo de um mapeamento complexo de sync por
  um pouco de disciplina no modelo local.

## Relação com o servidor e sync futuro

O schema local é um subconjunto do schema do servidor (sem `users`/`invite_codes`, que são
responsabilidade do backend). O caminho previsto:

1. **Backup no Google Drive** — exporta/importa o SQLite (ou um dump JSON) cifrado.
2. **SaaS** — sincronização incremental usando `updated_at` / `deleted_at` e `external_id`
   para dedup, reaproveitando os mesmos enums e nomes de campo do servidor.

Ver detalhes de implementação em [TECHNICAL.md](TECHNICAL.md) e como rodar em [SETUP.md](SETUP.md).
