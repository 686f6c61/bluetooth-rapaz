/**
 * Vista de reconocimiento: los dispositivos con nombre mandan (ordenados
 * por señal, fila seleccionada con fondo), y los anónimos de solo UUID
 * van aparte, tras una regla y discretos, para no ahogar la lista.
 */

import { BoxRenderable, TextRenderable, bold, type CliRenderer } from "@opentui/core"
import type { DeviceInfo } from "../protocol"
import { aliasName, type Config } from "../config"
import type { Store } from "../store"
import { bandIndex } from "../signal"
import type { I18n } from "../i18n"
import { bandColor, colors } from "./theme"
import {
  dotChip,
  ellipsize,
  fg,
  highlightBg,
  pad,
  padStart,
  rule,
  signalBar,
  st,
  widthOf,
} from "./components"

const MAX_ROWS = 64
const ANON_BAR_W = 8

/** Etiqueta corta de la fuente de la medida. */
const SOURCE_TAG: Record<string, string> = {
  link: "GATT",
  advert: "BLE",
  classic: "CLS",
}

/** Color del chip de fuente, resuelto en cada repintado (el tema cambia). */
function sourceColor(src: string): string {
  switch (src) {
    case "link":
      return colors.good
    case "advert":
      return colors.accent
    case "classic":
      return colors.warn
    default:
      return colors.dim
  }
}

export class SurveyView {
  box: BoxRenderable
  private title: TextRenderable
  private prompt: TextRenderable
  private header: TextRenderable
  private rows: TextRenderable[] = []
  private anonRule: TextRenderable
  private anonRows: TextRenderable[] = []
  private empty: TextRenderable[] = []
  private width = 80
  private height = 24
  private visible: DeviceInfo[] = []
  private selected = 0
  private waitingForSignal = true

  /** Enter siempre corresponde a la última fila pintada, aunque llegue otro anuncio. */
  confirmSelection(): DeviceInfo | undefined {
    const row = this.visible[this.selected]
    if (!row) return
    this.waitingForSignal = false
    return this.store.devices.get(row.id)
  }

  move(delta: number): void {
    if (this.visible.length) this.waitingForSignal = false
    this.selected = Math.max(0, Math.min(this.visible.length - 1, this.selected + delta))
  }

  constructor(
    private renderer: CliRenderer,
    private store: Store,
    private i18n: I18n,
    private cfg: Config,
  ) {
    // Las filas viven en flujo (columna) dentro del box: los hijos
    // absolute de un Box pierden la posición al cambiar su content,
    // y aquí el content cambia constantemente.
    this.box = new BoxRenderable(renderer, {
      id: "survey-box",
      position: "absolute",
      flexDirection: "column",
    })
    this.title = new TextRenderable(renderer, { id: "survey-title" })
    this.prompt = new TextRenderable(renderer, { id: "survey-prompt" })
    this.header = new TextRenderable(renderer, { id: "survey-header" })
    this.anonRule = new TextRenderable(renderer, { id: "survey-anon-rule" })
    this.box.add(this.title)
    this.box.add(this.prompt)
    this.box.add(this.header)
    // el orden de inserción es el orden visual: filas con nombre, regla
    // de anónimos, filas anónimas, estado vacío — todas creadas ya, y
    // las que sobran se colapsan con visible=false
    this.ensureRows(MAX_ROWS)
    this.box.add(this.anonRule)
    this.ensureAnon(MAX_ROWS)
    this.ensureEmpty(3)
  }

  layout(width: number, height: number): void {
    this.width = width
    this.height = height
    this.box.left = 1
    this.box.top = 2
    this.box.width = Math.max(10, width - 2)
    this.box.height = Math.max(4, height - 3)
  }

  update(): void {
    const w = Math.max(10, this.width - 2)
    const previous = this.visible[this.selected]?.id
    const devices = this.store.sortedDevices(this.cfg.showUnnamed)
    const next = devices.findIndex(d => d.id === previous)
    this.visible = devices
    this.selected = next < 0 ? Math.max(0, Math.min(this.selected, devices.length - 1)) : next
    // Los emparejados sin RSSI pueden llegar antes que los primeros anuncios BLE.
    if (!devices.length) this.waitingForSignal = true
    if (this.waitingForSignal) {
      const firstLive = devices.findIndex(d => d.rssi !== null)
      if (firstLive >= 0) {
        this.selected = firstLive
        this.waitingForSignal = false
      }
    }
    const named = devices.filter(d => d.name !== null)
    const anon = devices.filter(d => d.name === null)

    this.renderTitle(w, devices.length)
    this.renderEmpty(devices.length === 0)

    if (devices.length === 0) {
      for (const r of this.rows) r.visible = false
      for (const r of this.anonRows) r.visible = false
      this.anonRule.visible = false
      return
    }
    for (const e of this.empty) e.visible = false

    // --- ventana: qué trozo de cada sección cabe
    const cap = Math.min(MAX_ROWS, Math.max(1, this.height - 7))
    const sel = this.selected
    const showAnon = anon.length > 0
    const ruleCost = showAnon && cap > 1 ? 1 : 0

    let namedFrom = 0
    let namedTo = named.length
    let anonFrom = 0
    let anonTo = 0

    if (sel < named.length || !showAnon) {
      namedFrom = Math.max(
        0,
        Math.min(sel - Math.floor((cap - ruleCost) / 2), named.length - (cap - ruleCost)),
      )
      namedTo = Math.min(named.length, namedFrom + cap - ruleCost)
      const rest = cap - ruleCost - (namedTo - namedFrom)
      if (showAnon && rest > 0) {
        anonFrom = 0
        anonTo = Math.min(anon.length, rest)
      }
    } else {
      const ctx = Math.max(0, Math.min(3, named.length, cap - ruleCost - 1))
      namedFrom = Math.max(0, named.length - ctx)
      namedTo = named.length
      const anonCap = Math.max(1, cap - ruleCost - ctx)
      anonFrom = Math.max(
        0,
        Math.min(sel - named.length - Math.floor(anonCap / 2), anon.length - anonCap),
      )
      anonTo = Math.min(anon.length, anonFrom + anonCap)
    }

    // --- filas con nombre
    this.ensureRows(namedTo - namedFrom)
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i]!
      const idx = namedFrom + i
      if (idx >= namedTo || idx >= named.length) {
        r.visible = false
        continue
      }
      r.visible = true
      r.content = this.namedRow(named[idx]!, idx === sel, w)
    }

    // --- regla y filas anónimas
    const anonShown = showAnon && anonTo > anonFrom
    this.anonRule.visible = anonShown && ruleCost > 0
    if (anonShown) {
      this.anonRule.content = rule(
        w,
        this.i18n.t("survey.section.anon", { n: anon.length }),
        colors.faint,
        fg(colors.faint)(this.i18n.t("survey.section.anonHint")),
      )
    }
    this.ensureAnon(Math.max(0, anonTo - anonFrom))
    for (let i = 0; i < this.anonRows.length; i++) {
      const r = this.anonRows[i]!
      const idx = anonFrom + i
      if (!anonShown || idx >= anonTo) {
        r.visible = false
        continue
      }
      r.visible = true
      r.content = this.anonRow(anon[idx]!, idx + named.length === sel)
    }
  }

  // --- título y estado vacío ----------------------------------------------

  private renderTitle(w: number, count: number): void {
    const bt = this.i18n.t(this.store.demo ? "bt.demo" : `bt.${this.store.bluetooth}`)
    const btColor =
      this.store.bluetooth === "poweredOn"
        ? colors.good
        : this.store.bluetooth === "unknown"
          ? colors.dim
          : colors.bad
    const right = fg(btColor)(this.i18n.t("survey.count", { n: count, bt }))
    this.title.content = rule(w, this.i18n.t("survey.title"), colors.accent, right)
    const prompt =
      this.store.bluetooth === "poweredOn"
        ? "survey.prompt"
        : this.store.bluetooth === "unauthorized"
          ? "survey.denied"
          : "survey.wait"
    this.prompt.content = st(fg(colors.dim)(" " + ellipsize(this.i18n.t(prompt), w - 1)))
    this.prompt.marginBottom = 1

    if (this.store.bluetooth !== "poweredOn") {
      this.header.content = st(fg(colors.warn)(this.i18n.t("bt." + this.store.bluetooth + ".hint")))
    } else {
      const nameW = this.nameWidth(w)
      const barW = this.barWidth(w)
      const cols =
        "  " +
        pad(this.i18n.t("survey.col.name"), nameW) +
        padStart(this.i18n.t("survey.col.rssi"), 5) +
        " " +
        pad(this.i18n.t("survey.col.signal"), barW) +
        padStart(this.i18n.t("survey.col.trend"), 6) +
        "  " +
        pad(this.i18n.t("survey.col.source"), 6)
      this.header.content = st(fg(colors.faint)(cols))
    }
  }

  private renderEmpty(isEmpty: boolean): void {
    if (!isEmpty) return
    this.ensureEmpty(3)
    this.empty[0]!.content = st(
      fg(colors.dim)(this.i18n.t(this.store.devices.size ? "survey.hidden" : "survey.empty.1")),
    )
    this.empty[1]!.content = st(fg(colors.faint)(this.i18n.t("survey.empty.2")))
    this.empty[2]!.content = st(fg(colors.faint)(this.i18n.t("survey.empty.3")))
    for (const e of this.empty) e.visible = this.store.bluetooth === "poweredOn"
  }

  // --- composición de filas -------------------------------------------------

  private namedRow(d: DeviceInfo, selected: boolean, w: number) {
    const nameW = this.nameWidth(w)
    const barW = this.barWidth(w)
    const displayName = this.cfg.redact
      ? this.store.label(d.id) + " " + this.i18n.t("redact.device")
      : this.store.label(d.id) + " " + (aliasName(this.cfg, d.name) ?? d.id)
    const name = ellipsize(displayName, nameW - 1)
    const rssi = d.smoothed ?? d.rssi
    const band = rssi === null ? 0 : bandIndex(rssi)
    const color = bandColor(band)

    const cursor = selected ? fg(colors.cursor)("▸ ") : "  "
    const namePart = selected ? bold(fg(colors.text)(name)) : fg(colors.text)(name)
    const left = nameW - widthOf(name) - 1
    const kind =
      !this.cfg.redact && d.kind && d.kind !== "unknown" && left >= 8
        ? ellipsize(" · " + this.i18n.kind(d.kind), left)
        : ""
    const kindPart = kind ? fg(colors.faint)(kind) : null
    const gap = " ".repeat(Math.max(1, nameW - widthOf(name) - widthOf(kind)))
    const rssiPart =
      rssi === null
        ? fg(colors.faint)(padStart("—", 5))
        : bold(fg(color)(padStart(String(Math.round(rssi)), 5)))
    const barPart = rssi === null ? fg(colors.faint)("·".repeat(barW)) : signalBar(rssi, barW)
    const peakPart =
      d.peak !== null
        ? fg(colors.dim)(padStart("⇧" + Math.round(d.peak), 6))
        : fg(colors.faint)(padStart("·", 6))
    const src = d.isClassic ? "classic" : d.source
    const srcPart = dotChip(SOURCE_TAG[src] ?? "·", sourceColor(src))

    const content = st(
      cursor,
      namePart,
      kindPart,
      gap,
      rssiPart,
      " ",
      barPart,
      peakPart,
      "  ",
      srcPart,
    )

    if (!selected) return content
    // fila seleccionada: fondo a todo lo ancho, rellenando hasta el borde
    const fill = Math.max(0, w - 1 - widthOf(content))
    const padded = st(content, " ".repeat(fill))
    return highlightBg(padded, colors.selBg)
  }

  private anonRow(d: DeviceInfo, selected: boolean) {
    const short = this.cfg.redact
      ? this.store.label(d.id)
      : this.store.label(d.id) + " " + ellipsize(d.id, 10)
    const rssi = d.smoothed ?? d.rssi
    const rssiPart =
      rssi === null
        ? fg(colors.faint)(padStart("—", 5))
        : fg(colors.dim)(padStart(String(Math.round(rssi)), 5))
    const barPart =
      rssi === null ? fg(colors.faint)("·".repeat(ANON_BAR_W)) : signalBar(rssi, ANON_BAR_W)
    const cursor = selected ? fg(colors.cursor)("▸ ") : "  "
    const idPart = selected ? fg(colors.text)(short) : fg(colors.faint)(short)
    const gap = " ".repeat(Math.max(1, this.nameWidth(this.width - 2) - widthOf(short)))
    return st(cursor, idPart, gap, rssiPart, " ", barPart)
  }

  // --- geometría --------------------------------------------------------------

  private barWidth(w: number): number {
    return w >= 100 ? 16 : w >= 70 ? 14 : 10
  }

  private nameWidth(w: number): number {
    const fixed = 2 + 5 + 1 + this.barWidth(w) + 6 + 2 + 7
    return Math.max(14, Math.min(56, w - fixed))
  }

  private ensureRows(n: number): void {
    while (this.rows.length < Math.min(n, MAX_ROWS)) {
      const r = new TextRenderable(this.renderer, { id: `survey-row-${this.rows.length}` })
      this.rows.push(r)
      this.box.add(r)
    }
  }

  private ensureAnon(n: number): void {
    while (this.anonRows.length < Math.min(Math.max(n, 1), MAX_ROWS)) {
      const r = new TextRenderable(this.renderer, {
        id: `survey-anon-${this.anonRows.length}`,
      })
      this.anonRows.push(r)
      this.box.add(r)
    }
  }

  private ensureEmpty(n: number): void {
    while (this.empty.length < n) {
      const e = new TextRenderable(this.renderer, { id: `survey-empty-${this.empty.length}` })
      this.empty.push(e)
      this.box.add(e)
    }
  }
}
