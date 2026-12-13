/**
 * Vista de caza: un objetivo, su señal en grande, la tendencia y
 * todo el contexto para poder buscar mirando la habitación, no la pantalla.
 */

import {
  ASCIIFontRenderable,
  BoxRenderable,
  TextRenderable,
  bold,
  fg,
  type CliRenderer,
} from "@opentui/core"
import type { Store } from "../store"
import { aliasName, type Config } from "../config"
import { coach } from "../coach"
import { BANDS, bandIndex, liveRssi, trendOf } from "../signal"
import type { I18n } from "../i18n"
import { bandColor, colors } from "./theme"
import { ellipsize, widthOf, dotChip, rowLR, signalBar, spark, st } from "./components"

export class HuntView {
  box: BoxRenderable
  private title: TextRenderable
  private coachMsg: TextRenderable
  private coachSub: TextRenderable
  private big: ASCIIFontRenderable
  private unitLine: TextRenderable
  private bar: TextRenderable
  private scale: TextRenderable
  private trendLine: TextRenderable
  private sparkLine: TextRenderable
  private infoLine: TextRenderable
  private hintLine: TextRenderable

  private width = 80
  private lastBigText = ""
  private lastBigColor = ""

  constructor(
    private renderer: CliRenderer,
    private store: Store,
    private i18n: I18n,
    private cfg: Config,
  ) {
    this.box = new BoxRenderable(renderer, {
      id: "hunt-box",
      flexDirection: "column",
      alignItems: "center",
    })

    this.title = new TextRenderable(renderer, { id: "hunt-title" })
    this.title.alignSelf = "stretch"

    this.coachMsg = new TextRenderable(renderer, { id: "hunt-coach-msg" })
    this.coachSub = new TextRenderable(renderer, { id: "hunt-coach-sub" })

    this.big = new ASCIIFontRenderable(renderer, {
      id: "hunt-big",
      text: "···",
      font: "block",
      color: colors.dim,
    })

    this.unitLine = new TextRenderable(renderer, { id: "hunt-unit" })
    this.bar = new TextRenderable(renderer, { id: "hunt-bar" })
    this.scale = new TextRenderable(renderer, { id: "hunt-scale" })
    this.trendLine = new TextRenderable(renderer, { id: "hunt-trend" })
    this.sparkLine = new TextRenderable(renderer, { id: "hunt-spark" })
    this.infoLine = new TextRenderable(renderer, { id: "hunt-info" })
    this.hintLine = new TextRenderable(renderer, { id: "hunt-hint" })

    this.box.add(this.title)
    this.box.add(this.coachMsg)
    this.box.add(this.coachSub)
    this.box.add(this.big)
    this.box.add(this.unitLine)
    this.box.add(this.bar)
    this.box.add(this.scale)
    this.box.add(this.trendLine)
    this.box.add(this.sparkLine)
    this.box.add(this.infoLine)
    this.box.add(this.hintLine)
  }

  layout(width: number, height: number): void {
    this.width = width
    this.box.position = "absolute"
    this.box.left = 1
    this.box.top = 2
    this.box.width = Math.max(20, width - 2)
    this.box.height = Math.max(6, height - 3)
    const margin = height >= 28 ? 1 : 0
    this.box.paddingTop = margin
    this.coachMsg.marginTop = 1
    this.coachSub.marginBottom = margin
    this.hintLine.visible = height >= 23 && width >= 80
    this.big.visible = height >= 21
    this.sparkLine.visible = height >= 17

    this.big.marginTop = margin
    this.unitLine.marginTop = margin
    this.bar.width = Math.max(16, width - 16)
    this.scale.width = Math.max(16, width - 16)
    this.trendLine.marginTop = 1
    this.sparkLine.marginTop = 1
    this.infoLine.marginTop = 1
    this.hintLine.marginTop = 1
  }

  update(): void {
    const w = Math.max(20, this.width - 2)
    const now = Date.now() / 1000
    const hunt = this.store.hunt
    const readings = hunt.readings

    // --- título: nombre del objetivo y estado del enlace
    const id = hunt.targetId!
    const label = this.store.label(id)
    const display = this.cfg.redact
      ? this.i18n.t("redact.device")
      : (aliasName(this.cfg, hunt.targetName) ?? id.slice(0, 10))
    const name = label + " " + display
    const linkColor =
      hunt.link === "live" ? colors.good : hunt.link === "classic" ? colors.warn : colors.faint
    const passive = this.store.passive && !id.startsWith("classic:")
    const right = dotChip(this.i18n.t(passive ? "link.passive" : "link." + hunt.link), linkColor)
    const left = st(
      fg(colors.accent)("Bluetooth Rapaz"),
      fg(colors.rule)("  ─  "),
      bold(fg(colors.text)(ellipsize(name, w - widthOf(right) - 22))),
    )
    this.title.content = rowLR(left, right, w)

    // --- el guía: instrucción grande + contexto de metros
    const advice = coach(readings, now)
    const coachColor = colors[advice.color]
    const waiting = !readings.length && now - hunt.startedAt >= 8
    const msg = this.i18n.t(waiting ? "coach.silent" : advice.messageKey)
    const sub = advice.subKey ? this.i18n.t(advice.subKey) : null
    this.coachMsg.content = st(
      advice.state === "found"
        ? bold(fg(coachColor)("  " + msg + "  "))
        : bold(fg(coachColor)(msg)),
    )
    this.coachSub.content = sub ? st(fg(colors.dim)(sub)) : st()

    // --- señal en grande (mediana de la ventana viva)
    const live = liveRssi(readings, now)
    const barW = Math.max(16, this.width - 16)

    if (live === null) {
      this.setBig("---", colors.faint)
      this.unitLine.content = st(fg(colors.faint)(this.i18n.t("hunt.nosignal")))
      this.bar.content = st(fg(colors.rule)("·".repeat(barW)))
    } else {
      const band = bandIndex(live)
      const color = bandColor(band)
      this.setBig(String(live), color)
      const label = bold(fg(color)(this.i18n.t(BANDS[band]!.key)))
      this.unitLine.content = st(fg(colors.dim)(live + " dBm"), fg(colors.rule)("  ·  "), label)
      this.bar.content = signalBar(live, barW)
    }

    // --- escala de la barra: −100 a la izquierda, −30 a la derecha
    this.scale.content = st(
      fg(colors.faint)("-100"),
      fg(colors.rule)("─".repeat(Math.max(1, barW - 12))),
      fg(colors.faint)("-30 dBm"),
    )

    // --- tendencia
    const trend = trendOf(readings, now)
    const trendColor =
      trend === "warmer"
        ? colors.good
        : trend === "colder"
          ? colors.accent
          : trend === "steady"
            ? colors.dim
            : colors.faint
    this.trendLine.content = st(bold(fg(trendColor)(this.i18n.t("trend." + trend))))

    // --- chispa e info
    this.sparkLine.content = spark(readings, 50)

    const parts: ReturnType<typeof st>[] = []
    const last = readings[readings.length - 1]
    if (last) {
      parts.push(dotChip(this.i18n.t("source." + last.source), sourceColor(last.source)))
      parts.push(
        st(
          fg(colors.faint)(
            this.i18n.t("hunt.freshAgo", { s: Math.max(0, Math.round(now - last.at)) }),
          ),
        ),
      )
    }
    if (hunt.startedAt > 0) {
      const elapsed = Math.max(0, Math.round(now - hunt.startedAt))
      const mm = String(Math.floor(elapsed / 60)).padStart(2, "0")
      const ss = String(elapsed % 60).padStart(2, "0")
      parts.push(st(fg(colors.faint)(this.i18n.t("hunt.elapsed", { m: mm, s: ss }))))
    }
    parts.push(
      st(
        this.store.demo && process.platform !== "darwin"
          ? dotChip(this.i18n.t("hunt.sound.demo"), colors.faint)
          : this.store.soundOn
            ? dotChip(this.i18n.t("hunt.sound.on"), colors.good)
            : dotChip(this.i18n.t("hunt.sound.off"), colors.faint),
      ),
    )
    this.infoLine.content = parts.length > 0 ? joinParts(parts) : st(fg(colors.faint)("…"))

    this.hintLine.content = st(fg(colors.faint)(this.i18n.t("hunt.hint")))
  }

  private setBig(text: string, color: string): void {
    if (text !== this.lastBigText) {
      this.big.text = text
      this.lastBigText = text
    }
    if (color !== this.lastBigColor) {
      this.big.color = color
      this.lastBigColor = color
    }
  }
}

/** Une trozos con separador de punto medio. */
function joinParts(parts: StyledTextLike[]): StyledTextLike {
  let out = parts[0]!
  for (const p of parts.slice(1)) {
    out = st(out, fg(colors.rule)("  ·  "), p)
  }
  return out
}

function sourceColor(src: string): string {
  switch (src) {
    case "link":
      return colors.good
    case "advert":
      return colors.accent
    default:
      return colors.warn
  }
}

type StyledTextLike = ReturnType<typeof st>
