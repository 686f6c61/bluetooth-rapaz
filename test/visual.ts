/** Dump visual: survey, hunt y opciones para inspección de diseño. */
import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { createDemoFeeder } from "../src/demo"
import { App } from "../src/ui/app"
import type { Config } from "../src/config"
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const config: Config = { lang: "es", sound: false, theme: "rapaz", showUnnamed: true, redact: false, tickMs: 150, aliases: {} }
const setup = await createTestRenderer({ width: 100, height: 28 })
const store = new Store()
const feeder = createDemoFeeder(ev => store.applyEvent(ev))
store.on("cmd", cmd => feeder.send(cmd))
const app = new App(setup.renderer, store, new I18n("es"), { demo: true, config, onQuit: () => {} })
app.layout(100, 28)
app.update()
feeder.start()
const shot = async (n: string, keys: string[] = []) => {
  for (const k of keys) { await setup.mockInput.pressKey(k); await sleep(600) }
  for (let i = 0; i < 4; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(60) }
  console.log(`\n===== ${n} =====`)
  console.log(setup.captureCharFrame().split("\n").map(l => "│" + l).join("\n"))
}
await sleep(1500)
await shot("SURVEY")
await shot("HUNT", ["\r"])
await sleep(900)
await shot("HUNT (enlace vivo)")
await shot("OPCIONES", ["\x1b", "o"])
await shot("AYUDA", ["\x1b", "?"])
feeder.stop(); app.destroy(); setup.renderer.destroy(); process.exit(0)
