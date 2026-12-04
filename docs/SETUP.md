# Setup e execução — Bufalo Finance (app)

Guia para rodar em desenvolvimento e testar em Android. Para entender o projeto antes,
veja [ARCHITECTURE.md](ARCHITECTURE.md); para a referência técnica, [TECHNICAL.md](TECHNICAL.md).

## 1. Pré-requisitos

| Item                                              | Para quê                           | Como obter                                          |
| ------------------------------------------------- | ---------------------------------- | --------------------------------------------------- |
| **Node.js 24.x**                                  | rodar tudo (Metro, build, tooling) | https://nodejs.org (LTS 24) — confira com `node -v` |
| **npm 11+**                                       | já vem com o Node 24               | `npm -v`                                            |
| **Git**                                           | clonar/versão                      | https://git-scm.com                                 |
| **Expo Go** (Android)                             | testar em aparelho físico          | Google Play Store, no celular                       |
| **Android Studio** _(opcional)_                   | emulador Android                   | https://developer.android.com/studio                |
| **Docker Desktop** ou **Codespaces** _(opcional)_ | rodar isolado (supply-chain)       | ver seção 6                                         |

> **Sem Node no host:** rode tudo num container, por exemplo
> `docker run --rm -it --user "$(id -u):$(id -g)" -v "$PWD":/work -w /work node:24-slim npm ci --ignore-scripts`.

Nenhuma conta/credencial é necessária para o modo offline. Conta Expo só é útil para
`--tunnel` e builds na nuvem (EAS).

## 2. Instalação (uma vez)

```bash
cd bufalo-finance-app
npm ci          # instalação reproduzível a partir do package-lock.json
# (use `npm install` se ainda não houver lockfile/precisar atualizar)
```

> As dependências resolvem sem `legacy-peer-deps`. Se o seu npm usa `ignore-scripts`,
> nenhum pacote do projeto depende de script de instalação.

## 3. Rodar em desenvolvimento

```bash
npm start
```

Isso sobe o **Metro bundler** e mostra um **QR code** + um menu de teclas no terminal:

| Tecla | Ação                                                      |
| ----- | --------------------------------------------------------- |
| `a`   | abrir no Android (emulador rodando ou aparelho conectado) |
| `w`   | abrir no navegador (web)                                  |
| `r`   | recarregar o app                                          |
| `j`   | abrir o debugger                                          |
| `m`   | menu de desenvolvimento                                   |

> Alternativas diretas: `npm run android` (Android) · `npm run web` (navegador) ·
> `npm run ios` (somente macOS).

## 4. Testar em aparelho Android físico (Expo Go)

A forma mais rápida — não precisa de Android Studio.

1. No celular, instale **Expo Go** pela Play Store.
2. No PC, rode `npm start`.
3. **Conexão (escolha uma):**
   - **Mesma rede Wi-Fi (recomendado):** com o PC e o celular no mesmo Wi-Fi, abra o
     **Expo Go** e toque em _Scan QR code_; aponte para o QR do terminal.
   - **Redes diferentes / Wi-Fi corporativo que bloqueia:** rode com túnel:
     ```bash
     npx expo start --tunnel
     ```
     (Se pedir, autorize instalar `@expo/ngrok`.) Depois escaneie o QR pelo Expo Go.
   - **Via cabo USB:** ative _Opções do desenvolvedor_ + _Depuração USB_ no Android, conecte
     o cabo, e rode `npm run android` (precisa do `adb` no PATH — vem com o Android Studio).
4. O app abre no Expo Go. Salvou um arquivo? Ele recarrega sozinho (Fast Refresh).

> **Compatibilidade:** este projeto usa **Expo SDK 58**. O básico roda no Expo Go; biometria,
> lembretes e Sentry funcionam por completo num _dev build_ (`npx expo run:android` ou EAS).

## 5. Emulador Android (Android Studio)

1. Instale o **Android Studio** e, no _SDK Manager_, o _Android SDK_ + _Platform Tools_.
2. Em _Device Manager_, crie um **AVD** (ex.: Pixel + uma imagem de sistema recente).
3. Inicie o emulador.
4. Rode `npm start` e pressione **`a`** (ou `npm run android`). O Metro instala o Expo Go no
   emulador e abre o app.

## 6. Rodar isolado em dev container (opcional — isolamento de supply-chain)

O `npm install` e todo o tooling rodam num container (usuário não-root, sem acesso ao seu
disco/credenciais do Windows). Config em [`.devcontainer/`](../.devcontainer/).

- **Docker Desktop (local):** abra o projeto no VS Code → _Dev Containers: Reopen in
  Container_. Requer WSL2 no Windows.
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
npm run typecheck                      # checagem de tipos
npm run lint                           # ESLint + Prettier
npm test                               # Jest (domínio, banco e formulários)
npx expo export --platform android     # valida o bundle (código 0 = ok)
npx expo start -c                      # inicia limpando o cache do Metro
```

## 8. Solução de problemas

| Sintoma                                                | Causa provável                              | Solução                                |
| ------------------------------------------------------ | ------------------------------------------- | -------------------------------------- |
| `node`/`npm` "não reconhecido"                         | Node ausente no host                        | rode via `docker run ... node:24-slim` |
| QR não conecta no aparelho                             | PC e celular em redes diferentes / firewall | use `npx expo start --tunnel`          |
| App não atualiza / erros estranhos                     | cache do Metro                              | `npx expo start -c`                    |
| "Project is incompatible with this version of Expo Go" | Expo Go desatualizado                       | atualize o Expo Go na Play Store       |
| Erro de tipos ao desenvolver                           | mudança recente no schema/forms             | rode `npx tsc --noEmit` para localizar |
| Mudou o schema e o app não reflete                     | migration não gerada                        | `npm run db:generate` e recarregue     |
