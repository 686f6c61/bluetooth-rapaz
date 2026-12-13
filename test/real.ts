/**
 * Prueba voluntaria de macOS. No imprime identificadores, nombres, eventos
 * ni fotogramas. --classic usa solo RSSI de un dispositivo ya conectado.
 */
import { join } from "node:path"
import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { parseConfig } from "../src/config"
import { Store } from "../src/store"
import { spawnHelper } from "../src/helper"
import { App } from "../src/ui/app"

if (process.platform !== "darwin") {
  console.error("Esta prueba necesita macOS y permiso de Bluetooth.")
  process.exit(2)
}
const setup = await createTestRenderer({ width: 90, height: 26 })
const store = new Store()
store.passive = true
let exited = false
let samples = 0
const feeder = spawnHelper({
  bin: join(import.meta.dir, "../helper/.build/release/rapaz-helper"),
  mode: "passive",
  onEvent: ev => {
    store.applyEvent(ev)
    if (ev.type === "reading") samples++
  },
  onExit: () => {
    exited = true
  },
})
store.on("cmd", cmd => feeder.send(cmd))
const app = new App(setup.renderer, store, new I18n("es"), {
  demo: false,
  config: parseConfig({ redact: true }),
  onQuit: () => {},
})
const classic = process.argv.includes("--classic")
let attempted = false
let ok = false
try {
  app.layout(90, 26)
  store.start()
  feeder.start()
  for (let i = 0; i < (classic ? 90 : 50); i++) {
    await Bun.sleep(200)
    if (exited || ["unauthorized", "unsupported", "poweredOff"].includes(store.bluetooth)) break
    if (classic && !attempted) {
      const connected = store
        .sortedDevices()
        .find(d => d.isClassic && d.connected && d.rssi !== null)
      if (connected) {
        attempted = true
        store.startHunt(connected)
      }
    }
    app.update()
    await setup.flush({ maxPasses: 5 })
    if (samples > 1) break
  }
  const devices = [...store.devices.values()]
  const ble = devices.filter(d => !d.isClassic).length
  const cls = devices.length - ble
  const frame = setup.captureCharFrame()
  const privateView =
    frame.includes("PRIVADO") &&
    !devices.some(
      d => frame.includes(d.id) || (d.name && d.name.length > 5 && frame.includes(d.name)),
    )
  console.log(
    "Bluetooth",
    store.bluetooth,
    "BLE",
    ble,
    "clásicos",
    cls,
    "vista privada",
    privateView,
  )
  if (classic)
    console.log("Clásico seleccionado", attempted, "lecturas", samples, "enlace", store.hunt.link)
  if (exited) console.error("El helper terminó antes de tiempo.")
  ok =
    !exited &&
    store.bluetooth === "poweredOn" &&
    privateView &&
    (classic
      ? samples > 0 && store.hunt.link === "classic"
      : devices.some(d => !d.isClassic && d.rssi !== null))
} finally {
  if (store.hunting) store.stopHunt()
  store.stop()
  feeder.stop()
  app.destroy()
  setup.renderer.destroy()
}
process.exit(ok ? 0 : 1)
