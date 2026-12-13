import { afterEach, describe, expect, test } from "bun:test"
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parseArgs } from "../src/cli"
import { coach } from "../src/coach"
import { aliasName, loadConfig, parseConfig, saveConfig } from "../src/config"
import { eventDecoder, parseEvent } from "../src/events"
import { spawnHelper } from "../src/helper"
import type { HelperEvent } from "../src/protocol"
import { bandIndex, liveRssi, trendOf, type Reading } from "../src/signal"
import { Store } from "../src/store"
import { VERSION } from "../src/version"
import { device } from "./fixtures"

const paths: string[] = []
function temporary() {
  const path = mkdtempSync(join(tmpdir(), "rapaz-test-"))
  paths.push(path)
  return path
}
afterEach(() => {
  for (const path of paths.splice(0)) rmSync(path, { recursive: true, force: true })
})

describe("CLI", () => {
  test("opciones explícitas y sin ambigüedad", () => {
    expect(parseArgs(["--lang=en", "--demo", "--passive", "--redact"])).toEqual({
      demo: true,
      lang: "en",
      passive: true,
      redact: true,
    })
    for (const flags of [
      ["--dem"],
      ["--lang"],
      ["--lang", "fr"],
      ["--helper="],
      ["--helper", "--demo"],
      ["--demo", "--helper=x"],
      ["--passive", "--helper=x"],
    ]) {
      expect(() => parseArgs(flags)).toThrow()
    }
  })
  test("ayuda, diagnóstico y versión funcionan sin terminal ni radio", () => {
    for (const arg of ["--help", "--version", "--doctor"]) {
      const result = Bun.spawnSync(["./start.sh", "--demo", "--lang", "en", arg])
      expect(result.exitCode).toBe(0)
      expect(result.stdout.toString()).toContain(VERSION)
    }
    expect(Bun.spawnSync(["./start.sh", "--typo"]).exitCode).toBe(2)
  })
})

describe("configuración y privacidad", () => {
  test("valida tipos, nombres reservados y límites de refresco", () => {
    const bad = parseConfig({
      aliases: null,
      sound: "false",
      lang: "xx",
      theme: "constructor",
      tickMs: -1,
    })
    expect(bad).toEqual({ ...parseConfig(null), tickMs: 75 })
    expect(parseConfig({ tickMs: 90000 }).tickMs).toBe(1000)
    expect(parseConfig({ tickMs: "fast" }).tickMs).toBe(150)
    expect(aliasName(bad, "constructor")).toBe("constructor")
  })

  test("normaliza los alias sin controles de terminal", () => {
    const cfg = parseConfig({ aliases: { "  Mi  reloj ": "Res\nerva\x1b\u202e", other: 2 } })
    expect(aliasName(cfg, "MI\u00a0RELOJ")).toBe("Res erva")
    expect(aliasName(cfg, "other")).toBe("other")
  })

  test("guarda con permisos privados y conserva el original ante un fallo", () => {
    const dir = join(temporary(), "prefs")
    const path = join(dir, "config.json")
    const config = parseConfig({ lang: "en", redact: true })
    expect(saveConfig(config, path)).toBe(true)
    expect(statSync(dir).mode & 0o777).toBe(0o700)
    expect(statSync(path).mode & 0o777).toBe(0o600)
    expect(loadConfig(path)).toEqual(config)
    const aliases = Object.fromEntries(Array.from({ length: 1500 }, (_, i) => [i, "z".repeat(90)]))
    expect(saveConfig({ ...config, aliases }, path)).toBe(false)
    expect(loadConfig(path)).toEqual(config)
    writeFileSync(path, "{")
    expect(loadConfig(path)).toEqual(parseConfig(null))
  })

  test("no sigue enlaces al archivo ni al directorio", () => {
    const dir = temporary()
    const foreign = join(dir, "foreign")
    const path = join(dir, "config.json")
    writeFileSync(foreign, '{"redact":true}')
    symlinkSync(foreign, path)
    expect(loadConfig(path).redact).toBe(false)
    expect(saveConfig(parseConfig(null), path)).toBe(true)
    expect(readFileSync(foreign, "utf8")).toBe('{"redact":true}')
    const sub = join(dir, "real")
    mkdirSync(sub)
    symlinkSync(sub, join(dir, "link"))
    expect(saveConfig(parseConfig(null), join(dir, "link/config.json"))).toBe(false)
  })
})

describe("protocolo del helper", () => {
  test("descarta eventos sin esquema y valores RSSI inválidos", () => {
    for (const invalid of [
      "{",
      "null",
      "42",
      "[]",
      '{"type":"device","device":{}}',
      '{"type":"state","bluetooth":"other"}',
      '{"type":"link","state":"typo"}',
      '{"type":"reading","source":"link","at":1,"rssi":127}',
      '{"type":"reading","source":"link","at":1,"rssi":-1.5}',
      '{"type":"reading","source":"link","at":9e90,"rssi":-40}',
    ]) {
      expect(parseEvent(invalid)).toBeNull()
    }
  })

  test("recupera eventos UTF-8 divididos y descarta líneas desmesuradas", () => {
    const events: HelperEvent[] = []
    const consume = eventDecoder(event => events.push(event))
    const sample = JSON.stringify({
      type: "device",
      device: device("abc", "Ratón\n\x1b\u202e✅", -63),
    })
    consume(Buffer.from(" ".repeat(17000)))
    consume(Buffer.from(sample + "\n"))
    for (const b of Buffer.from(sample + "\n")) consume(Uint8Array.of(b))
    expect(events).toEqual([{ type: "device", device: device("abc", "Ratón ✅", -63) }])
  })

  test("el modo pasivo nunca entrega la orden de conexión a un helper anterior", async () => {
    const bin = join(temporary(), "passive")
    writeFileSync(
      bin,
      [
        "#!/bin/sh",
        'test "$1" = passive || exit 1',
        "read -r line",
        `test "$line" = '{"cmd":"observe","id":"a"}'`,
      ].join("\n"),
      { mode: 0o700 },
    )
    const result = Promise.withResolvers<number | null>()
    const feeder = spawnHelper({ bin, mode: "passive", onEvent() {}, onExit: result.resolve })
    try {
      feeder.send({ cmd: "track", id: "a" })
      expect(await result.promise).toBe(0)
    } finally {
      feeder.stop()
    }
  })

  test("subproceso real con eventos simulados, escritura y salida inesperada", async () => {
    const bin = join(temporary(), "stub")
    writeFileSync(
      bin,
      [
        "#!/bin/sh",
        "echo 'diagnostic data' >&2",
        "echo invalid",
        'echo \'{"type":"state","bluetooth":"poweredOn"}\'',
        "read -r line",
        `[ "$line" = '{"cmd":"release"}' ] || exit 3`,
        "exit 7",
      ].join("\n"),
      { mode: 0o700 },
    )
    const events: HelperEvent[] = []
    const result = Promise.withResolvers<number | null>()
    const feeder = spawnHelper({ bin, onEvent: e => events.push(e), onExit: result.resolve })
    try {
      feeder.send({ cmd: "release" })
      expect(await result.promise).toBe(7)
      expect(events).toEqual([{ type: "state", bluetooth: "poweredOn" }])
    } finally {
      feeder.stop()
    }
  })
})

describe("estado y señal", () => {
  test("selección por ID, anónimos al final y sin fusionar nombres", () => {
    const s = new Store()
    s.applyEvent({ type: "state", bluetooth: "poweredOn" })
    for (const d of [
      device("one", "Buds", -64),
      device("two", "Buds", -52),
      device("three", null, -35),
    ]) {
      s.applyEvent({ type: "device", device: d })
    }
    expect(s.sortedDevices().map(d => d.id)).toEqual(["two", "one", "three"])
    expect(s.sortedDevices(false).map(d => d.id)).toEqual(["two", "one"])
    s.startHunt(s.devices.get("one")!)
    s.stopHunt()
    s.applyEvent({ type: "target", id: "one", name: "Buds" })
    expect(s.hunting).toBe(false)
    s.startHunt(s.devices.get("two")!)
    const reading = { type: "reading", source: "link", at: 100, rssi: -50 } as const
    s.applyEvent(reading)
    expect(s.hunt.readings).toHaveLength(0)
    s.applyEvent({ type: "target", id: "two", name: null })
    s.applyEvent(reading)
    s.applyEvent({ ...reading, at: 99 })
    expect(s.hunt.readings).toHaveLength(1)
    s.applyEvent({ type: "state", bluetooth: "poweredOff" })
    s.applyEvent(reading)
    expect(s.hunting).toBe(false)
    expect(s.hunt.readings).toHaveLength(0)
    expect(s.devices.size).toBe(0)
  })

  test("caduca datos sin anuncios nuevos y acota el historial", () => {
    const s = new Store()
    const d = device("a", "Phone", -50)
    s.applyEvent({ type: "state", bluetooth: "poweredOn" })
    s.applyEvent({ type: "device", device: d })
    s.startHunt(d)
    s.applyEvent({ type: "target", id: d.id, name: null })
    for (let i = 0; i < 5000; i++)
      s.applyEvent({ type: "reading", source: "link", at: 100, rssi: -50 })
    expect(s.hunt.readings.length).toBeLessThan(5000)
    s.prune(d.lastSeen + 21)
    expect(s.devices.size).toBe(0)
    expect(s.hunt.readings).toHaveLength(0)
    expect(s.label(d.id)).toBe("#1")
  })

  const readings = (prior: number, current: number): Reading[] =>
    [90, 92, 94, 97, 98, 99].map(at => ({ at, rssi: at >= 97 ? current : prior, source: "advert" }))

  test("distingue la espera inicial y la señal perdida", () => {
    const list = readings(-40, -40)
    expect(coach([], 100).state).toBe("idle")
    expect(coach(list, 109).state).toBe("lost")
    expect(liveRssi(list, 109)).toBeNull()
    expect(trendOf(list, 109)).toBe("unknown")
  })

  test("umbrales, tendencias y mediana ante un pico", () => {
    expect([-45, -60, -72, -85, -86].map(bandIndex)).toEqual([0, 1, 2, 3, 4])
    expect(coach(readings(-50, -45), 100).state).toBe("found")
    expect(coach(readings(-80, -70), 100).state).toBe("warmer")
    expect(coach(readings(-70, -80), 100).state).toBe("colder")
    expect(coach(readings(-60, -54), 100).state).toBe("honeWarmer")
    expect(coach(readings(-70, -67), 100).state).toBe("steady")
    const list = readings(-70, -70)
    list.at(-1)!.rssi = -35
    expect(liveRssi(list, 100)).toBe(-70)
  })
})
