import { accessSync, constants, statSync } from "node:fs"
import { resolve } from "node:path"
import type { Lang } from "./i18n"
import { VERSION } from "./version"

export interface Args {
  passive: boolean
  demo: boolean
  redact: boolean
  lang?: Lang
  helper?: string
  action?: "help" | "version" | "doctor"
}

export function parseArgs(argv: string[]): Args {
  const args: Args = { demo: false, redact: false, passive: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === "--demo") args.demo = true
    else if (a === "--passive") args.passive = true
    else if (a === "--redact") args.redact = true
    else if (a === "--help" || a === "-h") args.action = "help"
    else if (a === "--version" || a === "-v") args.action = "version"
    else if (a === "--doctor") args.action = "doctor"
    else if (a === "--lang" || a.startsWith("--lang=")) {
      const lang = a === "--lang" ? argv[++i] : a.slice(7)
      if (lang !== "es" && lang !== "en") throw new Error("--lang es|en")
      args.lang = lang
    } else if (a === "--helper" || a.startsWith("--helper=")) {
      const path = a === "--helper" ? argv[++i] : a.slice(9)
      if (!path || path.startsWith("-") || /\p{Cc}/u.test(path))
        throw new Error("--helper ./rapaz-helper")
      args.helper = resolve(path)
    } else throw new Error("--help")
  }
  if (args.demo && args.helper) throw new Error("--demo / --helper")
  if (args.passive && args.helper) throw new Error("--passive / --helper")
  return args
}

export function help(lang: Lang): string {
  const es = lang === "es"
  return [
    "Bluetooth Rapaz v" + VERSION,
    "./start.sh [--demo] [--lang es|en] [--redact] [--passive]",
    "",
    "  --demo         " + (es ? "Probar sin Bluetooth ni Swift" : "Try without Bluetooth or Swift"),
    "  --passive      " +
      (es
        ? "Seguir anuncios BLE sin abrir conexiones"
        : "Use BLE advertisements without connecting"),
    "  --redact       " +
      (es
        ? "Ocultar nombres e identificadores esta sesión"
        : "Hide names and IDs for this session"),
    "  --lang es|en   " + (es ? "Idioma inicial" : "Initial language"),
    "  --doctor       " +
      (es
        ? "Comprobar requisitos sin usar la radio"
        : "Check prerequisites without using the radio"),
    "  --helper PATH  " +
      (es ? "Ejecutar un binario local de confianza" : "Run a trusted local executable"),
    "  -v, --version  " + (es ? "Versión" : "Version"),
    "  -h, --help     " + (es ? "Ayuda" : "Help"),
  ].join("\n")
}

export function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}
