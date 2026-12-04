# Bufalo Finance (app)

App de controle financeiro pessoal **offline-first**, em React Native / Expo.
Espelha o domínio do servidor [`bufalo-finance`](../bufalo-finance) (Java/Spring) para
facilitar uma futura sincronização (backup no Google Drive e, depois, SaaS).

Lança valores recorrentes e individuais, entradas e saídas (BRL/USD/EUR), categorizados,
em N contas e cartões — tudo num banco local, sem depender de internet.

## Documentação

- 📐 [Arquitetura](docs/ARCHITECTURE.md) — visão geral, camadas, navegação, modelo de dados e fluxos.
- 🔧 [Detalhes técnicos](docs/TECHNICAL.md) — stack, diretórios, API de dados, algoritmos e toolchain.
- ▶️ [Setup e execução](docs/SETUP.md) — pré-requisitos e passo-a-passo (dev, Android, dev container).

## Stack

| Camada      | Tecnologia                                                         |
| ----------- | ------------------------------------------------------------------ |
| Framework   | Expo (managed) SDK 58 + TypeScript strict                          |
| Navegação   | Expo Router (file-based): Drawer (hambúrguer) + bottom Tabs        |
| Banco local | SQLite (`expo-sqlite`) + Drizzle ORM (migrations + `useLiveQuery`) |
| UI          | styled-components/native + tema próprio (claro/escuro)             |
| Idiomas     | i18next + expo-localization (pt-BR, en)                            |
| Validação   | zod (esquemas em `src/domain/schemas.ts`)                          |
| Testes      | Jest (jest-expo) + Testing Library + sql.js para o banco           |
| Datas       | date-fns                                                           |
| Ícones      | `@expo/vector-icons` (Ionicons)                                    |

## Como rodar

> Requer Node 24. Sem Node no host, rode os comandos num container `node:24-slim`
> (ver [docs/SETUP.md](docs/SETUP.md)).

```bash
npm install
npm start          # abre o Metro; use o app Expo Go ou um emulador
# ou diretamente:
npm run android
npm run ios        # requer macOS
```

## Dev container (isolamento de supply-chain)

O risco de pacotes maliciosos se concentra no **`npm install`** (scripts `postinstall`
rodam código arbitrário) e no tooling. O dev container em [`.devcontainer/`](.devcontainer/)
faz tudo isso rodar **isolado**, como usuário não-root, sem acesso ao disco/credenciais
do Windows, com `node_modules` num volume separado do host.

**Pré-requisitos** (escolha um):

- **Docker Desktop** local (precisa de WSL2 no Windows) → no VS Code: _Dev Containers:
  Reopen in Container_.
- **GitHub Codespaces** (não instala nada na sua máquina; roda na nuvem) → usa o mesmo
  [`.devcontainer/devcontainer.json`](.devcontainer/devcontainer.json).

O que roda bem no container: `npm ci`, `tsc`, `npm run db:generate`,
`npx expo export` e o Metro. Para ver no celular, use **`npx expo start --tunnel`**
(o app Expo Go conecta pela internet). Rodar **emulador Android dentro do container no
Windows é impraticável** — para isso, use o host ou builds na nuvem (EAS).

**Camadas extras** (independentes do container):

- `npm ci` a partir do `package-lock.json` versionado = instalação reproduzível.
- Opcional: `npm config set ignore-scripts true` bloqueia `postinstall` (veja o comentário
  no [`Dockerfile`](.devcontainer/Dockerfile)); pode exigir reabilitar para pacotes nativos.
- `npm audit` antes de adicionar dependências.

## Banco de dados

- Schema: [`src/db/schema.ts`](src/db/schema.ts) — espelha o servidor.
- Migrations geradas pelo Drizzle em [`src/db/migrations/`](src/db/migrations/).
  Após alterar o schema: `npm run db:generate`.
- As migrations rodam na inicialização ([`app/_layout.tsx`](app/_layout.tsx)); as
  categorias e uma carteira padrão são semeadas uma única vez
  ([`src/db/seed.ts`](src/db/seed.ts)) e as recorrências ativas são materializadas
  no boot ([`src/db/recurrence.ts`](src/db/recurrence.ts)).
- **Saldo** das contas é calculado (saldo inicial + transações confirmadas, com
  transferências) em [`src/domain/balance.ts`](src/domain/balance.ts) - não é persistido.
- **Projeção** (saldo previsto no fim do mês e nos próximos 12 meses) em
  [`src/domain/projection.ts`](src/domain/projection.ts).

### Decisões de modelagem (herdadas do servidor)

- **Dinheiro em centavos** (inteiro), nunca float — colunas `*_minor`.
- PKs em **UUID** (texto), geradas no app.
- **Soft delete** via `deleted_at`.
- Multi-moeda: **BRL / USD / EUR**.
- **Contas** (`accounts`): `WALLET`, `BANK_CHECKING`, `BANK_CREDIT` (cartão de crédito).
- **Categorias** hierárquicas (`parent_id`), com padrões + customizáveis.
- **Recorrências** (`recurrence_rules`) e **transações** (`transactions`) com
  `INCOME` / `EXPENSE` / `TRANSFER`, status `CONFIRMED` / `PROJECTED`.
- **Boletos** (água, luz, telefone) = transações `EXPENSE` com status `PROJECTED`
  até o pagamento (a data de vencimento fica em `occurred_on`).

## Estrutura

```
app/                 # rotas (Expo Router)
  _layout.tsx        # Stack raiz: migrations + seed + registro dos modais
  (drawer)/          # Drawer (hambúrguer)
    _layout.tsx
    (tabs)/          # bottom tabs: Início, Entradas, Saídas
    accounts|categories|recurrences|reports|backup|settings.tsx
  onboarding.tsx     # primeiro uso: idioma, moeda, saldo inicial
  transaction|account|category|recurrence/   # modais: new.tsx + [id].tsx
  transaction/occurrence.tsx                 # ocorrência futura de recorrência
src/
  components/        # UI reutilizável; único lugar que importa styled-components
  constants/         # categorias padrão
  db/                # schema, client, queries, mutations, seed, recurrence, migrations
  forms/             # Transaction/Account/Category/Recurrence Form (criam e editam)
  domain/            # regras puras e testadas: dinheiro, datas, recorrência, saldo, projeção
  i18n/              # traduções pt-BR e en
  lib/               # serviços do aparelho: uuid, backup, bloqueio, lembretes, Sentry
  theme/             # tokens de cor, espaçamento e tipografia
```

## Roadmap

- [x] Telas de criação/edição (transação, conta/cartão, categoria, recorrência)
- [x] CRUD de contas/cartões e categorias (criar/editar/arquivar/excluir)
- [x] Saldo real por conta (saldo inicial + movimentações) na Home e na lista
- [x] Recorrências (regras + materialização no boot) e boletos previstos na Home
- [x] Filtros por período (mês/tudo) e por conta na Home
- [x] Onboarding, tema escuro, idiomas pt-BR/en
- [x] Projeção de saldo, relatórios, parcelamento
- [x] Backup local (JSON) e exportação CSV
- [x] Bloqueio por biometria e lembretes de vencimento
- [ ] Backup no Google Drive
- [ ] Sincronização com o servidor SaaS
