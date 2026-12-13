#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v bun >/dev/null 2>&1; then export PATH="$HOME/.bun/bin:$PATH"; fi
if ! command -v bun >/dev/null 2>&1; then
  echo "Falta Bun. Visita https://bun.com" >&2
  exit 1
fi

radio=true
for arg in "$@"; do
  case "$arg" in
    --help|-h|--version|-v|--doctor) exec bun --no-env-file --no-install index.ts "$@" ;;
    --demo|--helper|--helper=*) radio=false ;;
    --lang|--lang=es|--lang=en|--passive|--redact|es|en) ;;
    --*) exec bun --no-env-file --no-install index.ts "$@" ;;
  esac
done

if $radio && [[ $(uname -s) != Darwin ]]; then
  exec bun --no-env-file --no-install index.ts "$@"
fi
if [[ ! -f node_modules/@opentui/core/package.json || bun.lock -nt node_modules/.rapaz-installed ]]; then
  if $radio; then ./install.sh; else ./install.sh --demo; fi
fi
bin=helper/.build/release/rapaz-helper
if $radio; then
  for source in helper/Package.swift helper/Sources/*/* helper/Info.plist; do
    if [[ ! -x "$bin" || "$source" -nt "$bin" ]]; then
      swift build --package-path helper -c release
      break
    fi
  done
fi
exec bun --no-env-file --no-install index.ts "$@"
