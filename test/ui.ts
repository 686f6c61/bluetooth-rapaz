/**
 * Test headless de la UI: monta la app completa (con el simulador demo)
 * sobre un renderer de prueba y comprueba el contenido pintado.
 *
 *   bun test/ui.ts
 */

import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { createDemoFeeder } from "../src/demo"
import { App } from "../src/ui/app"
import { coach } from "../src/coach"
import type { Config } from "../src/config"

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

let failures = 0

function check(name: string, cond: boolean): void {
  console.log(`${cond ? "✓" : "✗ FALLO"}  ${name}`)
  if (!cond) failures++
}

const config: Config = {
  lang: "es",
  sound: false,
  theme: "rapaz",
  showUnnamed: true,
  redact: false,
  tickMs: 150,
  aliases: {
    "iphone de 686f6c61": "iPhone Apodo",
    "airpods pro de 686f6c61": "Auriculares Apodo",
  },
}

const setup = await createTestRenderer({ width: 100, height: 26 })
const { renderer, mockInput, flush } = setup

const store = new Store()
const feeder = createDemoFeeder(ev => store.applyEvent(ev))
store.on("cmd", cmd => feeder.send(cmd))
const i18n = new I18n("es")
const app = new App(renderer, store, i18n, {
  demo: true,
  config,
  onQuit: () => {},
})

app.layout(renderer.width, renderer.height)
app.update()
await flush()

// retirar la portada con una tecla (el test no espera 3 s)
await mockInput.pressKey("x")
app.update()
await flush()

feeder.start()
await sleep(1500)
app.update()
await flush()

const survey = setup.captureCharFrame()
check("survey: aparece un dispositivo con alias", survey.includes("iPhone Apodo"))
check("survey: segundo alias aplicado", survey.includes("Auriculares Apodo"))
check("survey: el nombre real del iPhone no se muestra", !survey.includes("iPhone de 686f6c61"))
check("survey: lista ordenada por señal con dBm", /-\d\d/.test(survey))

// cazar el primer dispositivo: el título debe llevar alias
await mockInput.pressKey("\r")
await sleep(1200)
app.update()
await flush()
const hunt = setup.captureCharFrame()
check("hunt: título con nombre del objetivo", hunt.includes("Bluetooth Rapaz"))
check("hunt: pantalla de caza con dBm y banda", hunt.includes("dBm"))
check("hunt: enlace levantado", hunt.includes("ENLACE"))

// redacción: el alias no aparece, solo el tipo
config.redact = true
app.update()
await flush()
const redacted = setup.captureCharFrame()
check("redact: sin nombres al redactar", !redacted.includes("Apodo"))
config.redact = false

// opciones
await mockInput.pressKeys(["\x1b"])
app.update()
await flush()
await mockInput.pressKey("o")
app.update()
await flush()
const settings = setup.captureCharFrame()
check("opciones: pantalla visible", settings.includes("OPCIONES"))
check("opciones: fila de tema", settings.includes("Tema"))
await mockInput.pressKey("\x1b")
app.update()
await flush()

feeder.stop()
app.destroy()
renderer.destroy()

// --- el guía: máquina de estados pura
const t0 = Date.now() / 1000
/** Rampa de lecturas que ocupa (fromAge → toAge) segundos antes de ahora. */
const ramp = (from: number, to: number, n: number, fromAge: number, toAge: number) =>
  Array.from({ length: n }, (_, i) => ({
    rssi: Math.round(from + ((to - from) * i) / Math.max(1, n - 1)),
    at: t0 - fromAge + ((fromAge - toAge) * i) / Math.max(1, n - 1),
    source: "link" as const,
  }))

check("guía: encontrado a ≥ −45", coach(ramp(-48, -40, 10, 4, 0), t0).state === "found")
check(
  "guía: acercarse en exploración",
  coach([...ramp(-80, -80, 8, 12, 4), ...ramp(-79, -70, 6, 4, 0)], t0).state === "warmer",
)
check(
  "guía: alejarse en exploración",
  coach([...ramp(-70, -70, 8, 12, 4), ...ramp(-71, -80, 6, 4, 0)], t0).state === "colder",
)
check(
  "guía: zona de afinado",
  coach([...ramp(-60, -60, 8, 12, 4), ...ramp(-58, -54, 6, 4, 0)], t0).state === "honeWarmer",
)
check("guía: señal perdida", coach(ramp(-60, -60, 4, 30, 25), t0).state === "lost")

console.log(failures === 0 ? "\nTODO OK" : `\n${failures} fallos`)
process.exit(failures === 0 ? 0 : 1)
