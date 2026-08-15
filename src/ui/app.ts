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
  private height = 24
  private helpVisible = false
  private settingsVisible = false
  private settingsSel = 0
  private wasHunting = false
  private splashActive = true
  private splashStart = Date.now()
  private splashReplay = false

  constructor(
    private renderer: CliRenderer,
    private store: Store,
    private i18n: I18n,
    private opts: AppOptions,
  ) {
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
    this.height = height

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

    const hw = Math.min(70, width - 6)
    const hh = Math.min(15, height - 4)
    this.helpBox.left = Math.max(1, Math.floor((width - hw) / 2))
    this.helpBox.top = Math.max(1, Math.floor((height - hh) / 2))
    this.helpBox.width = hw
    this.helpBox.height = hh

    const sw = Math.min(56, width - 6)
    const sh = Math.min(12, height - 4)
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
        elapsed >= SPLASH_MIN_MS &&
        (this.store.devices.size > 0 || elapsed >= SPLASH_MAX_MS)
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
    // cualquier tecla retira la portada (menos q, que apaga)
    if (this.splashActive) {
      if (key.name === "q") {
        this.opts.onQuit()
        return
      }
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

    // la ayuda se cierra con cualquier tecla
    if (this.helpVisible) {
      if (key.name === "?" || key.name === "/" || key.name === "escape") this.helpVisible = false
      this.update()
      return
    }

    switch (key.name) {
      case "q":
        this.opts.onQuit()
        return
      case "i":
        this.i18n.toggle()
        this.opts.config.lang = this.i18n.lang
        saveConfig(this.opts.config)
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
        this.toggleSound()
        break
      case "escape":
        if (this.store.hunting) this.store.stopHunt()
        break
      case "return":
      case "linefeed":
        if (!this.store.hunting) {
          const devices = this.store.sortedDevices()
          const idx = Math.min(this.store.selected, devices.length - 1)
          const device = devices[idx]
          if (device) {
            this.store.startHunt(device)
            // respeta el sonido configurado al empezar la caza
            if (this.opts.config.sound && !this.store.soundOn) this.toggleSound()
          }
        }
        break
      case "j":
      case "down":
        if (!this.store.hunting) {
          const n = this.store.sortedDevices().length
          this.store.selected = Math.min(n - 1, this.store.selected + 1)
        }
        break
      case "k":
      case "up":
        if (!this.store.hunting) {
          this.store.selected = Math.max(0, this.store.selected - 1)
        }
        break
    }
    this.update()
  }

  private toggleSound(): void {
    this.store.toggleSound()
    this.opts.config.sound = this.store.soundOn
    saveConfig(this.opts.config)
  }

  // --- cabecera y pie --------------------------------------------------------

  private updateHeaderFooter(): void {
    const w = this.width - 2
    const title = bold(fg(colors.accent)("BLUETOOTH RAPAZ"))
    const tagline = fg(colors.faint)(this.i18n.t("app.tagline"))
    const demoTag = this.opts.demo ? fg(colors.accent2)("[" + this.i18n.t("demo.banner") + "]") : null

    const bt = this.i18n.t(`bt.${this.store.bluetooth}`)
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

    const fits =
      widthOf(title) + 2 + widthOf(tagline) + 2 + widthOf(demoTag) + widthOf(right) + 2 < w
    const left = fits
      ? st(title, fg(colors.rule)("  ─  "), tagline, demoTag)
      : st(title, demoTag ? fg(colors.rule)("  ─  ") : null, demoTag)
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
    const keys = keyRow(pairs)
    const padTotal = Math.max(0, this.width - widthOf(keys))
    this.footer.content = st(fg(colors.faint)(" ".repeat(Math.floor(padTotal / 2))), keys)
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
      case "q":
        this.opts.onQuit()
        return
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
        this.store.toggleSound()
        cfg.sound = this.store.soundOn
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
        cfg.redact = !cfg.redact
        break
      case 5: // ver la portada (acción, no toggle)
        this.settingsVisible = false
        this.splashActive = true
        this.splashReplay = true
        this.splashStart = Date.now()
        return
    }
    saveConfig(cfg)
  }

  private settingValue(i: number): string {
    const cfg = this.opts.config
    switch (i) {
      case 0:
        return this.i18n.lang
      case 1:
        return this.i18n.t(cfg.sound ? "settings.on" : "settings.off")
      case 2:
        return cfg.theme
      case 3:
        return this.i18n.t(cfg.showUnnamed ? "settings.on" : "settings.off")
      case 4:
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
      const value = fg(colors.accent)(pad(this.settingValue(i), 18))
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
