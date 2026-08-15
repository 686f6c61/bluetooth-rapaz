/**
 * Simulador para --demo: mismos eventos que el helper Swift, pero con
 * radio falsa. Sirve para desarrollar y probar la UI sin Bluetooth.
 * El sonido sí es real (afplay), con la misma cadencia que el helper.
 */

import type { DeviceInfo, Feeder, HelperCommand, HelperEvent, RssiSource } from "./protocol"
import { liveRssi } from "./signal"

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

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function createDemoFeeder(onEvent: (ev: HelperEvent) => void): Feeder {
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
    mk("11111111-2222-3333-4444-555555555555", "iPhone de 686f6c61", "Teléfono", -62),
    mk("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "AirPods Pro de 686f6c61", "Auriculares", -55),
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
  let timers: ReturnType<typeof setTimeout>[] = []
  let intervals: ReturnType<typeof setInterval>[] = []
  let stopped = false

  const emit = (ev: HelperEvent) => {
    if (!stopped) onEvent(ev)
  }

  const walk = (d: FakeDevice, t: number): void => {
    const d1 = d.info.isClassic ? 0 : d.drift * Math.sin((t / d.driftPeriod) * Math.PI * 2 + d.phase)
    // El objetivo "se mueve por casa" más rápido, para ver la flecha trabajar.
    const targetBoost = trackedId === d.info.id ? 1.6 : 1
    const target = clamp(d.base + d1 * targetBoost, -95, -42)
    const noise = (Math.random() - 0.5) * 4
    const rssi = Math.round(clamp(target + noise, -100, -35))
    const prev = d.info.smoothed
    d.info.rssi = rssi
    d.info.smoothed = prev === null ? rssi : prev * 0.7 + rssi * 0.3
    if (d.info.peak === null || rssi > d.info.peak) d.info.peak = rssi
    d.info.lastSeen = now()
    if (trackedId === d.info.id) d.info.source = trackingSince > 0 ? "link" : "advert"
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

  function click(rssi: number): void {
    if (stopped || !soundOn) return
    Bun.spawn(["afplay", TINK], { stdout: "ignore", stderr: "ignore" })
    const t = setTimeout(() => click(rssi), clickInterval(rssi) * 1000)
    timers.push(t)
  }

  function restartClicks(rssi: number | null): void {
    timers.forEach(clearTimeout)
    timers = []
    if (soundOn && rssi !== null) click(rssi)
  }

  const trackedReadings: { rssi: number; at: number; source: RssiSource }[] = []

  function readingsTick(): void {
    if (!trackedId) return
    const d = fakes.find(f => f.info.id === trackedId)
    if (!d) return
    const rssi = d.info.rssi ?? d.info.smoothed ?? -80
    const source: RssiSource = d.info.isClassic ? "classic" : "link"
    trackedReadings.push({ rssi, at: now(), source })
    while (trackedReadings.length > 400) trackedReadings.shift()
    emit({ type: "reading", rssi, source, at: now() })
    if (soundOn) {
      const live = liveRssi(trackedReadings, now())
      restartClicks(live)
    }
  }

  return {
    start() {
      setTimeout(() => {
        emit({ type: "state", bluetooth: "poweredOn" })
      }, 400)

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
          const d =
            fakes.find(f => f.info.id === cmd.id) ??
            fakes.find(f => f.info.name?.toLowerCase().includes((cmd.name ?? "").toLowerCase()))
          if (!d) {
            emit({ type: "target", id: null, name: null })
            return
          }
          trackedId = d.info.id
          trackingSince = 0
          trackedReadings.length = 0
          emit({ type: "target", id: d.info.id, name: d.info.name })
          // El enlace tarda un poco en levantarse, como un connect() real.
          setTimeout(() => {
            if (trackedId !== d.info.id || stopped) return
            trackingSince = now()
            emit({ type: "link", state: d.info.isClassic ? "classic" : "live" })
          }, 700)
          break
        }
        case "release": {
          trackedId = null
          restartClicks(null)
          emit({ type: "link", state: "down" })
          break
        }
        case "sound": {
          soundOn = cmd.on
          emit({ type: "sound", on: cmd.on })
          if (!cmd.on) restartClicks(null)
          break
        }
      }
    },

    stop() {
      stopped = true
      timers.forEach(clearTimeout)
      intervals.forEach(clearInterval)
      timers = []
      intervals = []
    },
  }
}
