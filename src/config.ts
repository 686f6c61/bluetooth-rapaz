/**
 * Configuración persistente en ~/.config/bluetooth-rapaz/config.json.
 * Se edita desde la propia app con [o] (pantalla de opciones) y los
 * cambios se guardan al instante.
 */

import {
  chmodSync,
  constants,
  closeSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

import { THEME_NAMES } from "./ui/theme"
import { cleanText } from "./text"

export type LangSetting = "auto" | "es" | "en"

export interface Config {
  /** Idioma de la UI; "auto" sigue al entorno. */
  lang: LangSetting
  /** Estado inicial de los clics de proximidad al cazar. */
  sound: boolean
  /** Tema visual. */
  theme: string
  /** Mostrar filas de dispositivos sin nombre (solo UUID). */
  showUnnamed: boolean
  /** Enmascarar nombres, para grabar vídeo sin filtrar dispositivos. */
  redact: boolean
  /** Ritmo de repintado de la UI en ms. */
  tickMs: number
  /** Nombres de pantalla: clave = nombre real en minúsculas. */
  aliases: Record<string, string>
}

const DEFAULTS: Config = {
  lang: "auto",
  sound: false,
  theme: "rapaz",
  showUnnamed: true,
  redact: false,
  tickMs: 150,
  aliases: {},
}

export function configPath(): string {
  return join(homedir(), ".config", "bluetooth-rapaz", "config.json")
}

const MAX_BYTES = 64 * 1024

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function parseConfig(value: unknown): Config {
  const raw = isObject(value) ? value : {}
  const cfg: Config = { ...DEFAULTS, aliases: Object.create(null) }
  if (raw.lang === "en" || raw.lang === "es") cfg.lang = raw.lang
  if (typeof raw.theme === "string" && THEME_NAMES.includes(raw.theme)) cfg.theme = raw.theme
  for (const key of ["sound", "showUnnamed", "redact"] as const) {
    if (typeof raw[key] === "boolean") cfg[key] = raw[key]
  }
  if (typeof raw.tickMs === "number" && Number.isInteger(raw.tickMs)) {
    cfg.tickMs = Math.max(75, Math.min(1000, raw.tickMs))
  }
  if (isObject(raw.aliases)) {
    for (const [k, v] of Object.entries(raw.aliases)) {
      const key = nameKey(k)
      const alias = typeof v === "string" ? cleanText(v) : ""
      if (key && alias) cfg.aliases[key] = alias
    }
  }
  return cfg
}

export function loadConfig(path = configPath()): Config {
  try {
    if (!lstatSync(dirname(path)).isDirectory()) return parseConfig(null)
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const stat = fstatSync(fd)
      if (stat.isFile() && stat.size <= MAX_BYTES)
        return parseConfig(JSON.parse(readFileSync(fd, "utf8")))
    } finally {
      closeSync(fd)
    }
  } catch {
    // Primer inicio, archivo dañado o inaccesible.
  }
  return parseConfig(null)
}

/** Reemplazo atómico en el mismo directorio. Un fallo conserva el archivo anterior. */
export function saveConfig(config: Config, path = configPath()): boolean {
  const dir = dirname(path)
  const tmp = join(dir, ".config-" + crypto.randomUUID())
  let created = false
  try {
    const data = JSON.stringify(parseConfig(config), null, 2) + "\n"
    if (Buffer.byteLength(data) > MAX_BYTES) return false
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    if (!lstatSync(dir).isDirectory()) return false
    chmodSync(dir, 0o700)
    const fd = openSync(tmp, "wx", 0o600)
    created = true
    try {
      writeFileSync(fd, data)
    } finally {
      closeSync(fd)
    }
    renameSync(tmp, path)
    return true
  } catch {
    if (created) {
      try {
        unlinkSync(tmp)
      } catch {
        /* el temporal ya no existe */
      }
    }
    return false
  }
}

/** Clave de comparación de nombres: minúsculas y espacios colapsados.
 * Apple emite el mismo nombre con espacio duro (U+00A0) por BLE y con
 * espacio normal por system_profiler: hay que unificarlos. */
export function nameKey(s: string): string {
  return cleanText(s).toLowerCase()
}

/** Nombre de pantalla: el alias configurado, o el real si no hay. */
export function aliasName(config: Config, name: string | null): string | null {
  if (!name) return name
  const key = nameKey(name)
  return Object.hasOwn(config.aliases, key) ? config.aliases[key]! : name
}
