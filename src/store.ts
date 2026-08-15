/**
 * Estado de la app: radio, dispositivos descubiertos, objetivo de caza
 * y sus lecturas. Aplica eventos del feeder y emite "change" para que
 * la UI se repinte, y "cmd" para que index.ts los reenvíe al feeder.
 */

import { EventEmitter } from "events"
import type {
  BluetoothState,
  DeviceInfo,
  HelperCommand,
  HelperEvent,
  LinkState,
  RssiSource,
} from "./protocol"
import { nameKey } from "./config"
import { DEVICE_TTL, HISTORY_WINDOW, ema, readingsSince, type Reading } from "./signal"

export interface Hunt {
  targetId: string | null
  targetName: string | null
  startedAt: number
  readings: Reading[]
  link: LinkState
}

/** Funde dos vistas del mismo aparato (BLE + clásico): se queda con
 * la señal más fuerte como primaria y el uuid BLE para poder cazar GATT. */
function mergeNamed(a: DeviceInfo, b: DeviceInfo): DeviceInfo {
  const strength = (d: DeviceInfo) => d.smoothed ?? d.rssi ?? -999
  const primary = strength(a) >= strength(b) ? a : b
  const other = primary === a ? b : a
  return {
    ...primary,
    id: primary.isClassic && !other.isClassic ? other.id : primary.id,
    address: primary.address ?? other.address,
    connected: primary.connected || other.connected,
    isClassic: primary.isClassic && other.isClassic,
    peak: Math.max(a.peak ?? -999, b.peak ?? -999),
    lastSeen: Math.max(a.lastSeen, b.lastSeen),
    kind: primary.kind && primary.kind !== "unknown" ? primary.kind : other.kind,
  }
}

export class Store extends EventEmitter {
  bluetooth: BluetoothState = "unknown"
  devices = new Map<string, DeviceInfo>()
  hunt: Hunt = {
    targetId: null,
    targetName: null,
    startedAt: 0,
    readings: [],
    link: "down",
  }
  soundOn = false
  demo = false
  lastError: string | null = null
  /** Índice seleccionado en la lista (lo maneja la UI). */
  selected = 0

  private pruneTimer: ReturnType<typeof setInterval> | null = null

  start(): void {
    this.pruneTimer = setInterval(() => this.prune(Date.now() / 1000), 1000)
  }

  stop(): void {
    if (this.pruneTimer) clearInterval(this.pruneTimer)
    this.pruneTimer = null
  }

  applyEvent(ev: HelperEvent): void {
    switch (ev.type) {
      case "state":
        this.bluetooth = ev.bluetooth
        break
      case "device": {
        const known = this.devices.get(ev.device.id)
        if (known && known.name && !ev.device.name) {
          // El nombre solo llega en algunos anuncios: conserva el visto.
          ev.device = { ...ev.device, name: known.name }
        }
        this.devices.set(ev.device.id, ev.device)
        break
      }
      case "devicegone":
        this.devices.delete(ev.id)
        break
      case "target":
        this.hunt.targetId = ev.id
        this.hunt.targetName = ev.name
        this.hunt.readings = []
        this.hunt.link = "down"
        this.hunt.startedAt = Date.now() / 1000
        break
      case "reading": {
        const r: Reading = { rssi: ev.rssi, at: ev.at, source: ev.source }
        this.hunt.readings.push(r)
        const cutoff = ev.at - HISTORY_WINDOW
        while (this.hunt.readings.length > 0 && this.hunt.readings[0]!.at < cutoff) {
          this.hunt.readings.shift()
        }
        break
      }
      case "link":
        this.hunt.link = ev.state
        break
      case "sound":
        this.soundOn = ev.on
        break
      case "error":
        this.lastError = ev.message
        break
      case "log":
        // solo para depurar; la UI no lo muestra de momento
        break
    }
    this.emit("change")
  }

  get hunting(): boolean {
    return this.hunt.targetId !== null
  }

  /** El objetivo tal y como figura en la lista de dispositivos. */
  targetDevice(): DeviceInfo | null {
    return this.hunt.targetId ? (this.devices.get(this.hunt.targetId) ?? null) : null
  }

  /** Lista ordenada por señal. El mismo aparato puede llegar por BLE y
   * por clásico (incluso con espacios distintos en el nombre): si la
   * clave normalizada coincide, se funden en una sola fila. */
  sortedDevices(): DeviceInfo[] {
    const groups = new Map<string, DeviceInfo>()
    const anon: DeviceInfo[] = []
    for (const d of this.devices.values()) {
      const key = d.name ? nameKey(d.name) : null
      if (!key) {
        anon.push(d)
        continue
      }
      const acc = groups.get(key)
      groups.set(key, acc ? mergeNamed(acc, d) : { ...d })
    }
    return [...groups.values(), ...anon].sort(
      (a, b) => (b.smoothed ?? -999) - (a.smoothed ?? -999),
    )
  }

  startHunt(device: DeviceInfo): void {
    this.selected = 0
    this.emit("cmd", {
      cmd: "track",
      id: device.id,
      name: device.name ?? undefined,
    } satisfies HelperCommand)
  }

  stopHunt(): void {
    this.emit("cmd", { cmd: "release" } satisfies HelperCommand)
    this.hunt = {
      targetId: null,
      targetName: null,
      startedAt: 0,
      readings: [],
      link: "down",
    }
  }

  toggleSound(): void {
    this.soundOn = !this.soundOn
    this.emit("cmd", { cmd: "sound", on: this.soundOn } satisfies HelperCommand)
  }

  /** Registra una lectura que llega de una fuente que no es el feeder
   * (no se usa hoy, pero mantiene la EMA de la lista coherente). */
  noteReading(id: string, rssi: number, source: RssiSource): void {
    const d = this.devices.get(id)
    if (!d) return
    d.rssi = rssi
    d.smoothed = ema(d.smoothed, rssi)
    d.lastSeen = Date.now() / 1000
    if (d.peak === null || rssi > d.peak) d.peak = rssi
    d.source = source
  }

  private prune(now: number): void {
    let changed = false
    for (const [id, d] of this.devices) {
      // Los emparejados clásicos se quedan aunque no den señal.
      if (!d.isClassic && now - d.lastSeen > DEVICE_TTL) {
        this.devices.delete(id)
        changed = true
      }
    }
    const readings = this.hunt.readings
    while (readings.length > 0 && now - readings[0]!.at > HISTORY_WINDOW) {
      readings.shift()
      changed = true
    }
    // Ventana que ya no debería tener nada (defensivo, barato).
    readingsSince(readings, HISTORY_WINDOW + 1, now)
    if (changed) this.emit("change")
  }
}
