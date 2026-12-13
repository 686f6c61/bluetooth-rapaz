#!/usr/bin/env bun
import { join } from "node:path"
import { readFileSync } from "node:fs"
import { executable, help, parseArgs } from "./src/cli"
import { I18n, detectLang } from "./src/i18n"
import { loadConfig } from "./src/config"
import { Store } from "./src/store"
import { createDemoFeeder } from "./src/demo"
import { spawnHelper } from "./src/helper"
import { applyTheme, colors } from "./src/ui/theme"
import type { Feeder } from "./src/protocol"
import type { App } from "./src/ui/app"
import pkg from "./package.json"

function fail(message: string, code = 1): never {
  process.stderr.write("Bluetooth Rapaz · " + message + "\n")
  process.exit(code)
}

const args = (() => {
  try {
    return parseArgs(process.argv.slice(2))
  } catch (e) {
    fail(
      (detectLang() === "es" ? "Argumentos incorrectos. " : "Invalid arguments. ") +
        (e instanceof Error ? e.message : "--help"),
      2,
    )
  }
})()
const config = loadConfig()
const lang = args.lang ?? (config.lang === "auto" ? detectLang() : config.lang)
const i18n = new I18n(lang)
if (args.action === "help" || args.action === "version") {
  console.log(args.action === "help" ? help(lang) : pkg.version)
  process.exit(0)
}

const bin = args.helper ?? join(import.meta.dir, "helper/.build/release/rapaz-helper")
const platformOK =
  args.demo ||
  !!args.helper ||
  (process.platform === "darwin" &&
    Number.parseInt(Bun.spawnSync(["/usr/bin/sw_vers", "-productVersion"]).stdout.toString(), 10) >=
      13)
const runtimeOK = Bun.semver.satisfies(Bun.version, pkg.engines.bun)
let depsOK = false
try {
  const path = join(import.meta.dir, "node_modules/@opentui/core/package.json")
  depsOK = JSON.parse(readFileSync(path, "utf8")).version === pkg.dependencies["@opentui/core"]
} catch {
  /* se indica el comando de instalación */
}

if (args.action === "doctor") {
  console.log("Bluetooth Rapaz v" + pkg.version + " · " + process.platform + "/" + process.arch)
  console.log("Bun " + Bun.version + " " + (runtimeOK ? "✓" : pkg.engines.bun))
  console.log(
    "OpenTUI " + (depsOK ? pkg.dependencies["@opentui/core"] + " ✓" : "✗ ./install.sh --demo"),
  )
  console.log("Demo " + (depsOK && runtimeOK ? "✓ ./start.sh --demo" : "✗"))
  if (!args.demo)
    console.log(
      "Radio · " +
        (!platformOK
          ? i18n.t("error.platform")
          : executable(bin)
            ? i18n.t("doctor.ready")
            : "✗ ./install.sh"),
    )
  process.exit(runtimeOK && depsOK && (args.demo || (platformOK && executable(bin))) ? 0 : 1)
}

if (!runtimeOK) fail("Bun " + pkg.engines.bun + " · https://bun.com")
if (!args.demo && !platformOK) fail(i18n.t("error.platform"))
if (!depsOK) fail(i18n.t("error.deps"))
if (!args.demo && !executable(bin)) fail(i18n.t("error.helperHint"))
if (!process.stdin.isTTY || !process.stdout.isTTY) fail(i18n.t("error.tty"))

const { createCliRenderer } = await import("@opentui/core")
const { App: RapazApp } = await import("./src/ui/app")
applyTheme(config.theme)
const store = new Store()
store.demo = args.demo
store.passive = args.passive
let feeder: Feeder | undefined
let app: App | undefined
let timer: ReturnType<typeof setInterval> | undefined
let exiting = false

function cleanup() {
  clearInterval(timer)
  store.stop()
  feeder?.stop()
  app?.destroy()
}

const renderer = await createCliRenderer({
  exitOnCtrlC: true,
  onDestroy: cleanup,
  ...(colors.bg ? { backgroundColor: colors.bg } : {}),
})

function shutdown(message?: string): never {
  if (!exiting) {
    exiting = true
    cleanup()
    renderer.destroy()
  }
  if (message) fail(message)
  process.exit(0)
}

try {
  const onEvent = store.applyEvent.bind(store)
  feeder = args.demo
    ? createDemoFeeder(onEvent, args.passive)
    : spawnHelper({
        bin,
        mode: args.passive ? "passive" : "survey",
        onEvent,
        onExit: () => shutdown(i18n.t("error.helperDied")),
      })
  store.on("cmd", cmd => feeder?.send(cmd))
  app = new RapazApp(renderer, store, i18n, {
    demo: args.demo,
    config,
    forceRedact: args.redact,
    onQuit: () => shutdown(),
  })
  const resize = () => {
    app?.layout(renderer.width, renderer.height)
    app?.update()
  }
  resize()
  renderer.on("resize", resize)
  timer = setInterval(() => app?.update(), config.tickMs)
  store.start()
  feeder.start()
} catch {
  shutdown(i18n.t("error.start"))
}
