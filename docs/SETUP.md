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

## 6. Dev container (jeito recomendado)

`npm ci`, testes, lint e o Metro rodam num container com usuário não-root; o `node_modules`
fica num volume do Docker e nunca é gravado no seu disco. Dentro dele o npm já vem com
`ignore-scripts=true` e `min-release-age=7`. Config em [`.devcontainer/`](../.devcontainer/).

1. Instale o Docker e, no VS Code, a extensão **Dev Containers** (`ms-vscode-remote.remote-containers`).
2. Abra a pasta `bufalo-finance-app` no VS Code → _Dev Containers: Reopen in Container_.
   A primeira vez baixa a imagem e roda `npm ci` (alguns minutos).
3. No terminal do VS Code (já dentro do container): `npm start` e escaneie o QR com o Expo Go.

O QR aponta para o IP da sua máquina na rede local: antes de criar o container,
`.devcontainer/host-ip.sh` grava esse IP em `.devcontainer/.env`, e a porta 8081 é publicada
na rede. Trocou de rede? _Dev Containers: Rebuild Container_ atualiza o IP; ou use
`npx expo start --tunnel`. No GitHub Codespaces use sempre `--tunnel`.

Emulador Android e `maestro` ficam no host (precisam de KVM/USB); o container só serve o Metro.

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
| `node`/`npm` "não reconhecido"                         | Node ausente no host                        | use o dev container (seção 6)          |
| QR não conecta no aparelho                             | PC e celular em redes diferentes / firewall | use `npx expo start --tunnel`          |
| App não atualiza / erros estranhos                     | cache do Metro                              | `npx expo start -c`                    |
| "Project is incompatible with this version of Expo Go" | Expo Go desatualizado                       | atualize o Expo Go na Play Store       |
| Erro de tipos ao desenvolver                           | mudança recente no schema/forms             | rode `npx tsc --noEmit` para localizar |
| Mudou o schema e o app não reflete                     | migration não gerada                        | `npm run db:generate` e recarregue     |
