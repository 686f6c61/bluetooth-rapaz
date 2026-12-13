import { createTestRenderer } from "@opentui/core/testing"
import { I18n } from "../src/i18n"
import { Store } from "../src/store"
import { App } from "../src/ui/app"
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const config = { lang: "es" as const, sound: false, theme: "rapaz", showUnnamed: true, redact: false, tickMs: 150, aliases: {} }
for (const h of [38, 28]) {
  const setup = await createTestRenderer({ width: 80, height: h })
  const app = new App(setup.renderer, new Store(), new I18n("es"), { demo: false, config, onQuit: () => {} })
  app.layout(80, h)
  app.update()
  await setup.flush({ maxPasses: 5 })
  console.log(`===== PORTADA h=${h} =====`)
  console.log(setup.captureCharFrame().split("\n").map(l => "│" + l).join("\n"))
  app.destroy(); setup.renderer.destroy()
}
process.exit(0)
