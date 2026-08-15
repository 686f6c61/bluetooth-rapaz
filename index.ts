#!/usr/bin/env bun
/**
 * Bluetooth Rapaz — encuentra dispositivos Bluetooth perdidos siguiendo
 * la señal. UI en OpenTUI; la radio la aporta un helper Swift (o --demo).
 *
 *   bun start                 reconocimiento + caza interactiva
 *   bun demo                  igual, con datos simulados
 *   bun start --lang es|en    idioma inicial (luego [i] para cambiar)
 */

import { existsSync } from "node:fs"
import { join } from "node:path"
import { createCliRenderer } from "@opentui/core"
import { I18n, detectLang } from "./src/i18n"
import { loadConfig } from "./src/config"
import { Store } from "./src/store"
import { createDemoFeeder } from "./src/demo"
import { spawnHelper } from "./src/helper"
import { App } from "./src/ui/app"
import { applyTheme, colors } from "./src/ui/theme"

interface Args {
  demo: boolean
  lang?: string
  helper?: string
}

function parseArgs(): Args {
  const args: Args = { demo: false }
  const argv = process.argv.slice(2)
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === "--demo") args.demo = true
    else if (a === "--lang") args.lang = argv[++i]
    else if (a.startsWith("--lang=")) args.lang = a.slice(7)
    else if (a === "--helper") args.helper = argv[++i]
    else if (a.startsWith("--helper=")) args.helper = a.slice(9)
  }
  return args
}

const args = parseArgs()
const config = loadConfig()
const initialLang =
  args.lang === "es" || args.lang === "en"
    ? args.lang
    : config.lang === "auto"
      ? detectLang()
      : config.lang
const i18n = new I18n(initialLang)
applyTheme(config.theme)

const HELPER_BIN = args.helper ?? join(import.meta.dir, "helper", ".build", "release", "rapaz-helper")

if (!args.demo && !existsSync(HELPER_BIN)) {
  process.stderr.write(`Bluetooth Rapaz: ${i18n.t("error.helperMissing", { path: HELPER_BIN })}\n`)
  process.stderr.write(`${i18n.t("error.helperHint")}\n`)
  process.exit(1)
}

const store = new Store()
store.demo = args.demo

const feeder = args.demo
  ? createDemoFeeder(ev => store.applyEvent(ev))
  : spawnHelper({
      bin: HELPER_BIN,
      mode: "survey",
      onEvent: ev => store.applyEvent(ev),
      onExit: code => {
        process.stderr.write(`Bluetooth Rapaz: ${i18n.t("error.helperDied")} (exit ${code})\n`)
        shutdown(1)
      },
    })

store.on("cmd", cmd => feeder.send(cmd))

const renderer = await createCliRenderer({
  exitOnCtrlC: true,
  ...(colors.bg ? { backgroundColor: colors.bg } : {}),
})

let app: App | null = null
let timer: ReturnType<typeof setInterval> | null = null
let exiting = false

function shutdown(code = 0): void {
  if (exiting) return
  exiting = true
  if (timer) clearInterval(timer)
  store.stop()
  feeder.stop()
  app?.destroy()
  try {
    renderer.destroy()
  } catch {
    // el renderer puede ya estar cerrado
  }
  process.exit(code)
}

app = new App(renderer, store, i18n, {
  demo: args.demo,
  config,
  onQuit: () => shutdown(0),
})

app.layout(renderer.width, renderer.height)
app.update()

renderer.on("resize", () => {
  app?.layout(renderer.width, renderer.height)
  app?.update()
})

// Repintado periódico: relojes, chispa, tendencia y frescura.
timer = setInterval(() => app?.update(), config.tickMs)

store.start()
feeder.start()
