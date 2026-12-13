/**
 * Portada: el ave rapaz, el nombre en grande, la versión y una precarga
 * animada mientras la radio despierta. Se esfuma sola cuando hay
 * dispositivos a la vista (o con cualquier tecla).
 */

import { ASCIIFontRenderable, BoxRenderable, TextRenderable, bold, fg } from "@opentui/core"
import type { CliRenderer } from "@opentui/core"
import type { Store } from "../store"
import type { I18n } from "../i18n"
import { VERSION } from "../version"
import { colors } from "./theme"
import { st } from "./components"

/** El pájaro de la portada, tal cual lo dibujó su autor.
 * (Los renglones que acaban en barra llevan un espacio final: una barra
 * inmediatamente antes del backtick de cierre lo escaparía.) */
const BIRD = [
  String.raw`  __________`,
  String.raw` / ___  ___ \ `,
  String.raw`/ / @ \/ @ \ \ `,
  String.raw`\ \___/\___/ /\ `,
  String.raw` \____\/____/||`,
  String.raw` /     /\\\\\//`,
  String.raw`|     |\\\\\\ `,
  String.raw` \      \\\\\\ `,
  String.raw`   \______/\\\\ `,
  String.raw`    _||_||_`,
]

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const

/** Duración del llenado de la barra, en ms. */
const FILL_MS = 1250
/** Tiempo mínimo de portada, en ms. */
export const SPLASH_MIN_MS = 1400
/** Techo de la portada cuando no aparece nada, en ms. */
export const SPLASH_MAX_MS = 3000

export class SplashView {
  box: BoxRenderable
  private birdLines: TextRenderable[] = []
  private big: ASCIIFontRenderable
  private titleLine: TextRenderable
  private tagLine: TextRenderable
  private progress: TextRenderable
  private statusLine: TextRenderable
  private skipLine: TextRenderable
  private frame = 0
  /** En reposición no se auto-retira: se cierra con escape. */
  replay = false

  constructor(
    renderer: CliRenderer,
    private store: Store,
    private i18n: I18n,
  ) {
    this.box = new BoxRenderable(renderer, {
      id: "splash-box",
      position: "absolute",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 200,
      ...(colors.bg ? { backgroundColor: colors.bg } : {}),
    })

    // una línea del ave por renderable: el \n dentro de un chunk no rompe
    for (let i = 0; i < BIRD.length; i++) {
      const t = new TextRenderable(renderer, { id: `splash-bird-${i}` })
      this.birdLines.push(t)
      this.box.add(t)
    }

    this.big = new ASCIIFontRenderable(renderer, {
      id: "splash-big",
      text: "RAPAZ",
      font: "huge",
      color: colors.accent,
    })
    this.titleLine = new TextRenderable(renderer, { id: "splash-title" })
    this.tagLine = new TextRenderable(renderer, { id: "splash-tag" })
    this.progress = new TextRenderable(renderer, { id: "splash-progress" })
    this.statusLine = new TextRenderable(renderer, { id: "splash-status" })
    this.skipLine = new TextRenderable(renderer, { id: "splash-skip" })

    this.box.add(this.big)
    this.box.add(this.titleLine)
    this.box.add(this.tagLine)
    this.box.add(this.progress)
    this.box.add(this.statusLine)
    this.box.add(this.skipLine)
  }

  layout(width: number, height: number): void {
    this.box.left = 0
    this.box.top = 0
    this.box.width = width
    this.box.height = height
    this.big.font = height >= 30 && width >= 70 ? "huge" : "block"
    this.big.visible = height >= 24 && width >= 45
    this.tagLine.visible = width >= 48
    this.bird = height >= 18 ? BIRD : []
    for (let i = 0; i < this.birdLines.length; i++) {
      this.birdLines[i]!.visible = i < this.bird.length
    }
    // márgenes justos: el pájaro es grande y debe caber entero
    this.big.marginTop = 1
    this.titleLine.marginTop = 1
    this.tagLine.marginTop = 0
    this.progress.marginTop = 1
    this.statusLine.marginTop = height === 24 ? 0 : 1
    this.skipLine.marginTop = 0
  }

  private bird: string[] = BIRD

  update(elapsedMs: number): void {
    this.frame++
    this.big.color = colors.accent
    this.box.backgroundColor = colors.bg ?? colors.panel

    // todas las líneas al mismo ancho: si no, el centrado por línea
    // desalinea el dibujo columna a columna
    const birdW = Math.max(...this.bird.map(l => l.length))
    for (let i = 0; i < this.bird.length; i++) {
      this.birdLines[i]!.content = st(fg(colors.accent2)(this.bird[i]!.padEnd(birdW)))
    }

    this.titleLine.content = st(
      bold(fg(colors.text)("Bluetooth Rapaz ")),
      fg(colors.dim)("v" + VERSION),
      this.store.demo ? fg(colors.accent2)("  [DEMO]") : null,
    )
    this.tagLine.content = st(fg(colors.faint)(this.i18n.t("app.tagline")))

    // barra de progreso: llena en FILL_MS y se queda llena
    const width = 30
    const frac = Math.max(0, Math.min(1, elapsedMs / FILL_MS))
    const filled = Math.round(frac * width)
    const bar =
      "█".repeat(Math.max(0, filled - 1)) + (filled > 0 ? "▌" : "") + "·".repeat(width - filled)
    this.progress.content = st(fg(colors.accent)(bar))

    const devices = this.store.devices.size
    const msg =
      devices > 0
        ? this.i18n.t("splash.found", { n: devices })
        : elapsedMs < 1000
          ? this.i18n.t("splash.radio")
          : this.i18n.t("splash.scan")
    const spinner = SPINNER[this.frame % SPINNER.length] ?? "⠋"
    this.statusLine.content = st(fg(colors.accent)(spinner), fg(colors.dim)("  " + msg))

    this.skipLine.content = st(
      fg(colors.faint)(this.i18n.t(this.replay ? "splash.back" : "splash.skip")),
    )
  }
}
