/**
 * El guía: convierte la señal en instrucciones. Una antena no da
 * rumbo, pero el movimiento sí: caminas despacio y la tendencia dice
 * si aciertas; las bandas de dBm dicen la fase de la búsqueda.
 *
 *   explorar  (−85 y más lejos)  gira y camina; sigue la tendencia
 *   afinar    (−60 a −85)        pasos cortos en la zona
 *   a la mano (−45 a −60)        está prácticamente aquí
 *   encontrado (≥ −45)           celebración
 *   perdido   (señal vieja)      vuelve sobre tus pasos
 */

import { isFresh, liveRssi, trendOf, type Reading, type Trend } from "./signal"

export type CoachState =
  | "idle"
  | "warmer"
  | "colder"
  | "steady"
  | "honeWarmer"
  | "honeColder"
  | "honeSteady"
  | "found"
  | "lost"

export type CoachColor = "good" | "bad" | "warn" | "dim" | "accent"

export interface CoachAdvice {
  state: CoachState
  /** Clave i18n del mensaje principal. */
  messageKey: string
  /** Clave i18n de la sublínea (contexto: metros, celebración…). */
  subKey?: string
  color: CoachColor
  params?: Record<string, string | number>
}

/** Metrología burda por banda — orientativa, como todo con RSSI. */
const METERS_KEYS = [
  "coach.meters.b0",
  "coach.meters.b1",
  "coach.meters.b2",
  "coach.meters.b3",
  "coach.meters.b4",
]

function bandOf(rssi: number): number {
  if (rssi >= -45) return 0
  if (rssi >= -60) return 1
  if (rssi >= -72) return 2
  if (rssi >= -85) return 3
  return 4
}

/** Consejo actual para la caza, a partir de las lecturas vivas. */
export function coach(readings: Reading[], now: number, targetName?: string): CoachAdvice {
  if (!isFresh(readings, now)) {
    return {
      state: "lost",
      messageKey: "coach.lost",
      subKey: "coach.lost.sub",
      color: "bad",
    }
  }

  const live = liveRssi(readings, now)!
  const band = bandOf(live)
  const meters = METERS_KEYS[band]!

  // a la mano: se acabó la caza, empieza la rebusca
  if (live >= -45) {
    return {
      state: "found",
      messageKey: "coach.found",
      subKey: "coach.found.sub",
      color: "good",
      params: { name: targetName ?? "" },
    }
  }

  const trend: Trend = trendOf(readings, now)

  // zona de afinado: misma mesa, ya no hace falta caminar largo
  if (band <= 1) {
    switch (trend) {
      case "warmer":
        return { state: "honeWarmer", messageKey: "coach.hone.warmer", subKey: meters, color: "good" }
      case "colder":
        return { state: "honeColder", messageKey: "coach.hone.colder", subKey: meters, color: "warn" }
      case "steady":
        return { state: "honeSteady", messageKey: "coach.hone.steady", subKey: meters, color: "accent" }
      default:
        return { state: "idle", messageKey: "coach.idle", subKey: meters, color: "dim" }
    }
  }

  // exploración: la tendencia manda
  switch (trend) {
    case "warmer":
      return { state: "warmer", messageKey: "coach.approach.warmer", subKey: meters, color: "good" }
    case "colder":
      return { state: "colder", messageKey: "coach.approach.colder", subKey: meters, color: "bad" }
    case "steady":
      return { state: "steady", messageKey: "coach.approach.steady", subKey: meters, color: "accent" }
    default:
      return { state: "idle", messageKey: "coach.idle", subKey: meters, color: "dim" }
  }
}
