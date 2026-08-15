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
import { coach, type CoachColor } from "../coach"
import { BANDS, bandIndex, isFresh, liveRssi, trendOf } from "../signal"
import type { I18n } from "../i18n"
import { colors } from "./theme"
import { dotChip, rowLR, signalBar, spark, st } from "./components"

const BAND_VIEW_COLORS = [colors.good, colors.good, colors.warn, colors.hot, colors.bad]

const COACH_COLORS: Record<CoachColor, string> = {
  good: colors.good,
  bad: colors.bad,
  warn: colors.warn,
  dim: colors.dim,
  accent: colors.accent,
}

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
    this.box.position = "absolute"
    this.box.left = 1
    this.box.top = 2
    this.box.width = Math.max(20, width - 2)
    this.box.height = Math.max(6, height - 3)
    this.box.paddingTop = 1

    this.big.marginTop = 1
    this.unitLine.marginTop = 1
    this.bar.width = Math.max(16, width - 16)
    this.scale.width = Math.max(16, width - 16)
    this.trendLine.marginTop = 1
    this.sparkLine.marginTop = 1
    this.infoLine.marginTop = 1
    this.hintLine.marginTop = 1
  }

  update(): void {
    const w = this.box.width ?? 80
    const now = Date.now() / 1000
    const hunt = this.store.hunt
    const readings = hunt.readings

    // --- título: nombre del objetivo y estado del enlace
    const device = this.store.targetDevice()
    const rawName = aliasName(this.cfg, hunt.targetName ?? device?.name ?? null) ?? "…"
    const name =
      this.cfg.redact && rawName !== "…"
        ? device?.kind && device.kind !== "unknown"
          ? device.kind
          : this.i18n.t("redact.device")
        : rawName
    const linkColor =
      hunt.link === "live" ? colors.good : hunt.link === "classic" ? colors.warn : colors.faint
    const left = st(
      fg(colors.accent)("Bluetooth Rapaz"),
      fg(colors.rule)("  ─  "),
      bold(fg(colors.text)(name)),
    )
    const right = dotChip(this.i18n.t("link." + hunt.link), linkColor)
    this.title.content = rowLR(left, right, w)

    // --- el guía: instrucción grande + contexto de metros
    const advice = coach(readings, now, name)
    const coachColor = COACH_COLORS[advice.color]
    const msg = this.i18n.t(advice.messageKey, advice.params)
    const sub = advice.subKey ? this.i18n.t(advice.subKey, advice.params) : null
    this.coachMsg.content = st(
      advice.state === "found" ? bold(fg(coachColor)("  " + msg + "  ")) : bold(fg(coachColor)(msg)),
    )
    this.coachSub.content = sub ? st(fg(colors.dim)(sub)) : st()
    this.coachMsg.marginTop = 1
    this.coachSub.marginBottom = 1

    // --- señal en grande (mediana de la ventana viva)
    const live = liveRssi(readings, now)
    const fresh = isFresh(readings, now)
    const barW = this.bar.width ?? 40

    if (live === null) {
      this.setBig("···", colors.faint)
      this.unitLine.content = st(fg(colors.faint)(this.i18n.t("hunt.nosignal")))
      this.bar.content = st(fg(colors.rule)("·".repeat(barW)))
    } else {
      const band = bandIndex(live)
      const color = BAND_VIEW_COLORS[band] ?? colors.dim
      this.setBig(String(live), color)
      const label = fresh
        ? bold(fg(color)(this.i18n.t(BANDS[band]!.key)))
        : fg(colors.warn)(this.i18n.t("hunt.nosignal"))
      this.unitLine.content = st(
        fg(colors.dim)("dBm"),
        fg(colors.rule)("  ·  "),
        label,
      )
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
        this.store.soundOn
          ? dotChip(this.i18n.t("hunt.sound.on"), colors.good)
          : dotChip(this.i18n.t("hunt.sound.off"), colors.faint),
      ),
    )
    this.infoLine.content =
      parts.length > 0 ? joinParts(parts) : st(fg(colors.faint)("…"))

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
