/**
 * Lógica de señal: mediana para el valor mostrado (un spike reflejado
 * no mueve el número), EMA para ordenar la lista, y tendencia
 * comparando ventanas.
 */

import type { RssiSource } from "./protocol"

export interface Reading {
  rssi: number
  at: number
  source: RssiSource
}

/** Ventana de la que sale el valor mostrado. */
export const LIVE_WINDOW = 4
/** Ventana total para la tendencia (los 4s recientes vs los 8s previos). */
const TREND_WINDOW = 12
/** Umbral de dB para declarar que te acercas/alejas. */
const TREND_THRESHOLD = 3
/** Historial máximo de lecturas del objetivo. */
export const HISTORY_WINDOW = 600
/** Un dispositivo desaparece de la lista tras este tiempo sin anuncios. */
export const DEVICE_TTL = 20
/** Una lectura más reciente que esto se considera "fresca". */
export const FRESH_AFTER = 10

/** Bandas de proximidad: suelo de dBm → clave i18n. */
export const BANDS: { floor: number; key: string }[] = [
  { floor: -45, key: "band.armsReach" },
  { floor: -60, key: "band.sameTable" },
  { floor: -72, key: "band.sameRoom" },
  { floor: -85, key: "band.far" },
  { floor: Number.NEGATIVE_INFINITY, key: "band.veryFar" },
]

export function bandIndex(rssi: number): number {
  const i = BANDS.findIndex(b => rssi >= b.floor)
  return i === -1 ? BANDS.length - 1 : i
}

/** Fracción del tramo útil −100..−30 dBm, acotada a 0..1. */
export function fraction(rssi: number): number {
  return (clamp(rssi, -100, -30) + 100) / 70
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

export function ema(prev: number | null, rssi: number, alpha = 0.3): number {
  return prev === null ? rssi : prev * (1 - alpha) + rssi * alpha
}

export function readingsSince(readings: Reading[], seconds: number, now: number): Reading[] {
  const cutoff = now - seconds
  const out: Reading[] = []
  for (let i = readings.length - 1; i >= 0; i--) {
    if (readings[i]!.at < cutoff) break
    out.unshift(readings[i]!)
  }
  return out
}

/** Valor a mostrar: mediana de la ventana viva, o la última lectura. */
export function liveRssi(readings: Reading[], now: number): number | null {
  const recent = readingsSince(readings, LIVE_WINDOW, now)
  const med = median(recent.map(r => r.rssi))
  return med ?? (readings.length > 0 ? readings[readings.length - 1]!.rssi : null)
}

export function isFresh(readings: Reading[], now: number): boolean {
  const last = readings[readings.length - 1]
  return last !== undefined && now - last.at < FRESH_AFTER
}

export type Trend = "warmer" | "colder" | "steady" | "unknown"

/** Compara la mediana de los últimos 4s con la de los 8s anteriores. */
export function trendOf(readings: Reading[], now: number): Trend {
  const near = readingsSince(readings, LIVE_WINDOW, now)
  const window = readingsSince(readings, TREND_WINDOW, now)
  const priorCount = window.length - near.length
  if (near.length < 2 || priorCount < 2) return "unknown"
  const prior = window.slice(0, priorCount)
  const a = median(near.map(r => r.rssi))
  const b = median(prior.map(r => r.rssi))
  if (a === null || b === null) return "unknown"
  if (a - b > TREND_THRESHOLD) return "warmer"
  if (a - b < -TREND_THRESHOLD) return "colder"
  return "steady"
}

const SPARK_LEVELS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"]

/** Chispa de las últimas N lecturas, una columna por lectura. */
export function sparkline(readings: Reading[], maxPoints: number): string {
  const tail = readings.slice(-maxPoints)
  if (tail.length === 0) return ""
  return tail
    .map(r => SPARK_LEVELS[Math.round(fraction(r.rssi) * (SPARK_LEVELS.length - 1))])
    .join("")
}

/** Barra de señal: caracteres llenos y vacíos (el color lo pone quien la pinta). */
export function bar(rssi: number, width: number): { filled: number; empty: number } {
  const filled = Math.round(fraction(rssi) * width)
  return { filled, empty: Math.max(0, width - filled) }
}
