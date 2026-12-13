#!/usr/bin/env bash
# Instalación reproducible. No descarga ni ejecuta instaladores de terceros.
set -euo pipefail
cd "$(dirname "$0")"

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --demo ) ]]; then
  echo "Uso: ./install.sh [--demo]" >&2
  exit 2
fi
if ! command -v bun >/dev/null 2>&1; then export PATH="$HOME/.bun/bin:$PATH"; fi
if ! command -v bun >/dev/null 2>&1 || ! bun --no-env-file -e 'process.exit(Bun.semver.satisfies(Bun.version, require("./package.json").engines.bun) ? 0 : 1)'; then
  echo "Instala Bun 1.4.0 o posterior desde https://bun.com y vuelve a ejecutar este comando." >&2
  exit 1
fi

if [[ ${1:-} != --demo ]]; then
  if [[ $(uname -s) != Darwin ]] || (( $(/usr/bin/sw_vers -productVersion | cut -d. -f1) < 13 )); then
    echo "La radio requiere macOS 13 o posterior. Para probar sin radio, ejecuta ./install.sh --demo" >&2
    exit 1
  fi
  if ! xcrun --find swift >/dev/null 2>&1; then
    echo "Instala las herramientas de Apple con xcode-select --install y vuelve a intentarlo." >&2
    exit 1
  fi
fi

bun install --frozen-lockfile --ignore-scripts
touch node_modules/.rapaz-installed
if [[ ${1:-} == --demo ]]; then
  echo "Demo lista. Ejecuta ./start.sh --demo"
else
  swift build --package-path helper -c release
  echo "Bluetooth Rapaz listo. Ejecuta ./start.sh"
fi
