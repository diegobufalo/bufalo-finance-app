#!/bin/sh
# Roda no host antes de criar o container. Descobre o IP da máquina na rede local (o que o
# celular enxerga) e o entrega ao Expo pelo arquivo .env. Sem rede, o Metro cai no padrão.
dir=$(dirname "$0")
ip=$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')
[ -z "$ip" ] && ip=$(ipconfig getifaddr en0 2>/dev/null)
if [ -n "$ip" ]; then
  echo "REACT_NATIVE_PACKAGER_HOSTNAME=$ip" > "$dir/.env"
else
  : > "$dir/.env"
fi
