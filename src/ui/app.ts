/**
 * Esqueleto de la app: cabecera con marca y regla, pie con teclas como
 * chips, overlays de ayuda y opciones, conmutación survey/hunt y teclado.
 */

import {
  BoxRenderable,
  TextRenderable,
  bold,
  fg,
  type CliRenderer,
  type KeyEvent,
} from "@opentui/core"
import type { Store } from "../store"
import type { I18n } from "../i18n"
import type { Config } from "../config"
import { saveConfig } from "../config"
import { THEME_NAMES, applyTheme, colors } from "./theme"
import { keyRow, pad, rowLR, rule, st, widthOf } from "./components"
import { HuntView } from "./hunt"
import { SplashView, SPLASH_MAX_MS, SPLASH_MIN_MS } from "./splash"
import { SurveyView } from "./survey"

export interface AppOptions {
  demo: boolean
  config: Config
  forceRedact?: boolean
  persist?: (config: Config) => boolean
  onQuit: () => void
}

const HELP_KEYS = [
  "help.1",
  "help.2",
  "help.3",
  "help.4",
  "help.5",
  "help.6",
  "help.7",
  "help.8",
  "help.9",
  "help.10",
]

export class App {
  private header: TextRenderable
  private headerRule: TextRenderable
  private footer: TextRenderable
  private helpBox: BoxRenderable
  private helpTitle: TextRenderable
  private helpTitleRule: TextRenderable
  private helpLines: TextRenderable[] = []
  private settingsBox: BoxRenderable
  private settingsTitle: TextRenderable
  private settingsRule: TextRenderable
  private settingsRows: TextRenderable[] = []
  private settingsHint: TextRenderable
  private survey: SurveyView
  private hunt: HuntView
  private splash: SplashView
  private width = 80
  private helpVisible = false
  private settingsVisible = false
  private settingsSel = 0
  private wasHunting = false
  private splashActive = true
  private splashStart = Date.now()
  private splashReplay = false
  private saveFailed = false
  private initialRedact: boolean

  constructor(
    private renderer: CliRenderer,
    private store: Store,
    private i18n: I18n,
    private opts: AppOptions,
  ) {
    this.initialRedact = opts.config.redact
    if (opts.forceRedact) opts.config.redact = true
    this.header = new TextRenderable(renderer, { id: "app-header", position: "absolute" })
    this.headerRule = new TextRenderable(renderer, { id: "app-header-rule", position: "absolute" })
    this.footer = new TextRenderable(renderer, { id: "app-footer", position: "absolute" })
    this.helpBox = new BoxRenderable(renderer, {
      id: "app-help",
      position: "absolute",
      border: true,
      visible: false,
      zIndex: 100,
    })
    this.helpTitle = new TextRenderable(renderer, { id: "help-title" })
    this.helpTitleRule = new TextRenderable(renderer, { id: "help-title-rule" })
    this.settingsBox = new BoxRenderable(renderer, {
      id: "app-settings",
      position: "absolute",
      border: true,
      visible: false,
      zIndex: 100,
    })
    this.settingsTitle = new TextRenderable(renderer, { id: "settings-title" })
    this.settingsRule = new TextRenderable(renderer, { id: "settings-rule" })
    this.settingsHint = new TextRenderable(renderer, { id: "settings-hint" })
    this.helpBox.add(this.helpTitle)
    this.helpBox.add(this.helpTitleRule)
    // hijos en flujo: título, regla, filas y hint al final — el orden
    // de inserción es el visual, así que las filas se crean en su sitio
    this.settingsBox.add(this.settingsTitle)
    this.settingsBox.add(this.settingsRule)
    this.ensureSettingsRows(6)
    this.settingsBox.add(this.settingsHint)
    this.survey = new SurveyView(renderer, store, i18n, opts.config)
    this.hunt = new HuntView(renderer, store, i18n, opts.config)
    this.splash = new SplashView(renderer, store, i18n)

    renderer.root.add(this.header)
    renderer.root.add(this.headerRule)
    renderer.root.add(this.footer)
    renderer.root.add(this.survey.box)
    renderer.root.add(this.hunt.box)
    renderer.root.add(this.helpBox)
    renderer.root.add(this.settingsBox)
    renderer.root.add(this.splash.box)
    this.ensureHelpLines(HELP_KEYS.length)

    this.applyTheme(opts.config.theme)
    renderer.keyInput.on("keypress", this.onKey)
  }

  layout(width = this.renderer.width, height = this.renderer.height): void {
    this.width = width

    this.header.left = 1
    this.header.top = 0
    this.header.width = Math.max(10, width - 2)

    this.headerRule.left = 1
    this.headerRule.top = 1
    this.headerRule.width = Math.max(10, width - 2)

    this.footer.left = 0
    this.footer.top = Math.max(2, height - 1)
    this.footer.width = width

    this.survey.layout(width, height)
    this.hunt.layout(width, height)
    this.splash.layout(width, height)

    const hw = Math.max(1, Math.min(70, width - 6))
    const hh = Math.max(1, Math.min(15, height - 4))
    this.helpBox.left = Math.max(1, Math.floor((width - hw) / 2))
    this.helpBox.top = Math.max(1, Math.floor((height - hh) / 2))
    this.helpBox.width = hw
    this.helpBox.height = hh

    const sw = Math.max(1, Math.min(56, width - 6))
    const sh = Math.max(1, Math.min(12, height - 4))
    this.settingsBox.left = Math.max(1, Math.floor((width - sw) / 2))
    this.settingsBox.top = Math.max(1, Math.floor((height - sh) / 2))
    this.settingsBox.width = sw
    this.settingsBox.height = sh
  }

  update(): void {
    this.updateHeaderFooter()

    if (this.store.hunting) {
      this.survey.box.visible = false
      this.hunt.box.visible = true
      this.hunt.update()
    } else {
      this.survey.box.visible = true
      this.hunt.box.visible = false
      this.survey.update()
    }

    if (this.store.hunting !== this.wasHunting) {
      this.wasHunting = this.store.hunting
      this.layout()
    }

    // portada: mientras activa, cubre todo; se va cuando hay dispositivos
    if (this.splashActive) {
      const elapsed = Date.now() - this.splashStart
      this.splash.box.visible = true
      this.splash.replay = this.splashReplay
      this.splash.update(elapsed)
      const dismiss =
        !this.splashReplay &&
        (["unauthorized", "poweredOff", "unsupported"].includes(this.store.bluetooth) ||
          (elapsed >= SPLASH_MIN_MS && (this.store.devices.size > 0 || elapsed >= SPLASH_MAX_MS)))
      if (dismiss) {
        this.splashActive = false
        this.splash.box.visible = false
      }
    } else {
      this.splash.box.visible = false
    }

    this.helpBox.visible = this.helpVisible
    if (this.helpVisible) this.updateHelp()

    this.settingsBox.visible = this.settingsVisible
    if (this.settingsVisible) this.updateSettings()

    this.renderer.requestRender()
  }

  destroy(): void {
    this.renderer.keyInput.off("keypress", this.onKey)
  }

  // --- teclado -------------------------------------------------------------

  private onKey = (key: KeyEvent): void => {
    if (key.name === "q") {
      this.opts.onQuit()
      return
    }
    // Cualquier otra tecla retira la portada.
    if (this.splashActive) {
      this.splashActive = false
      this.splashReplay = false
      this.update()
      return
    }

    if (this.settingsVisible) {
      this.onSettingsKey(key)
      this.update()
      return
    }

    // La ayuda se cierra con ? o Esc.
    if (this.helpVisible) {
      if (key.name === "?" || key.name === "/" || key.name === "escape") this.helpVisible = false
      this.update()
      return
    }

    switch (key.name) {
      case "i":
        this.i18n.toggle()
        this.opts.config.lang = this.i18n.lang
        this.save()
        break
      case "o":
        this.settingsVisible = true
        this.settingsSel = 0
        break
      case "?":
      case "/":
        this.helpVisible = true
        break
      case "s":
        if (!this.opts.demo || process.platform === "darwin") this.toggleSound()
        break
      case "escape":
        if (this.store.hunting) this.store.stopHunt()
        break
      case "return":
      case "linefeed":
        if (!this.store.hunting) {
          const device = this.survey.confirmSelection()
          if (device) {
            this.store.startHunt(device)
            // respeta el sonido configurado al empezar la caza
            if (this.opts.config.sound && !this.store.soundOn) this.store.toggleSound()
          }
        }
        break
      case "j":
      case "down":
        if (!this.store.hunting) {
          this.survey.move(1)
        }
        break
      case "k":
      case "up":
        if (!this.store.hunting) {
          this.survey.move(-1)
        }
        break
    }
    this.update()
  }

  private save(): void {
    const cfg = this.opts.config
    const persist = this.opts.persist ?? saveConfig
    this.saveFailed = !persist(this.opts.forceRedact ? { ...cfg, redact: this.initialRedact } : cfg)
  }

  private toggleSound(): void {
    this.store.toggleSound()
    this.opts.config.sound = this.store.soundOn
    this.save()
  }

  // --- cabecera y pie --------------------------------------------------------

  private updateHeaderFooter(): void {
    const w = this.width - 2
    const title = bold(fg(colors.accent)("BLUETOOTH RAPAZ"))
    const tagline = fg(colors.faint)(this.i18n.t("app.tagline"))
    const demoTag = this.opts.demo ? fg(colors.accent2)("  [DEMO]") : null
    const privacy = this.opts.config.redact
      ? fg(colors.good)("  [" + this.i18n.t("redact.tag") + "]")
      : null

    const bt = this.i18n.t(this.opts.demo ? "bt.demo" : `bt.${this.store.bluetooth}`)
    const btDot =
      this.store.bluetooth === "poweredOn" ? "●" : this.store.bluetooth === "unknown" ? "○" : "✕"
    const btColor =
      this.store.bluetooth === "poweredOn"
        ? colors.good
        : this.store.bluetooth === "unknown"
          ? colors.dim
          : colors.bad
    const right = st(
      fg(btColor)(btDot + " " + bt),
      fg(colors.rule)(" │ "),
      fg(colors.dim)(this.i18n.lang.toUpperCase()),
    )

    const brand = st(title, demoTag, privacy)
    const full = st(brand, fg(colors.rule)("  ─  "), tagline)
    const short = st(bold(fg(colors.accent)("RAPAZ")), demoTag, privacy)
    const left =
      widthOf(full) + widthOf(right) + 2 < w
        ? full
        : widthOf(brand) + widthOf(right) + 1 <= w
          ? brand
          : short
    this.header.content = rowLR(left, right, w)
    this.headerRule.content = rule(w)

    const pairs: [string, string][] = this.store.hunting
      ? [
          ["esc", this.i18n.t("key.back")],
          ["s", this.i18n.t("key.sound")],
          ["o", this.i18n.t("key.options")],
          ["?", this.i18n.t("key.help")],
          ["q", this.i18n.t("key.quit")],
        ]
      : [
          ["j/k", this.i18n.t("key.select")],
          ["⏎", this.i18n.t("key.hunt")],
          ["o", this.i18n.t("key.options")],
          ["i", this.i18n.t("key.lang")],
          ["?", this.i18n.t("key.help")],
          ["q", this.i18n.t("key.quit")],
        ]
    if (this.opts.demo && process.platform !== "darwin") {
      const soundIndex = pairs.findIndex(([key]) => key === "s")
      if (soundIndex !== -1) pairs.splice(soundIndex, 1)
    }
    if (this.saveFailed) {
      this.footer.content = st(fg(colors.warn)(this.i18n.t("error.config")))
      return
    }
    const keys = keyRow(pairs)
    const compact = keyRow(pairs.filter(([key]) => key !== "i" && key !== "o"))
    const shown =
      widthOf(keys) <= this.width
        ? keys
        : widthOf(compact) <= this.width
          ? compact
          : keyRow(pairs.filter(([key]) => key === "?" || key === "q"))
    const padTotal = Math.max(0, this.width - widthOf(shown))
    this.footer.content = st(fg(colors.faint)(" ".repeat(Math.floor(padTotal / 2))), shown)
  }

  // --- ayuda ----------------------------------------------------------------

  private ensureHelpLines(n: number): void {
    while (this.helpLines.length < n) {
      const l = new TextRenderable(this.renderer, {
        id: `help-line-${this.helpLines.length}`,
      })
      this.helpLines.push(l)
      this.helpBox.add(l)
    }
  }

  private updateHelp(): void {
    const w = this.helpBox.width ? this.helpBox.width - 6 : 50
    this.helpBox.borderColor = colors.rule
    this.helpBox.backgroundColor = colors.panel
    this.helpTitle.content = st(bold(fg(colors.accent)(" " + this.i18n.t("help.title"))))
    this.helpTitleRule.content = rule(w)
    this.ensureHelpLines(HELP_KEYS.length)
    for (let i = 0; i < HELP_KEYS.length; i++) {
      const s = this.i18n.t(HELP_KEYS[i]!)
      this.helpLines[i]!.content = st(i === 0 ? fg(colors.text)(" " + s) : fg(colors.dim)(" " + s))
    }
  }

  // --- opciones --------------------------------------------------------------

  private ensureSettingsRows(n: number): void {
    while (this.settingsRows.length < n) {
      const r = new TextRenderable(this.renderer, {
        id: `settings-row-${this.settingsRows.length}`,
      })
      this.settingsRows.push(r)
      this.settingsBox.add(r)
    }
  }

  private onSettingsKey(key: KeyEvent): void {
    switch (key.name) {
      case "escape":
      case "o":
        this.settingsVisible = false
        return
      case "j":
      case "down":
        this.settingsSel = Math.min(5, this.settingsSel + 1)
        return
      case "k":
      case "up":
        this.settingsSel = Math.max(0, this.settingsSel - 1)
        return
      case "return":
      case "linefeed":
      case "space":
        this.cycleSetting(this.settingsSel)
        return
    }
  }

  private cycleSetting(i: number): void {
    const cfg = this.opts.config
    switch (i) {
      case 0: // idioma
        this.i18n.toggle()
        cfg.lang = this.i18n.lang
        break
      case 1: // sonido
        if (this.opts.demo && process.platform !== "darwin") return
        cfg.sound = !cfg.sound
        if (this.store.soundOn !== cfg.sound) this.store.toggleSound()
        break
      case 2: // tema
        {
          const next =
            THEME_NAMES[(THEME_NAMES.indexOf(cfg.theme) + 1) % THEME_NAMES.length] ?? "rapaz"
          cfg.theme = this.applyTheme(next)
        }
        break
      case 3: // anónimos
        cfg.showUnnamed = !cfg.showUnnamed
        break
      case 4: // redacción
        if (this.opts.forceRedact) return
        cfg.redact = !cfg.redact
        break
      case 5: // ver la portada (acción, no toggle)
        this.settingsVisible = false
        this.splashActive = true
        this.splashReplay = true
        this.splashStart = Date.now()
        return
    }
    this.save()
  }

  private settingValue(i: number): string {
    const cfg = this.opts.config
    switch (i) {
      case 0:
        return this.i18n.lang
      case 1:
        if (this.opts.demo && process.platform !== "darwin") return "macOS"
        return this.i18n.t(cfg.sound ? "settings.on" : "settings.off")
      case 2:
        return cfg.theme
      case 3:
        return this.i18n.t(cfg.showUnnamed ? "settings.on" : "settings.off")
      case 4:
        if (this.opts.forceRedact) return "--redact"
        return this.i18n.t(cfg.redact ? "settings.on" : "settings.off")
      default:
        return "⏎"
    }
  }

  private updateSettings(): void {
    const w = this.settingsBox.width ? this.settingsBox.width - 6 : 46
    this.settingsBox.borderColor = colors.rule
    this.settingsBox.backgroundColor = colors.panel
    this.settingsTitle.content = st(bold(fg(colors.accent)(" " + this.i18n.t("settings.title"))))
    this.settingsRule.content = rule(w)
    const labels = [
      "settings.lang",
      "settings.sound",
      "settings.theme",
      "settings.showUnnamed",
      "settings.redact",
      "settings.intro",
    ]
    this.ensureSettingsRows(labels.length)
    for (let i = 0; i < labels.length; i++) {
      const selected = i === this.settingsSel
      const cursor = selected ? fg(colors.cursor)(" ▸ ") : "   "
      const label = fg(selected ? colors.text : colors.dim)(this.i18n.t(labels[i]!))
      const value = fg(colors.accent)(pad(this.settingValue(i), Math.min(18, Math.max(8, w - 33))))
      this.settingsRows[i]!.content = rowLR(st(cursor, label), value, w)
    }
    this.settingsHint.content = st(fg(colors.faint)(" " + this.i18n.t("settings.hint")))
  }

  // --- tema -------------------------------------------------------------------

  private applyTheme(name: string): string {
    const applied = applyTheme(name)
    if (colors.bg) this.renderer.setBackgroundColor(colors.bg)
    return applied
  }
}
