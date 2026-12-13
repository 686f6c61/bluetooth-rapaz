import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { App } from "../src/ui/app"
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const config = { lang: "es" as const, sound: false, theme: "rapaz", showUnnamed: true, redact: false, tickMs: 150, aliases: {} }
const setup = await createTestRenderer({ width: 100, height: 30 })
const store = new Store()
const app = new App(setup.renderer, store, new I18n("es"), { demo: false, config, onQuit: () => {} })
app.layout(100, 30)
app.update()
await setup.mockInput.pressKey("x")  // retirar portada
await sleep(100)
store.applyEvent({ type: "state", bluetooth: "poweredOn" })
store.applyEvent({ type: "device", device: { id: "x", name: "AirPods de viaje", kind: "auriculares", rssi: -55, smoothed: -55, peak: -55, source: "link", lastSeen: Date.now()/1000, address: null, connected: false, isClassic: false } })
store.startHunt(store.devices.get("x")!)
store.applyEvent({ type: "target", id: "x", name: "AirPods de viaje" })
store.applyEvent({ type: "link", state: "live" })

function pushReadings(values: number[], startAgeS: number) {
  store.hunt.readings = []
  const now = Date.now() / 1000
  // ventana previa (para la tendencia) + recientes
  const prev = values[0]! - 6
  for (let i = 0; i < 6; i++) store.applyEvent({ type: "reading", rssi: prev, source: "link", at: now - startAgeS + i * 0.5 })
  values.forEach((v, i) => store.applyEvent({ type: "reading", rssi: v, source: "link", at: now - 3 + i * 0.3 }))
}

const shot = async (n: string) => {
  for (let i = 0; i < 3; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(40) }
  console.log(`\n===== ${n} =====`)
  console.log(setup.captureCharFrame().split("\n").slice(0, 12).map(l => "│" + l).join("\n"))
}
await shot("INICIO (sin lecturas)")
pushReadings([-70, -70, -69, -69, -68], 12)
await shot("EXPLORAR · te acercas")
pushReadings([-70, -72, -73, -74, -75], 12)
await shot("EXPLORAR · te alejas")
pushReadings([-56, -56, -55, -55, -54], 12)
await shot("AFINAR · muy cerca")
store.hunt.readings = []
const now = Date.now()/1000
for (let i = 0; i < 8; i++) store.applyEvent({ type: "reading", rssi: -43 - (i%2), source: "link", at: now - 2 + i * 0.3 })
await shot("¡ENCONTRADO!")
store.hunt.readings = []
for (let i = 0; i < 3; i++) store.applyEvent({ type: "reading", rssi: -60, source: "link", at: now - 30 })
await shot("PERDIDO")
app.destroy(); setup.renderer.destroy(); process.exit(0)
