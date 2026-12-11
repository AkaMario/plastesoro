#!/usr/bin/env bash
# Construye la imagen Docker de un módulo, la arranca y comprueba que:
#   1) responde /health (lo mismo que mira Render antes de pasarle tráfico);
#   2) se apaga ordenadamente con SIGTERM (lo que hace Render con el contenedor viejo).
# Uso: bash scripts/ci-contenedor.sh <ruta-del-modulo>   (ej. services/api)
# Variables opcionales: DATABASE_URL, GIT_COMMIT.
set -euo pipefail

dir="$1"
IMG="plastesoro-ci:$(basename "$dir")"
NOMBRE="ci-$(basename "$dir")"
PUERTO=3000

if [ ! -f "$dir/Dockerfile" ]; then
  echo "$dir no tiene Dockerfile: se omite la prueba de contenedor."
  exit 0
fi

echo "=== Construyendo imagen de $dir ==="
docker build -t "$IMG" "$dir"

echo "=== Arrancando contenedor ==="
docker rm -f "$NOMBRE" >/dev/null 2>&1 || true
docker run -d --name "$NOMBRE" --network host \
  -e PORT="$PUERTO" \
  -e DATABASE_URL="${DATABASE_URL:-}" \
  -e GIT_COMMIT="${GIT_COMMIT:-ci}" \
  "$IMG" >/dev/null

ok=""
for _ in $(seq 1 30); do
  if RESP="$(curl -fsS --max-time 3 "http://127.0.0.1:$PUERTO/health")"; then ok=1; break; fi
  sleep 2
done
if [ -z "$ok" ]; then
  echo "::error::El contenedor de $dir no respondió /health en 60 s."
  docker logs "$NOMBRE" || true
  exit 1
fi
echo "Respuesta de /health: $RESP"

echo "=== Apagado ordenado (SIGTERM) ==="
docker stop -t 15 "$NOMBRE" >/dev/null
CODIGO="$(docker inspect -f '{{.State.ExitCode}}' "$NOMBRE")"
docker logs "$NOMBRE" | tail -5 || true
docker rm "$NOMBRE" >/dev/null
# 0 = salió solo; 143 = terminó por el SIGTERM que relanza Nest tras cerrar. 137 = lo mataron a la fuerza.
if [ "$CODIGO" != "0" ] && [ "$CODIGO" != "143" ]; then
  echo "::error::El contenedor no se apagó ordenadamente (código $CODIGO)."
  exit 1
fi
echo "Contenedor OK: arranca, responde /health y se apaga ordenadamente."
