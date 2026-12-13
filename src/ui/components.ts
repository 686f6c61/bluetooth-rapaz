/**
 * Piezas de texto con estilo que comparten las vistas: compositor de
 * trozos, reglas con título, chips, barras de señal y filas a dos extremos.
 *
 * El template `t` de OpenTUI solo acepta strings y chunks sueltos; para
 * anidar StyledTexts usamos st(), que aplana chunks en un solo texto.
 */

import {
  StyledText,
  bold as boldChunk,
  fg as fgChunk,
  isStyledText,
  parseColor,
  stringToStyledText,
} from "@opentui/core"
import type { TextChunk } from "@opentui/core"
import type { Reading } from "../signal"
import { bandIndex, bar, fraction } from "../signal"
import { bandColor, colors } from "./theme"

export type Part = StyledText | TextChunk | string | null | undefined | false

/** Compone un StyledText aplanando strings, chunks y otros StyledText. */
export function st(...parts: Part[]): StyledText {
  const chunks: TextChunk[] = []
  for (const p of parts) {
    if (p === null || p === undefined || p === false) continue
    if (typeof p === "string") {
      if (p.length > 0) chunks.push(...stringToStyledText(p).chunks)
    } else if (isStyledText(p)) {
      chunks.push(...p.chunks)
    } else {
      chunks.push(p)
    }
  }
  return new StyledText(chunks)
}

export const fg = fgChunk
export const bold = boldChunk

/** Pinta un fondo detrás de todo el texto (para la fila seleccionada). */
export function highlightBg(s: StyledText, bgColor: string): StyledText {
  const bgv = parseColor(bgColor)
  return new StyledText(s.chunks.map(c => ({ ...c, bg: bgv })))
}

/** Chip de estado: punto de color + etiqueta. */
export function dotChip(label: string, color: string): StyledText {
  return st(fgChunk(color)("●"), fgChunk(colors.dim)(" " + label + " "))
}

/** Barra horizontal de señal; el color sigue la banda de proximidad.
 * La última celda llena lleva la marca de punta (▌) para dar sensación
 * de nivel en movimiento, y el hueco son puntos discretos. */
export function signalBar(rssi: number, width: number): StyledText {
  const { filled } = bar(rssi, width)
  const color = bandColor(bandIndex(rssi))
  const body = "█".repeat(Math.max(0, filled - 1))
  const tip = filled > 0 ? "▌" : ""
  const empty = "·".repeat(Math.max(0, width - filled))
  return st(fgChunk(color)(body + tip), fgChunk(colors.rule)(empty))
}

const SPARK_LEVELS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"] as const

/** Chispa de las últimas lecturas; el color acompaña al glifo. */
export function spark(readings: Reading[], maxPoints: number): StyledText {
  const tail = readings.slice(-maxPoints)
  if (tail.length === 0) return st()
  const chunks: TextChunk[] = tail.map(r => {
    const f = fraction(r.rssi)
    const glyph = SPARK_LEVELS[Math.round(f * (SPARK_LEVELS.length - 1))] ?? "▁"
    const color = f >= 0.6 ? colors.good : f >= 0.35 ? colors.dim : colors.faint
    return fgChunk(color)(glyph)
  })
  return st(...chunks)
}

/** Regla horizontal con el título centrado sobre ella y texto a la
 * derecha: el clásico ── TÍTULO ────── detalle ── de las TUI cuidadas. */
export function rule(width: number, title?: string, titleColor?: string, right?: Part): StyledText {
  const tc = titleColor ?? colors.dim
  const leftPad = 2
  const titlePart = title ? ` ${title} ` : ""
  const tail =
    right && widthOf(right) + widthOf(titlePart) + 6 <= width ? st(" ", right, " ") : null
  return st(
    fgChunk(colors.rule)("─".repeat(leftPad)),
    fgChunk(tc)(titlePart),
    fgChunk(colors.rule)(
      "─".repeat(Math.max(0, width - leftPad - widthOf(titlePart) - widthOf(tail))),
    ),
    tail,
  )
}

/** Tecla de atajo con aspecto de botón: [j] con fondo de chip. */
export function keyChip(key: string): StyledText {
  return st(fgChunk(colors.rule)("["), fgChunk(colors.text)(key), fgChunk(colors.rule)("]"))
}

/** Fila de teclas: `⏎ cazar  ·  s sonido` con las teclas como chips. */
export function keyRow(pairs: [string, string][]): StyledText {
  const parts: Part[] = []
  for (const [k, label] of pairs) {
    if (parts.length > 0) parts.push(fgChunk(colors.rule)("   "))
    parts.push(keyChip(k), fgChunk(colors.dim)(" " + label))
  }
  return st(...parts)
}

/** Fila con texto a ambos extremos de una anchura total. */
export function rowLR(left: Part, right: Part, width: number): StyledText {
  const gap = Math.max(1, width - widthOf(left) - widthOf(right))
  return st(left, " ".repeat(gap), right)
}

export function widthOf(s: Part): number {
  if (s === null || s === undefined || s === false) return 0
  if (typeof s === "string") return Bun.stringWidth(s)
  if (isStyledText(s)) return s.chunks.reduce((n, c) => n + Bun.stringWidth(c.text ?? ""), 0)
  return Bun.stringWidth(s.text ?? "")
}

/** Recorta con elipsis para caber en una columna. */
export function ellipsize(s: string, max: number): string {
  if (max < 1) return ""
  if (widthOf(s) <= max) return s
  let out = ""
  for (const { segment } of segments.segment(s)) {
    if (widthOf(out + segment) >= max) break
    out += segment
  }
  return out + "…"
}

const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" })

export function pad(s: string, width: number): string {
  const part = ellipsize(s, width)
  return part + " ".repeat(Math.max(0, width - widthOf(part)))
}

export function padStart(s: string, width: number): string {
  const part = ellipsize(s, width)
  return " ".repeat(Math.max(0, width - widthOf(part))) + part
}

export type { StyledText, TextChunk }
