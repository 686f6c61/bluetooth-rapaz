#!/usr/bin/env bash
#
# Bluetooth Rapaz — arranque.
# Compila el helper si falta y lanza la app. Cualquier argumento se le
# pasa tal cual (p. ej. ./start.sh --demo o ./start.sh --lang en).

set -euo pipefail
cd "$(dirname "$0")"

# Bun puede vivir en ~/.bun/bin sin estar en el PATH del shell
if ! command -v bun >/dev/null 2>&1; then
  [ -x "$HOME/.bun/bin/bun" ] && export PATH="$HOME/.bun/bin:$PATH"
fi
if ! command -v bun >/dev/null 2>&1; then
  echo "Falta Bun. Ejecuta primero:  ./install.sh" >&2
  exit 1
fi

[ -d node_modules ] || bun install

if [ ! -x helper/.build/release/rapaz-helper ]; then
  echo "Compilando el helper (primera vez)…"
  (cd helper && swift build -c release)
fi

exec bun start "$@"
