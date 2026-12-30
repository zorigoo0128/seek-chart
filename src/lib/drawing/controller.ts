import type { IChartApi, ISeriesApi } from "lightweight-charts"
import {
  defaultStyleFor,
  DrawingManager,
  findOverlaySpec,
  setDefaultStyleOverride,
  type OHLC,
} from "lightweight-charts-drawing"

import { hexAlpha, splitAlpha } from "../colors"
import { defaultPosition, positionSize, type Market, type PositionSettings } from "../position"
import { defaultRectangle, type LineKind, type RectangleSettings, type ToolStyle } from "../preferences"
import { styleOptions, type StyleOptions } from "./caps"
import { INVISIBLE, textBox, type TextBox } from "./text-layout"
import { labelFor } from "./labels"
import { hitsBox, type Box } from "./marquee"
import { migrateDrawings } from "./migrate"

const HISTORY = 100

type Drawing = ReturnType<DrawingManager["drawings"]>[number]
type Cell = Parameters<DrawingManager["setTableCellText"]>[1]

/** Copied drawings, with where they were on screen. Kept across pairs and timeframes. */
let clipboard: {
  instrument: string
  anchor: { x: number; y: number; price: number }
  items: { drawing: Drawing; points: { x: number; y: number }[]; stop: number; profit: number }[]
} | null = null

interface Coords {
  timeToBarIndex: (time: Drawing["points"][number]["time"]) => number | null
  barIndexToTime: (index: number) => Drawing["points"][number]["time"] | null
  timeToX: (time: Drawing["points"][number]["time"]) => number | null
  xToTime: (x: number) => Drawing["points"][number]["time"] | null
  priceToY: (price: number) => number | null
  yToPrice: (y: number) => number | null
}

export interface TextRequest {
  id: string
  /** Set when editing a table cell. */
  cell?: Cell
  at: { x: number; y: number }
  value: string
  isNew: boolean
}

/** What the settings button of the style bar edits. */
export type Inspected =
  | { kind: "rectangle"; id: string | null; settings: RectangleSettings }
  | {
      kind: "position"
      id: string | null
      settings: PositionSettings
      /** Only for a placed position. */
      levels: { side: "long" | "short"; entry: number; stop: number; target: number } | null
      lots: number | null
      capped: boolean
    }

export interface LevelPrices {
  entry: number
  stop: number
  target: number
}

export interface ControllerState {
  /** "cursor" or a tool id from the catalog. */
  tool: string
  keepTool: boolean
  hidden: boolean
  ready: boolean
  /** What the style bar shows for the selected drawings or the armed tool. */
  color: string | null
  opacity: number
  width: number | null
  lineStyle: LineKind
  options: StyleOptions
  selected: number
  count: number
  canUndo: boolean
  canRedo: boolean
  editing: TextRequest | null
  inspected: Inspected | null
}

const isPosition = (kind: string) => kind === "long-position" || kind === "short-position"

export type ToolStyles = Record<string, ToolStyle>

export type StyleChange = Omit<ToolStyle, "keep">

/** The style last chosen for each tool, used for its new drawings. */
let styles: ToolStyles = {}
let anchoredArmed = false

/** Anchored text is the text tool underneath, but has its own style. */
const toolKey = (kind: string, anchored: boolean) => (kind === "text" && anchored ? "anchored-text" : kind)

const MEASURE = "date-and-price-range"

/** Settings for new rectangles and positions, and the instrument they are sized for. */
const own = { rectangle: defaultRectangle(), position: defaultPosition() }
let market: Market = { contract: 100_000, rate: 1 }

const NO_BORDER = "#00000000"

/** `color` stays the chosen border color; the drawing's own color hides it. */
function rectangleStyle(settings: RectangleSettings) {
  return { ...settings, color: settings.showBorder ? settings.color : NO_BORDER, borderColor: settings.color }
}

/** The library sizes in the quote currency, so the USD account is converted for it. */
function positionStyle(settings: PositionSettings) {
  return {
    ...settings,
    accountSize: settings.accountUsd / market.rate,
    lotSize: market.contract,
    qtyPrecision: "2",
  }
}

/**
 * The library always draws a dashed arrow on a position, so it is taken out of the
 * scenes of the positions that have it switched off.
 */
function hidePriceArrows(manager: DrawingManager) {
  const internal = manager as unknown as { list: Drawing[]; shown: (d: Drawing) => boolean }
  const scenes = manager.scenes.bind(manager)
  manager.scenes = (width, height) => {
    const out = scenes(width, height)
    // One scene per visible drawing, in order, plus a lock mark after a selected locked one.
    let index = 0
    for (const d of internal.list.filter((d) => internal.shown(d))) {
      const entry = out[index]
      if (!entry) break
      if (isPosition(d.kind) && (d.style as unknown as Partial<PositionSettings>).priceArrow === false) {
        // Its only inert lines and paths are the arrow's shaft and head.
        entry.scene = entry.scene.filter((item) => !((item.t === "line" || item.t === "path") && item.inert))
      }
      index += entry.selected && d.locked ? 2 : 1
    }
    return out
  }
}

/**
 * Left of the first bar, the library turns a point of the chart into a time
 * counted from the newest bar, skipping no weekends, which lands among the bars.
 * Count from the first bar, as it does when drawing that time.
 */
function extrapolatePast(manager: DrawingManager, bars: () => OHLC[]) {
  const { chart, coords } = manager as unknown as { chart: IChartApi; coords: Coords }
  const xToTime = coords.xToTime
  coords.xToTime = (x) => {
    const list = bars()
    const logical = chart.timeScale().coordinateToLogical(x)
    if (logical === null || logical >= -0.5 || list.length < 2) return xToTime(x)
    // The usual width of a bar, as the library measures it.
    const gaps = list.slice(-50).flatMap((b, i, all) => (i ? [(b.time as number) - (all[i - 1].time as number)] : []))
    const width = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]
    return ((list[0].time as number) + Math.round(logical) * width) as ReturnType<Coords["xToTime"]>
  }
}

setDefaultStyleOverride((kind) => {
  const defaults = (findOverlaySpec(kind)?.defaults ?? {}) as Record<string, unknown>
  const chosen = styles[toolKey(kind, anchoredArmed)] ?? {}
  const style = stylePatch(kind, chosen, defaults)
  if (kind === "rectangle") Object.assign(style, rectangleStyle(own.rectangle))
  if (isPosition(kind)) Object.assign(style, positionStyle(own.position))
  return style as never
})

function colorPatch(kind: string, color: string, current: Record<string, unknown>) {
  const patch: Record<string, unknown> = { color }
  // Shapes fill with their own colour; keep it in step with the outline.
  if (current.backgroundColor && current.backgroundColor === current.color) patch.backgroundColor = color
  if (kind === "text" || kind === "price-note") patch.textColor = color
  return patch
}

/** The chosen style in the library's terms, leaving out what this kind cannot show. */
function stylePatch(kind: string, change: StyleChange, current: Record<string, unknown>) {
  const options = styleOptions(kind)
  const patch: Record<string, unknown> = {}
  if (options.width && change.width) patch.width = change.width
  if (options.lineStyle && change.lineStyle) patch.lineStyle = change.lineStyle
  // A rectangle's color is its fill, which has its own settings.
  if (kind === "rectangle" || !options.color) return patch
  if (change.color || change.opacity !== undefined) {
    const now = splitAlpha(current.color as string | undefined) ?? { color: "#2962ff", opacity: 100 }
    Object.assign(patch, colorPatch(kind, hexAlpha(change.color ?? now.color, change.opacity ?? now.opacity), current))
  }
  return patch
}

/**
 * Connects lightweight-charts-drawing to the app: per-pair saving, undo and
 * redo, anchored text, text entry and the state the toolbar shows.
 */
export class DrawingController {
  private manager: DrawingManager
  private instrument = ""
  private ready = false
  /** The Shift+drag measurement: never saved, gone when it loses the selection. */
  private measuring = false
  private measureId: string | null = null
  private holdMeasure = false
  private anchoredTool = false
  private editing: TextRequest | null = null
  private saved = "[]"
  private undoStack: string[] = []
  private redoStack: string[] = []
  private pointerDown = false
  private loading = false
  private pasting = false
  /** Where a brush or highlighter stroke started, to tell a click from a drag. */
  private dot: { x: number; y: number } | null = null
  /** Whether Shift, Cmd or Ctrl is down, as of the last pointer event. */
  private modified = false
  private timer: number | undefined
  private off: (() => void)[] = []
  /** A double click asked for a drawing's settings: its dialog, or the style menu. */
  onOpenSettings?: (menu: "dialog" | "style") => void

  constructor(
    private chart: IChartApi,
    series: ISeriesApi<"Candlestick">,
    bars: () => OHLC[],
    private onState: (state: ControllerState) => void,
    private onSave: (instrument: string, drawings: unknown[]) => void,
    private onStyles: (styles: ToolStyles, rectangle: RectangleSettings) => void,
  ) {
    // Keys are handled by the app, so that they can be rebound.
    this.manager = new DrawingManager(chart, series, {
      bars,
      keyboard: false,
      dragToPlace: true,
      formatLabel: (label) =>
        labelFor(label, this.manager?.get(label.drawingId!)?.style as Partial<PositionSettings>, market.rate),
    })
    const m = this.manager
    // With a mouse the library grabs a shape by its inside only once it is
    // selected. Always allow it, so that hover and drag moves it. A modifier
    // still reaches the chart, to measure or select an area over a shape.
    // The library has no option for this.
    const internal = m as unknown as { hitTopmost: (point: unknown, fills: boolean, touch: boolean) => unknown }
    const hit = internal.hitTopmost.bind(m)
    internal.hitTopmost = (point, fills, touch) => hit(point, fills || !this.modified, touch)
    hidePriceArrows(m)
    this.openSettingsOnDoubleClick(m)
    extrapolatePast(m, bars)
    this.off = [
      m.on("change", () => this.schedule()),
      m.on("gestureEnd", () => this.schedule()),
      m.on("selection", (ids) => {
        const id = this.measureId
        if (id && !this.holdMeasure && !ids.includes(id)) {
          this.measureId = null
          // Not from inside the library's own event.
          queueMicrotask(() => m.get(id) && m.remove(id))
        }
        this.changed()
      }),
      m.on("add", (d) => {
        // The library leaves the drawing of a locked tool unselected. Select it,
        // so that the style bar changes the one just drawn.
        if (m.tool() && !this.measuring && !this.pasting && !this.loading) queueMicrotask(() => m.get(d.id) && m.select([d.id]))
        if (!this.measuring || d.kind !== MEASURE) return
        this.measuring = false
        this.measureId = d.id
        queueMicrotask(() => {
          m.setTool(null)
          if (m.get(d.id)) m.select([d.id])
        })
      }),
      m.on("tool", (kind) => {
        if (!kind) {
          this.anchoredTool = anchoredArmed = false
          this.measuring = false
        }
        this.changed()
      }),
      m.on("visibility", () => this.changed()),
      m.on("textEdit", (d, at) => {
        const isNew = !d.text
        // The anchored-text tool is the text tool with the result pinned to the screen.
        if (isNew && this.anchoredTool && !d.anchored) m.toggleAnchored(d.id)
        this.editing = { id: d.id, at, value: d.text ?? "", isNew }
        this.changed()
      }),
      m.on("tableEdit", (d, cell, box) => {
        const rows = (d.style as { cells?: string[][] }).cells
        const value = rows?.[cell[0]]?.[cell[1]] ?? ""
        this.editing = { id: d.id, cell, at: { x: box.left, y: box.top }, value, isNew: false }
        this.changed()
      }),
    ]
    window.addEventListener("pointerdown", this.press, true)
    window.addEventListener("pointermove", this.grab, true)
    window.addEventListener("pointerup", this.release, true)
    window.addEventListener("pointercancel", this.release, true)
  }

  /** The library only answers a double click on text, to type into it. */
  private openSettingsOnDoubleClick(manager: DrawingManager) {
    const internal = manager as unknown as {
      onDoubleClick: (event: MouseEvent) => void
      hitTopmost: (point: unknown, fills: boolean, touch: boolean) => { drawing: Drawing } | null
      panePoint: (event: MouseEvent) => unknown
    }
    const typing = internal.onDoubleClick.bind(manager)
    internal.onDoubleClick = (event) => {
      const d = manager.tool() ? undefined : internal.hitTopmost(internal.panePoint(event), true, false)?.drawing
      // Text and table drawings keep their double click for typing.
      if (!d || d.kind === "table" || d.id === this.measureId || findOverlaySpec(d.kind)?.textEditable) return typing(event)
      event.stopPropagation()
      manager.select([d.id])
      if (d.kind === "rectangle" || isPosition(d.kind)) this.onOpenSettings?.("dialog")
      else this.onOpenSettings?.("style")
    }
  }

  destroy() {
    this.commit()
    window.removeEventListener("pointerdown", this.press, true)
    window.removeEventListener("pointermove", this.grab, true)
    window.removeEventListener("pointerup", this.release, true)
    window.removeEventListener("pointercancel", this.release, true)
    this.off.forEach((off) => off())
    this.manager.destroy()
  }

  // --- loading ---

  /** Switch instrument. Editing stays off until its drawings are loaded. */
  reset(instrument: string) {
    this.commit()
    this.editing = null
    this.instrument = instrument
    this.ready = false
    this.undoStack = []
    this.redoStack = []
    market = { contract: market.contract, rate: 1 }
    this.measureId = null
    this.manager.setTool(null)
    this.restore("[]")
  }

  load(instrument: string, drawings: unknown) {
    if (instrument !== this.instrument) return
    this.restore(JSON.stringify(migrateDrawings(drawings)))
    this.ready = true
    this.changed()
  }

  // --- commands ---

  setTool(tool: string) {
    if (!this.ready) return
    this.anchoredTool = anchoredArmed = tool === "anchored-text"
    this.measuring = false
    this.manager.setStayInDrawingMode(!!styles[toolKey(tool, this.anchoredTool)]?.keep)
    const kind = tool === "cursor" ? null : this.anchoredTool ? "text" : tool
    if (kind) this.manager.select([])
    this.manager.setTool(kind as never)
    this.changed()
  }

  /** Arm the temporary measurement for the pointer gesture that is starting. */
  startMeasure() {
    if (!this.ready || this.manager.tool() || this.manager.hoveredId() !== null) return
    this.manager.select([])
    this.manager.setStayInDrawingMode(false)
    this.measuring = true
    this.manager.setTool(MEASURE as never)
  }

  /** Run `draw` with no selection handles showing. */
  withoutSelection<T>(draw: () => T): T {
    const selected = [...this.manager.selection()]
    this.holdMeasure = true
    this.manager.select([])
    try {
      return draw()
    } finally {
      this.manager.select(selected)
      this.holdMeasure = false
    }
  }

  /** What gets saved and undone: everything but the temporary measurement. */
  private exportDrawings() {
    const json = this.manager.exportJSON()
    if (!this.measureId) return json
    return JSON.stringify((JSON.parse(json) as { id: string }[]).filter((d) => d.id !== this.measureId))
  }

  /** The tool the style bar is about: the armed one, or else the first selected drawing's. */
  private barTool() {
    const tool = this.manager.tool()
    if (tool) return toolKey(tool, this.anchoredTool)
    const first = this.manager.selection()[0]
    const d = first ? this.manager.get(first) : undefined
    return d ? toolKey(d.kind, !!d.anchored) : null
  }

  /** Lock that one tool, so that it stays armed after each drawing. */
  toggleKeepTool() {
    const key = this.barTool()
    if (!key) return
    styles = { ...styles, [key]: { ...styles[key], keep: !styles[key]?.keep } }
    if (this.manager.tool() && !this.measuring) this.manager.setStayInDrawingMode(!!styles[key].keep)
    this.onStyles(styles, own.rectangle)
    this.changed()
  }

  toggleHidden() {
    this.manager.setDrawingsVisible(!this.manager.drawingsVisible())
  }

  /** Show the drawings again if the button for it was removed. */
  showDrawings() {
    if (!this.manager.drawingsVisible()) this.toggleHidden()
  }

  resetView() {
    this.chart.priceScale("right").applyOptions({ autoScale: true })
    this.chart.timeScale().resetTimeScale()
  }

  setStyle(change: StyleChange) {
    // The choice belongs to the tools of the selected drawings, or else the armed one.
    const tool = this.manager.tool()
    const selected = this.manager.selection().map((id) => this.manager.get(id)!)
    const keys = selected.length
      ? selected.filter((d) => d.id !== this.measureId).map((d) => toolKey(d.kind, !!d.anchored))
      : tool
        ? [toolKey(tool, this.anchoredTool)]
        : []
    for (const key of keys) styles = { ...styles, [key]: { ...styles[key], ...change } }

    // A rectangle's color is its fill; thickness and line style are its border's.
    const fill: Partial<RectangleSettings> = {
      ...(change.color && { backgroundColor: change.color, fillBackground: true }),
      ...(change.opacity !== undefined && { transparency: 100 - change.opacity, fillBackground: true }),
    }
    const border = !!(change.width || change.lineStyle)
    if (keys.includes("rectangle")) {
      own.rectangle = { ...own.rectangle, ...fill, ...(border && { showBorder: true }) }
    }
    if (keys.length) this.onStyles(styles, own.rectangle)

    for (const d of selected) {
      const current = { ...defaultStyleFor(d.kind), ...d.style } as unknown as Record<string, unknown>
      const patch = stylePatch(d.kind, change, current)
      if (d.kind === "rectangle") {
        Object.assign(patch, fill)
        if (border && current.showBorder === false) {
          Object.assign(patch, { showBorder: true, color: current.borderColor })
        }
      }
      this.manager.update({ ...d, style: { ...d.style, ...patch } } as Drawing)
    }
    // Sliders and color pickers report many values; they make one undo step.
    this.schedule(500)
  }

  /** The drawing under the pointer, if any. */
  hovering() {
    return this.manager.hoveredId() !== null
  }

  /**
   * A right click: the pane point under it, or `null` outside the plot. As on
   * TradingView, a click on a drawing outside the selection selects it.
   */
  contextAt(event: MouseEvent) {
    const internal = this.manager as unknown as {
      panePoint: (event: MouseEvent) => { x: number; y: number }
      hitTopmost: (point: unknown, fills: boolean, touch: boolean) => { drawing: Drawing } | null
    }
    const point = internal.panePoint(event)
    const pane = this.chart.paneSize()
    if (point.x < 0 || point.y < 0 || point.x > pane.width || point.y > pane.height) return null
    const id = this.manager.tool() ? undefined : internal.hitTopmost(point, true, false)?.drawing.id
    if (id && !this.manager.selection().includes(id)) this.manager.select([id])
    return point
  }

  canPaste() {
    return this.ready && !!clipboard
  }

  copySelected() {
    const coords = (this.manager as unknown as { coords: Coords }).coords
    const pane = this.chart.paneSize()
    const items: NonNullable<typeof clipboard>["items"] = []
    let anchor: { x: number; y: number; price: number } | undefined
    for (const id of this.manager.selection()) {
      const d = this.manager.get(id)
      if (!d || id === this.measureId) continue
      const points = d.points.map((p) => ({ x: coords.timeToX(p.time) ?? 0, y: coords.priceToY(p.price) ?? 0 }))
      const first = d.anchored ? { x: d.anchored.x * pane.width, y: d.anchored.y * pane.height } : points[0]
      if (!first) continue
      anchor ??= { ...first, price: coords.yToPrice(first.y) ?? d.points[0]?.price ?? 0 }
      // A position keeps its stop and target as price distances; note their height too.
      const style = d.style as unknown as { stopLevel?: number; profitLevel?: number }
      const height = (distance = 0) =>
        isPosition(d.kind) ? Math.abs((coords.priceToY(d.points[0].price + distance) ?? 0) - points[0].y) : 0
      items.push({ drawing: structuredClone(d), points, stop: height(style.stopLevel), profit: height(style.profitLevel) })
    }
    if (anchor) clipboard = { instrument: this.instrument, anchor, items }
  }

  /**
   * Put the copied drawings at `at`, in pane coordinates, and select them. On
   * the pair they came from they keep their price distances; on another pair,
   * where prices differ, they keep their shape on screen.
   */
  paste(at: { x: number; y: number }) {
    if (!this.ready || !clipboard) return
    const coords = (this.manager as unknown as { coords: Coords }).coords
    const pane = this.chart.paneSize()
    const price = coords.yToPrice(at.y)
    if (price === null) return
    const { anchor, items } = clipboard
    const same = clipboard.instrument === this.instrument
    const dx = at.x - anchor.x
    const dy = at.y - anchor.y
    const ids: string[] = []
    this.commit()
    this.pasting = true
    for (const item of items) {
      const { id: _, ...drawing } = structuredClone(item.drawing)
      if (drawing.anchored) {
        drawing.anchored = { x: drawing.anchored.x + dx / pane.width, y: drawing.anchored.y + dy / pane.height }
      } else {
        const points = drawing.points.map((p, i) => ({
          ...p,
          time: coords.xToTime(item.points[i].x + dx),
          price: same ? price + (p.price - anchor.price) : coords.yToPrice(item.points[i].y + dy),
        }))
        if (points.some((p) => p.time === null || p.price === null)) continue
        drawing.points = points as Drawing["points"]
      }
      if (isPosition(drawing.kind) && !same) {
        const entry = drawing.points[0].price
        const y = coords.priceToY(entry) ?? at.y
        const distance = (height: number) => Math.abs((coords.yToPrice(y - height) ?? entry) - entry)
        const style = drawing.style as unknown as Partial<PositionSettings>
        drawing.style = {
          ...drawing.style,
          stopLevel: distance(item.stop),
          profitLevel: distance(item.profit),
          ...(style.accountUsd && { accountSize: style.accountUsd / market.rate, lotSize: market.contract }),
        } as Drawing["style"]
      }
      ids.push(this.manager.add({ ...drawing, locked: false } as Parameters<DrawingManager["add"]>[0]))
    }
    this.pasting = false
    this.manager.select(ids)
    this.schedule()
  }

  /** Move the selected drawings left or right by `bars`. */
  nudge(bars: number) {
    const coords = (this.manager as unknown as { coords: Coords }).coords
    let moved = false
    for (const id of this.manager.selection()) {
      const d = this.manager.get(id)
      if (!d || d.locked || id === this.measureId) continue
      if (d.anchored) {
        // Pinned to the screen: move by the width of a bar.
        const step = (bars * this.chart.timeScale().options().barSpacing) / this.chart.paneSize().width
        this.manager.update({ ...d, anchored: { ...d.anchored, x: d.anchored.x + step } } as Drawing)
      } else {
        const points = d.points.map((p) => {
          const index = coords.timeToBarIndex(p.time)
          const from = index === null ? null : coords.barIndexToTime(index)
          const to = index === null ? null : coords.barIndexToTime(index + bars)
          // By the difference, so that a point between two bars stays between.
          return from === null || to === null ? p : { ...p, time: ((p.time as number) + (to as number) - (from as number)) as typeof p.time }
        })
        this.manager.update({ ...d, points } as Drawing)
      }
      moved = true
    }
    // Presses in quick succession make one undo step.
    if (moved) this.schedule(500)
  }

  /** Add the drawings that touch `box`, in pane coordinates, to the selection. */
  selectArea(box: Box) {
    if (!this.ready) return
    const before = [...this.manager.selection()]
    // Without a selection there is exactly one scene for each visible drawing, in order.
    this.manager.select([])
    const { width, height } = this.chart.paneSize()
    const scenes = this.manager.scenes(width, height)
    const shown = this.manager.drawings().filter((d) => !d.hidden)
    const hit =
      this.manager.drawingsVisible() && scenes.length === shown.length
        ? shown.filter((_, i) => hitsBox(scenes[i].scene, box)).map((d) => d.id)
        : []
    this.manager.select([...new Set([...before, ...hit])])
  }

  /** The saved settings of rectangles and positions. */
  setDefaults(rectangle: RectangleSettings, position: PositionSettings, toolStyles: ToolStyles) {
    styles = toolStyles
    own.rectangle = rectangle
    own.position = position
    this.changed()
  }

  /** Sizing facts of the current instrument, applied to its positions without an undo step. */
  setMarket(next: Market) {
    market = next
    if (!this.ready) return
    this.commit()
    this.loading = true
    for (const d of this.manager.drawings()) {
      if (!isPosition(d.kind)) continue
      const style = d.style as unknown as Partial<PositionSettings>
      if (!style.accountUsd) continue
      this.manager.update({
        ...d,
        style: { ...d.style, accountSize: style.accountUsd / market.rate, lotSize: market.contract },
      } as Drawing)
    }
    this.saved = this.exportDrawings()
    this.loading = false
    this.changed()
  }

  /** Apply settings to one drawing; new drawings are covered by `setDefaults`. */
  applySettings(id: string, settings: RectangleSettings | PositionSettings, levels?: LevelPrices) {
    const d = this.manager.get(id)
    if (!d) return
    if (!isPosition(d.kind)) {
      this.manager.update({ ...d, style: { ...d.style, ...rectangleStyle(settings as RectangleSettings) } } as Drawing)
    } else {
      const style: Record<string, unknown> = { ...d.style, ...positionStyle(settings as PositionSettings) }
      let points = d.points
      if (levels) {
        style.stopLevel = Math.abs(levels.entry - levels.stop)
        style.profitLevel = Math.abs(levels.target - levels.entry)
        points = d.points.map((p) => ({ ...p, price: levels.entry })) as typeof points
      }
      this.manager.update({ ...d, points, style } as Drawing)
    }
    this.schedule()
  }

  private inspect(): Inspected | null {
    const selection = this.manager.selection()
    const d = selection.length === 1 ? this.manager.get(selection[0]) : undefined
    const kind = d?.kind ?? (selection.length ? null : this.manager.tool())
    if (!kind) return null
    if (kind === "rectangle") {
      const settings = { ...own.rectangle }
      const style = (d?.style ?? {}) as unknown as Record<string, unknown>
      if (d) for (const key of Object.keys(settings)) if (style[key] !== undefined) Object.assign(settings, { [key]: style[key] })
      if (d) {
        settings.color = (style.borderColor as string | undefined) ?? d.style.color
        settings.showBorder = style.showBorder !== false
        if (style.backgroundColor === undefined) settings.backgroundColor = settings.color
      }
      return { kind: "rectangle", id: d?.id ?? null, settings }
    }
    if (!isPosition(kind)) return null
    const settings = { ...own.position }
    if (!d) return { kind: "position", id: null, settings, levels: null, lots: null, capped: false }
    const style = d.style as unknown as Record<string, unknown>
    for (const key of Object.keys(settings)) if (style[key] !== undefined) Object.assign(settings, { [key]: style[key] })
    const side = kind === "long-position" ? "long" : "short"
    const sign = side === "long" ? 1 : -1
    const entry = d.points[0].price
    const stopDistance = (style.stopLevel as number | undefined) ?? 0
    const targetDistance = (style.profitLevel as number | undefined) ?? 0
    const size = positionSize(settings, market, entry, stopDistance)
    return {
      kind: "position",
      id: d.id,
      settings,
      levels: { side, entry, stop: entry - sign * stopDistance, target: entry + sign * targetDistance },
      lots: size.lots,
      capped: size.capped,
    }
  }

  escape() {
    if (this.editing) this.finishText(null)
    else if (this.manager.tool()) this.manager.setTool(null)
    else this.manager.select([])
  }

  deleteSelected() {
    for (const id of this.manager.selection()) {
      if (!this.manager.get(id)?.locked) this.manager.remove(id)
    }
  }

  clear() {
    if (this.ready) this.manager.clear()
  }

  undo() {
    this.travel(this.undoStack, this.redoStack)
  }

  redo() {
    this.travel(this.redoStack, this.undoStack)
  }

  /** Show in the drawing what has been typed so far. Not an undo step yet. */
  typeText(value: string) {
    const d = this.editing && !this.editing.cell ? this.manager.get(this.editing.id) : undefined
    if (!d) return
    // These two lay nothing out for an empty text, leaving no place to type.
    const text = value || (d.kind === "price-note" || d.kind === "pin" ? INVISIBLE : "")
    if (text !== d.text) this.manager.update({ ...d, text } as Drawing)
  }

  /** Where the drawing being typed into has its text, in chart pixels. */
  textBox(value: string): TextBox | null {
    const id = this.editing?.id
    const shown = this.manager.drawings().filter((d) => !d.hidden)
    const index = shown.findIndex((d) => d.id === id)
    if (index < 0) return null
    const { width, height } = this.chart.paneSize()
    const scene = this.manager.scenes(width, height)[index]?.scene
    return scene ? textBox(scene, value) : null
  }

  /** Whether the drawing being typed into can show more than one line. */
  multiline() {
    return !!this.editing && this.manager.get(this.editing.id)?.kind !== "note"
  }

  /** `null` cancels. A new drawing left without text is removed. */
  finishText(value: string | null) {
    const request = this.editing
    if (!request) return
    this.editing = null
    const d = this.manager.get(request.id)
    if (d && request.cell) {
      if (value !== null) this.manager.setTableCellText(d.id, request.cell, value)
      this.manager.endTableEdit()
    } else if (d) {
      const text = (value ?? request.value).replace(INVISIBLE, "").trim()
      if (!text) this.manager.remove(d.id)
      else if (text !== d.text) this.manager.update({ ...d, text } as Drawing)
    }
    this.schedule()
    this.changed()
  }

  // --- history ---

  private press = (e: PointerEvent) => {
    this.pointerDown = true
    this.modified = e.shiftKey || e.metaKey || e.ctrlKey
    const tool = this.manager.tool()
    const onChart = this.chart.chartElement().contains(e.target as Node)
    this.dot = onChart && e.button === 0 && tool && findOverlaySpec(tool)?.freehand ? { x: e.clientX, y: e.clientY } : null
  }

  /**
   * The library drags only a drawing that was selected before the press. Let
   * the first press move it too. This runs before the library sees the move,
   * and reaches into it as it has no option for this.
   */
  private grab = (e: PointerEvent) => {
    this.modified = e.shiftKey || e.metaKey || e.ctrlKey
    if (!this.pointerDown) return
    const { gesture } = this.manager as unknown as { gesture: { canDrag: boolean } | null }
    if (gesture) gesture.canDrag = true
  }

  private release = (e: PointerEvent) => {
    this.pointerDown = false
    const start = this.dot
    this.dot = null
    // The library drops a stroke of a single point. Give a plain click a second
    // one, as far away as its sampling needs, so that it leaves a dot.
    if (start && e.type === "pointerup" && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 2) {
      document.dispatchEvent(
        new PointerEvent("pointermove", { pointerId: e.pointerId, clientX: start.x + 2, clientY: start.y }),
      )
    }
    this.schedule()
  }

  /** Record one undo step once a gesture has finished. */
  private schedule(delay = 0) {
    this.changed()
    if (this.loading) return
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => {
      if (!this.pointerDown && !this.editing) this.commit()
    }, delay)
  }

  private commit() {
    window.clearTimeout(this.timer)
    if (!this.ready) return
    const next = this.exportDrawings()
    if (next === this.saved) return
    this.undoStack = [...this.undoStack, this.saved].slice(-HISTORY)
    this.redoStack = []
    this.saved = next
    this.onSave(this.instrument, JSON.parse(next))
    this.changed()
  }

  private restore(json: string) {
    this.loading = true
    this.manager.importJSON(json)
    this.saved = this.exportDrawings()
    this.loading = false
    this.changed()
  }

  private travel(from: string[], to: string[]) {
    this.commit()
    const next = from.pop()
    if (next === undefined) return
    to.push(this.saved)
    this.restore(next)
    this.onSave(this.instrument, JSON.parse(this.saved))
  }

  private changed() {
    const selection = this.manager.selection()
    const first = selection.length ? this.manager.get(selection[0]) : undefined
    const tool = this.manager.tool()
    const kind = first?.kind ?? tool
    const style = (kind ? { ...defaultStyleFor(kind), ...first?.style } : {}) as unknown as Record<string, unknown>
    const fill = kind === "rectangle"
    const paint = splitAlpha((fill ? (style.backgroundColor ?? style.borderColor) : style.color) as string | undefined)
    const key = this.barTool()
    this.onState({
      tool: !tool ? "cursor" : this.anchoredTool ? "anchored-text" : tool,
      keepTool: !!(key && styles[key]?.keep),
      hidden: !this.manager.drawingsVisible(),
      ready: this.ready,
      color: paint?.color ?? null,
      opacity: fill ? 100 - ((style.transparency as number | undefined) ?? 50) : (paint?.opacity ?? 100),
      width: (style.width as number | undefined) ?? null,
      lineStyle: (style.lineStyle as LineKind | undefined) ?? "solid",
      options: styleOptions(kind ?? ""),
      selected: selection.length,
      count: this.manager.drawings().length,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      editing: this.editing,
      inspected: this.inspect(),
    })
  }
}
