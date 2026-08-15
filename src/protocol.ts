/**
 * Protocolo NDJSON entre la UI (este proceso) y el helper Swift
 * (o el simulador de demo). Una línea JSON por evento/comando.
 */

export type BluetoothState =
  | "unknown"
  | "resetting"
  | "unsupported"
  | "unauthorized"
  | "poweredOff"
  | "poweredOn"

/** De dónde viene una lectura de RSSI, de mejor a peor calidad. */
export type RssiSource = "link" | "advert" | "classic"

export interface DeviceInfo {
  /** UUID de CoreBluetooth, o "classic:<direccion-publica>". */
  id: string
  name: string | null
  kind: string
  rssi: number | null
  /** Media móvil exponencial del RSSI (para ordenar la lista). */
  smoothed: number | null
  peak: number | null
  source: RssiSource
  lastSeen: number
  address: string | null
  connected: boolean
  /** Viene de system_profiler (emparejado), no de un anuncio BLE. */
  isClassic: boolean
}

export type LinkState = "live" | "classic" | "down"

/** Eventos helper → UI. */
export type HelperEvent =
  | { type: "state"; bluetooth: BluetoothState }
  | { type: "device"; device: DeviceInfo }
  | { type: "devicegone"; id: string }
  | { type: "target"; id: string | null; name: string | null }
  | { type: "reading"; rssi: number; source: RssiSource; at: number }
  | { type: "link"; state: LinkState }
  | { type: "sound"; on: boolean }
  | { type: "error"; message: string }
  | { type: "log"; message: string }

/** Comandos UI → helper. */
export type HelperCommand =
  | { cmd: "track"; id?: string; name?: string }
  | { cmd: "release" }
  | { cmd: "sound"; on: boolean }

/** Algo que alimenta el store con eventos y acepta comandos. */
export interface Feeder {
  start(): void
  send(cmd: HelperCommand): void
  stop(): void
}
