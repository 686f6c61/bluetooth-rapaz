import { EventEmitter } from "node:events"
import type { BluetoothState, DeviceInfo, HelperCommand, HelperEvent, LinkState } from "./protocol"
import { DEVICE_TTL, HISTORY_WINDOW, type Reading } from "./signal"

export interface Hunt {
  targetId: string | null
  targetName: string | null
  startedAt: number
  readings: Reading[]
  link: LinkState
}

function emptyHunt(): Hunt {
  return { targetId: null, targetName: null, startedAt: 0, readings: [], link: "down" }
}

const MAX_DEVICES = 1024
const MAX_READINGS = 4096

export class Store extends EventEmitter {
  bluetooth: BluetoothState = "unknown"
  devices = new Map<string, DeviceInfo>()
  hunt: Hunt = emptyHunt()
  soundOn = false
  demo = false
  passive = false
  lastError: string | null = null
  private pendingId: string | null = null
  private numbers = new Map<string, number>()
  private nextNumber = 1
  private pruneTimer: ReturnType<typeof setInterval> | null = null

  start(): void {
    this.pruneTimer ??= setInterval(() => this.prune(Date.now() / 1000), 1000)
  }

  stop(): void {
    if (this.pruneTimer) clearInterval(this.pruneTimer)
    this.pruneTimer = null
  }

  applyEvent(ev: HelperEvent): void {
    switch (ev.type) {
      case "state":
        this.bluetooth = ev.bluetooth
        this.lastError = null
        if (ev.bluetooth !== "poweredOn") {
          this.devices.clear()
          this.numbers.clear()
          if (this.hunting) this.stopHunt()
        }
        break
      case "device": {
        if (this.bluetooth !== "poweredOn") return
        const d = ev.device
        const known = this.devices.get(d.id)
        if (!known && this.devices.size >= MAX_DEVICES) return
        if (!this.numbers.has(d.id)) this.numbers.set(d.id, this.nextNumber++)
        this.devices.set(d.id, { ...d, name: d.name || known?.name || null })
        break
      }
      case "devicegone":
        this.forget(ev.id)
        break
      case "target":
        // Solo una confirmación de la selección activa puede abrir el flujo de lecturas.
        if (!this.pendingId || (ev.id && ev.id !== this.pendingId)) return
        this.pendingId = null
        if (!ev.id) this.stopHunt()
        else this.hunt.targetName = ev.name ?? this.hunt.targetName
        break
      case "reading": {
        if (!this.hunting || this.pendingId) return
        const list = this.hunt.readings
        if (ev.at < (list.at(-1)?.at ?? 0)) return
        list.push({ rssi: ev.rssi, at: ev.at, source: ev.source })
        while (list.length > MAX_READINGS || list[0]!.at < ev.at - HISTORY_WINDOW) list.shift()
        break
      }
      case "link":
        if (this.hunting && !this.pendingId) this.hunt.link = ev.state
        break
      case "sound":
        this.soundOn = ev.on
        break
      case "error":
        this.lastError = ev.message
        break
      case "log":
        return
    }
    this.emit("change")
  }

  get hunting(): boolean {
    return this.hunt.targetId !== null
  }

  /** Etiqueta local por sesión. Nunca deriva del nombre, MAC o UUID. */
  label(id: string): string {
    return "#" + (this.numbers.get(id) ?? "?")
  }

  /** El mismo orden para pintar y navegar. Un nombre nunca identifica un aparato. */
  sortedDevices(showUnnamed = true): DeviceInfo[] {
    const strength = (d: DeviceInfo) => d.smoothed ?? d.rssi ?? -Infinity
    return Array.from(this.devices.values())
      .filter(d => showUnnamed || !!d.name)
      .sort((a, b) => Number(!!b.name) - Number(!!a.name) || strength(b) - strength(a))
  }

  startHunt(device: DeviceInfo): void {
    if (this.hunting || this.bluetooth !== "poweredOn" || !this.devices.has(device.id)) return
    this.pendingId = device.id
    this.hunt = {
      ...emptyHunt(),
      targetId: device.id,
      targetName: device.name,
      startedAt: Date.now() / 1000,
    }
    this.emit("cmd", { cmd: "track", id: device.id } satisfies HelperCommand)
  }

  stopHunt(): void {
    const old = this.hunt.targetId
    this.pendingId = null
    this.hunt = emptyHunt()
    if (old && !this.devices.has(old)) this.numbers.delete(old)
    this.emit("cmd", { cmd: "release" } satisfies HelperCommand)
  }

  toggleSound(): void {
    this.soundOn = !this.soundOn
    this.emit("cmd", { cmd: "sound", on: this.soundOn } satisfies HelperCommand)
  }

  private forget(id: string): void {
    this.devices.delete(id)
    if (id !== this.hunt.targetId) this.numbers.delete(id)
  }

  prune(now: number): void {
    for (const [id, d] of this.devices) {
      if (now - d.lastSeen > DEVICE_TTL) this.forget(id)
    }
    const readings = this.hunt.readings
    while (readings.length && now - readings[0]!.at > HISTORY_WINDOW) readings.shift()
  }
}
