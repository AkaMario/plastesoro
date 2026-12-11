#!/usr/bin/env bash
# Instala y valida un módulo del monorepo: lint, typecheck, test y build (solo los scripts que existan).
# Si el módulo usa @plastesoro/contracts, primero compila backend/packages/contracts.
# Uso: bash scripts/ci-validar-modulo.sh <ruta-del-modulo>
set -euo pipefail

dir="$1"
CONTRACTS="backend/packages/contracts"

instalar() {
  if [ -f "$1/package-lock.json" ]; then
    npm --prefix "$1" ci --no-audit --no-fund
  else
    npm --prefix "$1" install --no-audit --no-fund
  fi
}

if [ "$dir" != "$CONTRACTS" ] && [ -f "$CONTRACTS/package.json" ] && grep -q '"@plastesoro/contracts"' "$dir/package.json"; then
  echo "=== Compilando $CONTRACTS (dependencia de $dir) ==="
  instalar "$CONTRACTS"
  npm --prefix "$CONTRACTS" run build
fi

echo "=== Validando $dir ==="
instalar "$dir"
npm --prefix "$dir" run --if-present migrate
npm --prefix "$dir" run --if-present lint
npm --prefix "$dir" run --if-present typecheck
npm --prefix "$dir" run --if-present test
npm --prefix "$dir" run --if-present build
