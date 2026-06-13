# Setup e execução — Bufalo Finance (app)

Guia para rodar em desenvolvimento e testar em Android. Para entender o projeto antes,
veja [ARCHITECTURE.md](ARCHITECTURE.md); para a referência técnica, [TECHNICAL.md](TECHNICAL.md).

## 1. Pré-requisitos

| Item | Para quê | Como obter |
|---|---|---|
| **Node.js 24.x** | rodar tudo (Metro, build, tooling) | https://nodejs.org (LTS 24) — confira com `node -v` |
| **npm 11+** | já vem com o Node 24 | `npm -v` |
| **Git** | clonar/versão | https://git-scm.com |
| **Expo Go** (Android) | testar em aparelho físico | Google Play Store, no celular |
| **Android Studio** *(opcional)* | emulador Android | https://developer.android.com/studio |
| **Docker Desktop** ou **Codespaces** *(opcional)* | rodar isolado (supply-chain) | ver seção 6 |

> **Windows (máquina atual de dev):** o Node está em `S:\Node` e pode **não** estar no PATH
> do terminal. Abra um terminal novo e confirme `node -v`. Se faltar, adicione `S:\Node` ao
> PATH (ou recarregue o PATH do registro).

Nenhuma conta/credencial é necessária para o modo offline. Conta Expo só é útil para
`--tunnel` e builds na nuvem (EAS).

## 2. Instalação (uma vez)

```bash
cd bufalo-finance-app
npm ci          # instalação reproduzível a partir do package-lock.json
# (use `npm install` se ainda não houver lockfile/precisar atualizar)
```

> O `.npmrc` já define `legacy-peer-deps=true` (necessário pelos peers do Expo SDK).

## 3. Rodar em desenvolvimento

```bash
npm start
```

Isso sobe o **Metro bundler** e mostra um **QR code** + um menu de teclas no terminal:

| Tecla | Ação |
|---|---|
| `a` | abrir no Android (emulador rodando ou aparelho conectado) |
| `w` | abrir no navegador (web) |
| `r` | recarregar o app |
| `j` | abrir o debugger |
| `m` | menu de desenvolvimento |

> Alternativas diretas: `npm run android` (Android) · `npm run web` (navegador) ·
> `npm run ios` (somente macOS).

## 4. Testar em aparelho Android físico (Expo Go)

A forma mais rápida — não precisa de Android Studio.

1. No celular, instale **Expo Go** pela Play Store.
2. No PC, rode `npm start`.
3. **Conexão (escolha uma):**
   - **Mesma rede Wi-Fi (recomendado):** com o PC e o celular no mesmo Wi-Fi, abra o
     **Expo Go** e toque em *Scan QR code*; aponte para o QR do terminal.
   - **Redes diferentes / Wi-Fi corporativo que bloqueia:** rode com túnel:
     ```bash
     npx expo start --tunnel
     ```
     (Se pedir, autorize instalar `@expo/ngrok`.) Depois escaneie o QR pelo Expo Go.
   - **Via cabo USB:** ative *Opções do desenvolvedor* + *Depuração USB* no Android, conecte
     o cabo, e rode `npm run android` (precisa do `adb` no PATH — vem com o Android Studio).
4. O app abre no Expo Go. Salvou um arquivo? Ele recarrega sozinho (Fast Refresh).

> **Compatibilidade:** este projeto usa **Expo SDK 56**. Use uma versão atual do Expo Go.
> Se o app exigir um módulo nativo fora do Expo Go no futuro, será necessário um *dev build*
> (`npx expo run:android` ou EAS) — hoje o projeto roda 100% no Expo Go.

## 5. Emulador Android (Android Studio)

1. Instale o **Android Studio** e, no *SDK Manager*, o *Android SDK* + *Platform Tools*.
2. Em *Device Manager*, crie um **AVD** (ex.: Pixel + uma imagem de sistema recente).
3. Inicie o emulador.
4. Rode `npm start` e pressione **`a`** (ou `npm run android`). O Metro instala o Expo Go no
   emulador e abre o app.

## 6. Rodar isolado em dev container (opcional — isolamento de supply-chain)

O `npm install` e todo o tooling rodam num container (usuário não-root, sem acesso ao seu
disco/credenciais do Windows). Config em [`.devcontainer/`](../.devcontainer/).

- **Docker Desktop (local):** abra o projeto no VS Code → *Dev Containers: Reopen in
  Container*. Requer WSL2 no Windows.
- **GitHub Codespaces (nuvem, nada instalado na sua máquina):** abra o repositório em um
  Codespace; usa o mesmo `devcontainer.json`.

Dentro do container rodam bem `npm ci`, `tsc`, `npm run db:generate`, `npx expo export` e o
Metro. Para ver no celular a partir do container, use **`npx expo start --tunnel`**.
Emulador Android dentro do container no Windows é impraticável — use o host para isso.
Detalhes e camadas extras de proteção no [README](../README.md#dev-container-isolamento-de-supply-chain).

## 7. Comandos úteis

```bash
npm start                              # Metro + QR
npm run android                        # abre no Android (emulador/aparelho)
npm run web                            # abre no navegador
npm run db:generate                    # gera migrations após mudar src/db/schema.ts
npx tsc --noEmit                       # checagem de tipos
npx expo export --platform android     # valida o bundle (código 0 = ok)
npx expo start -c                      # inicia limpando o cache do Metro
```

## 8. Solução de problemas

| Sintoma | Causa provável | Solução |
|---|---|---|
| `node`/`npm` "não reconhecido" | Node fora do PATH (Windows: `S:\Node`) | Abra terminal novo / adicione `S:\Node` ao PATH |
| `ERESOLVE`/peer deps no install | peers do Expo SDK + npm 11 | já coberto pelo `.npmrc` (`legacy-peer-deps=true`) |
| QR não conecta no aparelho | PC e celular em redes diferentes / firewall | use `npx expo start --tunnel` |
| App não atualiza / erros estranhos | cache do Metro | `npx expo start -c` |
| "Project is incompatible with this version of Expo Go" | Expo Go desatualizado | atualize o Expo Go na Play Store |
| Erro de tipos ao desenvolver | mudança recente no schema/forms | rode `npx tsc --noEmit` para localizar |
| Mudou o schema e o app não reflete | migration não gerada | `npm run db:generate` e recarregue |
