/** Prueba end-to-end con la radio real: monta la app con el helper Swift. */
import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { loadConfig } from "../src/config"
import { Store } from "../src/store"
import { spawnHelper } from "../src/helper"
import { App } from "../src/ui/app"
import { join } from "node:path"

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const config = loadConfig()
const setup = await createTestRenderer({ width: 100, height: 26 })
const store = new Store()
const feeder = spawnHelper({
  bin: join(import.meta.dir, "../helper/.build/release/rapaz-helper"),
  mode: "survey",
  onEvent: ev => store.applyEvent(ev),
  onExit: () => {},
})
store.on("cmd", cmd => feeder.send(cmd))
const app = new App(setup.renderer, store, new I18n("es"), {
  demo: false, config, onQuit: () => {},
})
app.layout(100, 26)
app.update()
feeder.start()
for (let i = 0; i < 45; i++) {
  await sleep(200)
  app.update()
  await setup.flush({ maxPasses: 5 })
}
const frame = setup.captureCharFrame()
console.log(frame.split("\n").map(l => "│" + l).join("\n"))
console.log("---")
// el nombre real se deriva de la clave del alias configurado: nunca
// se escribe en el código
const realName = Object.keys(config.aliases)[0]?.split(" ").pop() ?? ""
console.log(frame.includes("686f6c61") ? "ALIAS OK: aparece 686f6c61" : "ALIAS NO ENCONTRADO")
console.log(
  realName && frame.toLowerCase().includes(realName.toLowerCase())
    ? `OJO: todavía aparece el nombre real (${realName})`
    : "SIN nombre real: OK",
)
feeder.stop()
app.destroy()
setup.renderer.destroy()
process.exit(0)
