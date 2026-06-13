# Node 24 (espelha o host) — imagem oficial de devcontainer da Microsoft,
# já com usuário NÃO-root `node` (com sudo) e ferramentas básicas (git etc.).
# Mantemos a imagem enxuta de propósito: sem Android SDK. Builds nativos vão
# para a nuvem (EAS) ou o host; aqui rodam install, typecheck, bundle e Metro —
# que é exatamente onde mora o risco de supply-chain.
FROM mcr.microsoft.com/devcontainers/typescript-node:1-24-bookworm

# Desliga telemetria do Expo dentro do container.
ENV EXPO_NO_TELEMETRY=1

# (Opcional) Camada extra de defesa: bloquear scripts de ciclo de vida
# (postinstall etc.) por padrão. Descomente se quiser o máximo de isolamento —
# pode exigir reabilitar scripts pontualmente para alguns pacotes nativos.
# RUN su node -c "npm config set ignore-scripts true"
