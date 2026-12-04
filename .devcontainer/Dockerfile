# Node 24 com o usuário não-root `node` (uid 1000, com sudo) e git.
# Sem Android SDK: builds nativos vão para o EAS. Aqui rodam install, testes, lint, bundle e
# o Metro, que é onde mora o risco de pacote malicioso.
FROM mcr.microsoft.com/devcontainers/typescript-node:24-bookworm

ENV EXPO_NO_TELEMETRY=1 \
    # Pacotes não rodam scripts de instalação e versões com menos de 7 dias não são resolvidas.
    NPM_CONFIG_IGNORE_SCRIPTS=true \
    NPM_CONFIG_MIN_RELEASE_AGE=7

# min-release-age exige npm 11.10 ou mais novo.
RUN npm --version | awk -F. '{ exit !($1 > 11 || ($1 == 11 && $2 >= 10)) }' \
    || (echo "npm $(npm --version) não suporta min-release-age" && exit 1)
