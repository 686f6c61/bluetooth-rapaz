import { afterEach, expect, test } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { createDemoFeeder } from "../src/demo"
import { App } from "../src/ui/app"
import { parseConfig, type Config } from "../src/config"
import { ellipsize, widthOf } from "../src/ui/components"
import { device } from "./fixtures"

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const fn of cleanups.splice(0).reverse()) fn()
})

async function screen(
  opts: {
    private?: boolean
    unnamed?: boolean
    demo?: boolean
    passive?: boolean
    width?: number
    height?: number
  } = {},
) {
  const width = opts.width ?? 80
  const height = opts.height ?? 24
  const setup = await createTestRenderer({ width, height })
  const store = new Store()
  store.demo = !!opts.demo
  store.passive = !!opts.passive
  const config = parseConfig({
    lang: "es",
    showUnnamed: opts.unnamed ?? true,
    aliases: {
      "iphone de viaje": "iPhone Apodo",
      "airpods pro de viaje": "Auriculares Apodo",
    },
  })
  const saved: Config[] = []
  const app = new App(setup.renderer, store, new I18n("es"), {
    demo: !!opts.demo,
    config,
    forceRedact: !!opts.private,
    onQuit() {},
    persist(cfg) {
      saved.push(structuredClone(cfg))
      return true
    },
  })
  cleanups.push(() => {
    app.destroy()
    setup.renderer.destroy()
  })
  const frame = async (...keys: string[]) => {
    for (const key of keys) {
      await setup.mockInput.pressKey(key)
      // Esc es también prefijo de secuencias de terminal. Dejar que se resuelva.
      if (key === "\x1b") await Bun.sleep(70)
    }
    app.update()
    await setup.flush({ maxPasses: 5 })
    return setup.captureCharFrame()
  }
  app.layout(width, height)
  store.applyEvent({ type: "state", bluetooth: "poweredOn" })
  if (opts.demo) {
    const feeder = createDemoFeeder(ev => store.applyEvent(ev), store.passive)
    store.on("cmd", cmd => feeder.send(cmd))
    feeder.start()
    cleanups.push(() => feeder.stop())
  }
  return { store, frame, config, saved }
}

test("demo completa a 80×24, alias, búsqueda, vuelta y opciones", async () => {
  const { store, frame, config } = await screen({ demo: true })
  const intro = await frame()
  expect(intro).toContain("@")
  expect(intro).toContain("cualquier tecla")
  expect(intro).toContain("Bluetooth Rapaz")
  const listing = await frame("x")
  expect(listing).toContain("iPhone Apodo")
  expect(listing).toContain("Auriculares Apodo")
  expect(listing).not.toContain("iPhone de viaje")
  expect(listing).toMatch(/-\d\d/)
  await frame("j", "\r")
  expect(store.hunting).toBe(true)
  await Bun.sleep(800)
  const hunt = await frame()
  expect(hunt).toContain("Bluetooth Rapaz")
  expect(hunt).toContain("ENLACE ACTIVO")
  expect(hunt).toContain("Auriculares Apodo")
  expect(hunt).toMatch(/-\d\d dBm/)
  config.redact = true
  const hidden = await frame()
  expect(hidden).not.toContain("Apodo")
  expect(hidden).not.toContain("viaje")
  const options = await frame("\x1b", "o")
  expect(store.hunting).toBe(false)
  expect(options).toContain("OPCIONES")
  expect(options).toContain("Tema")
})

test("Enter sigue el ID pintado aunque cambie la señal antes de repintar", async () => {
  const { store, frame } = await screen()
  const a = device("a", "Repetido", -60)
  const b = device("b", "Repetido", -70)
  const c = device("c", null, -30)
  for (const d of [a, b, c]) store.applyEvent({ type: "device", device: d })
  const initial = await frame("x")
  expect(initial).toContain("▸ #1 Repetido")
  expect(initial).toContain("#2 Repetido")
  expect(initial).toContain("anónimos")
  store.applyEvent({ type: "device", device: device("b", "Repetido", -50) })
  expect(await frame()).toContain("▸ #1 Repetido")
  store.applyEvent({ type: "device", device: a })
  store.applyEvent({ type: "device", device: device("b", "Repetido", -80) })
  await frame("\r")
  expect(store.hunt.targetId).toBe("a")
  await frame("\x1b", "j", "j", "\r")
  expect(store.hunt.targetId).toBe("c")
})

test("filtrar anónimos evita selecciones invisibles y muestra cómo recuperarlos", async () => {
  const { store, frame } = await screen({ unnamed: false })
  store.applyEvent({ type: "device", device: device("abc123", null, -20) })
  expect(await frame("x", "j", "\r")).toContain("Mostrar anónimos")
  expect(store.hunting).toBe(false)
  store.applyEvent({ type: "device", device: device("id", "Mis cascos", -70) })
  expect(await frame("j")).toContain("▸ #2 Mis cascos")
  await frame("\r")
  expect(store.hunt.targetId).toBe("id")
})

test("se evita actuar sobre una fila que ya desapareció", async () => {
  const { store, frame } = await screen()
  for (const id of ["uno", "dos"]) store.applyEvent({ type: "device", device: device(id, id, -50) })
  await frame("x")
  store.applyEvent({ type: "devicegone", id: "uno" })
  await frame("\r")
  expect(store.hunting).toBe(false)
})

test("la privacidad forzada cubre incluso anónimos, tipo, alias y búsqueda", async () => {
  const { store, frame } = await screen({ private: true })
  store.applyEvent({ type: "device", device: device("secret-uuid", null, -40) })
  store.applyEvent({ type: "device", device: device("other-uuid", "iPhone de viaje", -70) })
  for (const view of [
    await frame("x"),
    await frame("o", "j", "j", "j", "j", "\r", "\x1b"),
    await frame("j", "\r"),
  ]) {
    expect(view).toContain("PRIVADO")
    expect(view).not.toMatch(/secret|other|Apodo|viaje|Buds/)
    expect(view).toContain("#1")
  }
  expect(store.hunt.targetId).toBe("secret-uuid")
})

test("la demo pasiva usa anuncios sin enlace activo", async () => {
  const { store, frame } = await screen({ demo: true, passive: true })
  await frame("x", "j", "\r")
  await Bun.sleep(800)
  const view = await frame()
  expect(store.hunt.readings.at(-1)?.source).toBe("advert")
  expect(store.hunt.link).toBe("down")
  expect(view).toContain("SOLO ANUNCIOS")
})

test("las indicaciones de permisos aparecen sin esperar a la portada", async () => {
  const { store, frame } = await screen()
  store.applyEvent({ type: "state", bluetooth: "unauthorized" })
  expect(await frame()).toContain("Privacidad y seguridad")
  store.applyEvent({ type: "state", bluetooth: "poweredOff" })
  expect(await frame()).toContain("Enciende")
  store.applyEvent({ type: "state", bluetooth: "poweredOn" })
  expect(await frame()).toContain("Escaneando")
})

test("la selección sigue visible con listas largas y una ventana pequeña", async () => {
  const { store, frame } = await screen({ width: 60, height: 16 })
  for (let i = 0; i < 80; i++) {
    store.applyEvent({ type: "device", device: device("id" + i, "Auriculares 🎧 " + i, -60) })
  }
  const last = await frame("x", ...Array(80).fill("j"))
  expect(last).toContain("▸ #80")
  expect(last).toContain("[q] salir")
  expect(widthOf(ellipsize("音🎧 sonido", 4))).toBeLessThanOrEqual(4)
})

test("idioma, temas, ayuda y preferencias privadas no se mezclan", async () => {
  const { frame, saved, config } = await screen({ demo: true, private: true })
  expect(await frame("x", "i")).toContain("NEARBY DEVICES")
  expect(saved.at(-1)?.lang).toBe("en")
  expect(saved.at(-1)?.redact).toBe(false)
  expect(config.redact).toBe(true)
  expect(await frame("o", "j", "j", "\r")).toContain("aurora")
  expect(saved.at(-1)?.theme).toBe("aurora")
  expect(await frame("o", "?")).toContain("HELP")
  expect(await frame("?")).not.toContain("HELP")
})

function pairedWithoutSignal(id: string) {
  return {
    ...device(id, "Teclado", -70),
    rssi: null,
    smoothed: null,
    peak: null,
    source: "classic" as const,
    isClassic: true,
  }
}

test("el primer anuncio con señal toma el foco si solo había emparejados sin lectura", async () => {
  const { store, frame } = await screen()
  store.applyEvent({ type: "device", device: pairedWithoutSignal("paired") })
  expect(await frame("x")).toContain("▸ #1 Teclado")
  store.applyEvent({ type: "device", device: device("ble", "Cascos", -62) })
  expect(await frame()).toContain("▸ #2 Cascos")
  await frame("\r")
  expect(store.hunt.targetId).toBe("ble")
})

test("la llegada de señal respeta la selección manual de un emparejado", async () => {
  const { store, frame } = await screen()
  for (const id of ["uno", "dos"]) {
    store.applyEvent({ type: "device", device: pairedWithoutSignal(id) })
  }
  expect(await frame("x", "j")).toContain("▸ #2 Teclado")
  store.applyEvent({ type: "device", device: device("ble", "Cascos", -62) })
  expect(await frame()).toContain("▸ #2 Teclado")
  await frame("\r")
  expect(store.hunt.targetId).toBe("dos")
})
