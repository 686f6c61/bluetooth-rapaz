/**
 * Temas visuales de Bluetooth Rapaz. El objeto `colors` se muta al
 * cambiar de tema: como las vistas leen los colores al componer cada
 * repintado, el cambio es instantáneo sin reconstruir nada.
 *
 * rapaz  — oscuro con cian (el original)
 * aurora — oscuro con verdes y violetas
 * alba   — claro, para salas luminosas o de día
 * mono   — blanco y negro de alto contraste; la cercanía es brillo
 */

export interface Theme {
  bg: string | null
  panel: string
  /** Fondo de la fila seleccionada en la lista. */
  selBg: string
  /** Fondo de la marca de cabecera y de los chips de tecla. */
  chipBg: string
  text: string
  dim: string
  faint: string
  rule: string
  accent: string
  accent2: string
  good: string
  warn: string
  hot: string
  bad: string
  cursor: string
  /** Color por banda de proximidad (más cerca = índice bajo). */
  bands: readonly [string, string, string, string, string]
}

const RAPAZ: Theme = {
  bg: "#0d1117",
  panel: "#161b22",
  selBg: "#1b2a41",
  chipBg: "#1f2937",
  text: "#e6edf3",
  dim: "#9aa4b2",
  faint: "#7d8590",
  rule: "#30363d",
  accent: "#39c5cf",
  accent2: "#bc8cff",
  good: "#3fb950",
  warn: "#d29922",
  hot: "#db6d28",
  bad: "#f85149",
  cursor: "#58a6ff",
  bands: ["#3fb950", "#3fb950", "#d29922", "#db6d28", "#f85149"],
}

export const THEMES: Record<string, Theme> = {
  rapaz: RAPAZ,
  aurora: {
    bg: "#0a0e1a",
    panel: "#111726",
    selBg: "#16233a",
    chipBg: "#182036",
    text: "#cdd9f5",
    dim: "#9aa4b8",
    faint: "#7c8496",
    rule: "#232d45",
    accent: "#7ee787",
    accent2: "#d2a8ff",
    good: "#3fb950",
    warn: "#e3b341",
    hot: "#f0883e",
    bad: "#ff7b72",
    cursor: "#79c0ff",
    bands: ["#3fb950", "#56d364", "#e3b341", "#f0883e", "#ff7b72"],
  },
  alba: {
    bg: "#fafbfc",
    panel: "#eef1f4",
    selBg: "#dce7f5",
    chipBg: "#e2e8f0",
    text: "#1f2328",
    dim: "#4f5964",
    faint: "#6e7882",
    rule: "#d0d7de",
    accent: "#0969da",
    accent2: "#8250df",
    good: "#1a7f37",
    warn: "#9a6700",
    hot: "#bc4c00",
    bad: "#cf222e",
    cursor: "#0969da",
    bands: ["#1a7f37", "#2da44e", "#9a6700", "#bc4c00", "#cf222e"],
  },
  mono: {
    bg: "#000000",
    panel: "#101010",
    selBg: "#262626",
    chipBg: "#1a1a1a",
    text: "#ffffff",
    dim: "#b8b8b8",
    faint: "#8f8f8f",
    rule: "#444444",
    accent: "#ffffff",
    accent2: "#d0d0d0",
    good: "#ffffff",
    warn: "#c8c8c8",
    hot: "#989898",
    bad: "#707070",
    cursor: "#ffffff",
    // en mono, la cercanía se lee como brillo: blanco = a la mano
    bands: ["#ffffff", "#dddddd", "#bbbbbb", "#999999", "#777777"],
  },
}

export const THEME_NAMES = Object.keys(THEMES)

/** Colores activos; mutados por applyTheme(). */
export const colors: Theme = { ...RAPAZ }

/** Colores por banda activos (índice de signal.BANDS). */
export const bandColors: string[] = [...RAPAZ.bands]

export function bandColor(band: number): string {
  return bandColors[band] ?? colors.dim
}

/** Cambia el tema mutando los objetos de colores compartidos. */
export function applyTheme(name: string): string {
  const theme = Object.hasOwn(THEMES, name) ? THEMES[name]! : RAPAZ
  const { bands, ...rest } = theme
  Object.assign(colors, rest)
  bandColors.splice(0, bandColors.length, ...bands)
  return Object.hasOwn(THEMES, name) ? name : "rapaz"
}
