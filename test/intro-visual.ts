import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { App } from "../src/ui/app"
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const config = { lang: "es" as const, sound: false, theme: "rapaz", showUnnamed: true, redact: false, tickMs: 150, aliases: {} }
const setup = await createTestRenderer({ width: 90, height: 26 })
const store = new Store()
const app = new App(setup.renderer, store, new I18n("es"), { demo: false, config, onQuit: () => {} })
app.layout(90, 26)
app.update()
await setup.mockInput.pressKey("x") // quitar portada inicial
await sleep(100)
await setup.mockInput.pressKey("o") // abrir opciones
for (let i = 0; i < 3; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(40) }
console.log("===== OPCIONES con 'Ver la portada' =====")
console.log(setup.captureCharFrame().split("\n").slice(12, 25).map(l => "│" + l).join("\n"))
// bajar hasta la fila y reproducir
for (let i = 0; i < 5; i++) await setup.mockInput.pressKey("j")
await setup.mockInput.pressKey("\r")
for (let i = 0; i < 3; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(40) }
console.log("\n===== PORTADA REPUESTA =====")
console.log(setup.captureCharFrame().split("\n").slice(0, 6).map(l => "│" + l).join("\n"))
console.log(setup.captureCharFrame().split("\n").slice(-6, -2).map(l => "│" + l).join("\n"))
// escape la quita
await setup.mockInput.pressKey("\x1b")
for (let i = 0; i < 2; i++) { app.update(); await setup.flush({ maxPasses: 5 }); await sleep(40) }
const after = setup.captureCharFrame()
console.log("\nescape la retira:", after.includes("esc para volver") ? "NO (FALLO)" : "SÍ")
app.destroy(); setup.renderer.destroy(); process.exit(0)
