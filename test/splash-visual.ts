import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { createDemoFeeder } from "../src/demo"
import { App } from "../src/ui/app"
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const config = { lang: "es" as const, sound: false, theme: "rapaz", showUnnamed: true, redact: false, tickMs: 150, aliases: {} }
const setup = await createTestRenderer({ width: 100, height: 30 })
const store = new Store()
const feeder = createDemoFeeder(ev => store.applyEvent(ev))
store.on("cmd", cmd => feeder.send(cmd))
const app = new App(setup.renderer, store, new I18n("es"), { demo: true, config, onQuit: () => {} })
app.layout(100, 30)
app.update()
feeder.start()
await sleep(600)
for (let i = 0; i < 3; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(50) }
console.log("===== PORTADA (600ms) =====")
console.log(setup.captureCharFrame().split("\n").map(l => "│" + l).join("\n"))
await sleep(1400)
for (let i = 0; i < 3; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(50) }
console.log("\n===== A LOS 2s (debe haberse retirado) =====")
console.log(setup.captureCharFrame().split("\n").slice(0, 7).map(l => "│" + l).join("\n"))
feeder.stop(); app.destroy(); setup.renderer.destroy(); process.exit(0)
