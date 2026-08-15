#!/usr/bin/env bash
#
# Bluetooth Rapaz — instalación completa.
# Instala Bun si falta, comprueba el compilador de Swift, descarga las
# dependencias y compila el helper de radio. Vuelve a ejecutarlo cuando
# quieras para reparar cualquier pieza.

set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\033[1;36m▸\033[0m %s\n' "$*"; }
ok()  { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
err() { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; }

# --- 1. Bun ---------------------------------------------------------------

if command -v bun >/dev/null 2>&1; then
  ok "Bun $(bun --version) ya está instalado"
else
  say "Instalando Bun…"
  curl -fsSL https://bun.sh/install | bash
  export PATH="$HOME/.bun/bin:$PATH"
  if command -v bun >/dev/null 2>&1; then
    ok "Bun $(bun --version) instalado"
  else
    err "No se pudo instalar Bun; hazlo a mano: https://bun.sh"
    exit 1
  fi
fi

# --- 2. Command Line Tools (compilador Swift del helper) -------------------

if xcode-select -p >/dev/null 2>&1; then
  ok "Command Line Tools de Xcode presentes"
else
  say "Falta el compilador Swift; abriendo el instalador de Apple…"
  xcode-select --install || true
  err "Cuando termine la instalación, vuelve a ejecutar ./install.sh"
  exit 1
fi

# --- 3. Dependencias de la UI ----------------------------------------------

say "Descargando dependencias…"
bun install
ok "Dependencias listas"

# --- 4. Helper (la radio) ---------------------------------------------------

say "Compilando el helper (CoreBluetooth, sin dependencias)…"
(cd helper && swift build -c release)
ok "Helper compilado"

echo
ok "Bluetooth Rapaz listo. Arranca con:  ./start.sh"
say "La primera vez, macOS pedirá permiso de Bluetooth: concédelo."
