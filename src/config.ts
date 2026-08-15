/**
 * Configuración persistente en ~/.config/bluetooth-rapaz/config.json.
 * Se edita desde la propia app con [o] (pantalla de opciones) y los
 * cambios se guardan al instante.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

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

export function loadConfig(): Config {
  try {
    const raw = JSON.parse(readFileSync(configPath(), "utf-8")) as Partial<Config>
    return { ...DEFAULTS, ...raw }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveConfig(config: Config): void {
  try {
    const dir = join(configPath(), "..")
    mkdirSync(dir, { recursive: true })
    writeFileSync(configPath(), JSON.stringify(config, null, 2) + "\n")
  } catch {
    // si no se puede escribir, la app sigue con la configuración en memoria
  }
}

/** Clave de comparación de nombres: minúsculas y espacios colapsados.
 * Apple emite el mismo nombre con espacio duro (U+00A0) por BLE y con
 * espacio normal por system_profiler: hay que unificarlos. */
export function nameKey(s: string): string {
  return s
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

/** Nombre de pantalla: el alias configurado, o el real si no hay. */
export function aliasName(config: Config, name: string | null): string | null {
  if (!name) return name
  const key = nameKey(name)
  for (const [k, v] of Object.entries(config.aliases)) {
    if (nameKey(k) === key) return v
  }
  return name
}
