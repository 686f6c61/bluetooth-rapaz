/**
 * Simulador para --demo: mismos eventos que el helper Swift, pero con
 * radio falsa. Sirve para desarrollar y probar la UI sin Bluetooth.
 * El sonido sí es real (afplay), con la misma cadencia que el helper.
 */

import type { DeviceInfo, Feeder, HelperCommand, HelperEvent, RssiSource } from "./protocol"
import { existsSync } from "node:fs"
import { clamp, ema, liveRssi } from "./signal"

interface FakeDevice {
  info: DeviceInfo
  /** Señal base sobre la que deambula. */
  base: number
  /** Deriva lenta (seno) para que la tendencia cambie con el tiempo. */
  drift: number
  driftPeriod: number
  phase: number
  lastEmit: number
  lastEmittedSmoothed: number | null
}

const TINK = "/System/Library/Sounds/Tink.aiff"

export function createDemoFeeder(onEvent: (ev: HelperEvent) => void, passive = false): Feeder {
  const now = () => Date.now() / 1000

  const mk = (
    id: string,
    name: string,
    kind: string,
    base: number,
    extra?: Partial<DeviceInfo>,
  ): FakeDevice => ({
    info: {
      id,
      name,
      kind,
      rssi: base,
      smoothed: base,
      peak: base,
      source: "advert",
      lastSeen: now(),
      address: null,
      connected: false,
      isClassic: false,
      ...extra,
    },
    base,
    drift: 6,
    driftPeriod: 45 + Math.random() * 60,
    phase: Math.random() * Math.PI * 2,
    lastEmit: 0,
    lastEmittedSmoothed: null,
  })

  const fakes: FakeDevice[] = [
    mk("11111111-2222-3333-4444-555555555555", "iPhone de viaje", "Teléfono", -62),
    mk("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "AirPods Pro de viaje", "Auriculares", -55),
    mk("12345678-1234-5678-1234-567812345678", "Galaxy Watch 6", "Reloj", -74),
    mk("abcdef01-2345-6789-abcd-ef0123456789", "Mi Band 8", "Pulsera", -86),
    mk("classic:AA:BB:CC:DD:EE:FF", "Magic Keyboard", "Teclado (emparejado)", -52, {
      isClassic: true,
      connected: true,
      address: "AA:BB:CC:DD:EE:FF",
      source: "classic",
    }),
  ]

  let trackedId: string | null = null
  let trackingSince = 0
  let soundOn = false
  let clickTimer: ReturnType<typeof setTimeout> | undefined
  let linkTimer: ReturnType<typeof setTimeout> | undefined
  let latest: number | null = null
  const canPlay = process.platform === "darwin" && existsSync("/usr/bin/afplay") && existsSync(TINK)
  let intervals: ReturnType<typeof setInterval>[] = []
  let stopped = false

  const emit = (ev: HelperEvent) => {
    if (!stopped) onEvent(ev)
  }

  const walk = (d: FakeDevice, t: number): void => {
    const d1 = d.info.isClassic
      ? 0
      : d.drift * Math.sin((t / d.driftPeriod) * Math.PI * 2 + d.phase)
    // El objetivo "se mueve por casa" más rápido, para ver la flecha trabajar.
    const targetBoost = trackedId === d.info.id ? 1.6 : 1
    const target = clamp(d.base + d1 * targetBoost, -95, -42)
    const noise = (Math.random() - 0.5) * 4
    const rssi = Math.round(clamp(target + noise, -100, -35))
    const prev = d.info.smoothed
    d.info.rssi = rssi
    d.info.smoothed = ema(prev, rssi)
    if (d.info.peak === null || rssi > d.info.peak) d.info.peak = rssi
    d.info.lastSeen = now()
    if (!d.info.isClassic)
      d.info.source = trackedId === d.info.id && trackingSince > 0 ? "link" : "advert"
  }

  const maybeEmitDevice = (d: FakeDevice, t: number, force = false): void => {
    const s = d.info.smoothed ?? d.info.rssi ?? d.base
    const moved = d.lastEmittedSmoothed === null || Math.abs(s - d.lastEmittedSmoothed) >= 0.8
    if (force || moved || t - d.lastEmit > 2.5) {
      d.lastEmit = t
      d.lastEmittedSmoothed = s
      emit({ type: "device", device: { ...d.info, smoothed: Math.round(s * 10) / 10 } })
    }
  }

  // ---- Sonido: cadencia tipo sensor de aparcamiento (como el helper).
  const TOUCHING = -50
  const DISTANT = -95
  const FASTEST = 0.07
  const SLOWEST = 1.0

  function clickInterval(rssi: number): number {
    const ramp = clamp((rssi - DISTANT) / (TOUCHING - DISTANT), 0, 1)
    return SLOWEST - ramp * (SLOWEST - FASTEST)
  }

  function click(): void {
    clickTimer = undefined
    if (stopped || !soundOn || latest === null || !canPlay) return
    try {
      Bun.spawn(["/usr/bin/afplay", TINK], { stdout: "ignore", stderr: "ignore" })
      clickTimer = setTimeout(click, clickInterval(latest) * 1000)
    } catch {
      emit({ type: "sound", on: false })
      soundOn = false
    }
  }

  function silence(): void {
    clearTimeout(clickTimer)
    clickTimer = undefined
    latest = null
  }

  const trackedReadings: { rssi: number; at: number; source: RssiSource }[] = []

  function readingsTick(): void {
    if (!trackedId) return
    const d = fakes.find(f => f.info.id === trackedId)
    if (!d) return
    const rssi = d.info.rssi ?? d.info.smoothed ?? -80
    const source: RssiSource = d.info.isClassic ? "classic" : trackingSince ? "link" : "advert"
    trackedReadings.push({ rssi, at: now(), source })
    while (trackedReadings.length > 400) trackedReadings.shift()
    emit({ type: "reading", rssi, source, at: now() })
    if (soundOn) {
      latest = liveRssi(trackedReadings, now())
      if (!clickTimer) click()
    }
  }

  return {
    start() {
      emit({ type: "state", bluetooth: "poweredOn" })
      for (const d of fakes) maybeEmitDevice(d, now(), true)

      // Tick de radio: deambular + emitir dispositivos.
      intervals.push(
        setInterval(() => {
          const t = now()
          for (const d of fakes) {
            walk(d, t)
            // El clásico solo "reporta" de vez en cuando (como system_profiler).
            if (d.info.isClassic && Math.random() < 0.25) maybeEmitDevice(d, t)
            else if (!d.info.isClassic) maybeEmitDevice(d, t)
          }
        }, 300),
      )

      // Lecturas del objetivo, ~3/s como el enlace GATT real.
      intervals.push(setInterval(readingsTick, 300))
    },

    send(cmd: HelperCommand) {
      switch (cmd.cmd) {
        case "track": {
          const d = fakes.find(f => f.info.id === cmd.id)
          if (!d) {
            emit({ type: "target", id: null, name: null })
            return
          }
          trackedId = d.info.id
          trackingSince = 0
          trackedReadings.length = 0
          emit({ type: "target", id: d.info.id, name: d.info.name })
          if (passive && !d.info.isClassic) break
          // El enlace tarda un poco en levantarse, como un connect() real.
          linkTimer = setTimeout(() => {
            if (trackedId !== d.info.id || stopped) return
            trackingSince = now()
            emit({ type: "link", state: d.info.isClassic ? "classic" : "live" })
          }, 700)
          break
        }
        case "release": {
          clearTimeout(linkTimer)
          trackedId = null
          silence()
          emit({ type: "link", state: "down" })
          break
        }
        case "sound": {
          soundOn = cmd.on
          emit({ type: "sound", on: cmd.on })
          if (!cmd.on) silence()
          break
        }
      }
    },

    stop() {
      stopped = true
      clearTimeout(linkTimer)
      silence()
      intervals.forEach(clearInterval)
      intervals = []
    },
  }
}
