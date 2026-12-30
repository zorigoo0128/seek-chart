import { defaultKillzones, parseKillzones, type KillzoneSettings } from "./indicators/killzones"
import { DEFAULT_TIMEFRAMES, TIMEFRAMES } from "./candles"
import { TOOLS } from "./tools"
import { defaultPosition, type PositionSettings } from "./position"
import { parseWatchlist, type Watchlist } from "./watchlist"

/** Toolbar buttons that are not drawing tools. */
export const TOOLBAR_BUTTONS = [
  { id: "hide", label: "Hide drawings" },
  { id: "undo", label: "Undo" },
  { id: "redo", label: "Redo" },
  { id: "delete", label: "Delete selected" },
  { id: "clear", label: "Remove all drawings" },
]

export const TOOLBAR_IDS = [...TOOLS.map((t) => t.id), ...TOOLBAR_BUTTONS.map((b) => b.id)]

/** A short toolbar to start with; the other tools are switched on in Settings. */
export const DEFAULT_TOOLS = [
  "trend-line",
  "horizontal-line",
  "fib-retracement",
  "brush",
  "rectangle",
  "text",
  "anchored-text",
]

/** Raised when a default changes and saved files should pick it up. */
const VERSION = 2

export const ACTIONS: { id: string; label: string; group: string; keys: string[] }[] = [
  { id: "cursor", label: "Cursor", group: "Commands", keys: [] },
  { id: "lock", label: "Lock current tool (draw continuously)", group: "Commands", keys: [] },
  { id: "hide", label: "Show or hide drawings", group: "Commands", keys: [] },
  { id: "undo", label: "Undo", group: "Commands", keys: ["Mod+KeyZ"] },
  { id: "redo", label: "Redo", group: "Commands", keys: ["Mod+Shift+KeyZ", "Mod+KeyY"] },
  { id: "delete", label: "Delete selected", group: "Commands", keys: ["Delete", "Backspace"] },
  { id: "clear", label: "Remove all drawings", group: "Commands", keys: [] },
  { id: "nextPair", label: "Next pair in the list", group: "Commands", keys: ["Space"] },
  { id: "screenshot", label: "Take screenshot", group: "Commands", keys: ["Mod+Alt+KeyS"] },
  { id: "resetView", label: "Reset chart view", group: "Commands", keys: ["Alt+KeyR"] },
  { id: "sidebar", label: "Show or hide sidebar", group: "Commands", keys: ["Mod+KeyB"] },
  { id: "settings", label: "Open settings", group: "Commands", keys: ["Mod+Comma"] },
  ...TOOLS.map((t) => ({ id: t.id, label: t.label, group: "Drawing tools", keys: t.key ? [t.key] : [] })),
]


export interface ChartAppearance {
  upColor: string
  downColor: string
  borderVisible: boolean
  borderUpColor: string
  borderDownColor: string
  wickUpColor: string
  wickDownColor: string
  gradient: boolean
  backgroundColor: string
  backgroundBottomColor: string
  vertLines: boolean
  vertLineColor: string
  horzLines: boolean
  horzLineColor: string
  crosshairMode: "normal" | "magnet" | "hidden"
  crosshairColor: string
  crosshairOpacity: number
  crosshairStyle: LineKind
  crosshairWidth: number
  showOhlc: boolean
  /** The floating bars on the chart. Opacity is in percent. */
  panelColor: string
  panelOpacity: number
  /** The highlight of everything selected: pair, timeframe and tool. */
  selectedColor: string
  selectedOpacity: number
  /** Vertical lines where a new trading day starts, on intraday timeframes. */
  sessionBreaks: boolean
  sessionColor: string
  sessionOpacity: number
  sessionStyle: LineKind
  sessionWidth: number
  priceLine: boolean
  /** Empty follows the direction of the last candle. */
  priceLineColor: string
  priceLineOpacity: number
  priceLineStyle: LineKind
  priceLineWidth: number
  /** Live bid and ask lines, with the distance between them in the legend. */
  spread: boolean
  bidColor: string
  askColor: string
  /** The lines between the chart and its price and time scales. */
  scaleBorderColor: string
  scaleBorderOpacity: number
  scaleBorderStyle: LineKind
  scaleBorderWidth: number
  /** Empty follows the background. */
  priceTextColor: string
  timeTextColor: string
}

export type LineKind = "solid" | "dotted" | "dashed"

export interface Preferences {
  version: number
  shortcuts: Record<string, string[]>
  timeframes: string[]
  /** Ids of the tools and buttons the toolbar offers. */
  tools: string[]
  chart: ChartAppearance
  /** `null` until the user changes the pair list. */
  watchlist: Watchlist | null
  killzones: KillzoneSettings
  rectangle: RectangleSettings
  position: PositionSettings
  /** The style chosen per drawing tool, and whether that tool is locked. */
  toolStyles: Record<string, ToolStyle>
}

export interface ToolStyle {
  color?: string
  /** In percent. */
  opacity?: number
  width?: number
  lineStyle?: LineKind
  /** Stay armed after each drawing. */
  keep?: boolean
}

export interface RectangleSettings {
  extendLeft: boolean
  extendRight: boolean
  /** The border. */
  color: string
  showBorder: boolean
  fillBackground: boolean
  backgroundColor: string
  /** 0 to 100; higher is more see-through. */
  transparency: number
}

export const defaultRectangle = (): RectangleSettings => ({
  extendLeft: false,
  extendRight: false,
  color: "#9c27b0",
  showBorder: true,
  fillBackground: true,
  backgroundColor: "#9c27b0",
  transparency: 50,
})

export const DEFAULT_CHART: ChartAppearance = {
  upColor: "#26a69a",
  downColor: "#ef5350",
  borderVisible: true,
  borderUpColor: "#26a69a",
  borderDownColor: "#ef5350",
  wickUpColor: "#26a69a",
  wickDownColor: "#ef5350",
  gradient: false,
  backgroundColor: "#131722",
  backgroundBottomColor: "#1e222d",
  vertLines: true,
  vertLineColor: "#1e222d",
  horzLines: true,
  horzLineColor: "#1e222d",
  crosshairMode: "normal",
  crosshairColor: "#758696",
  crosshairOpacity: 100,
  crosshairStyle: "dashed",
  crosshairWidth: 1,
  showOhlc: true,
  panelColor: "#2a2e39",
  panelOpacity: 55,
  selectedColor: "#2962ff",
  selectedOpacity: 30,
  sessionBreaks: false,
  sessionColor: "#2962ff",
  sessionOpacity: 60,
  sessionStyle: "dashed",
  sessionWidth: 1,
  priceLine: true,
  priceLineColor: "",
  priceLineOpacity: 100,
  priceLineStyle: "dashed",
  priceLineWidth: 1,
  spread: true,
  bidColor: "#2962ff",
  askColor: "#f23645",
  scaleBorderColor: "#2a2e39",
  scaleBorderOpacity: 100,
  scaleBorderStyle: "solid",
  scaleBorderWidth: 1,
  priceTextColor: "",
  timeTextColor: "",
}

/** Colors that may be left empty to follow something else. */
const OPTIONAL_COLORS = ["priceLineColor", "priceTextColor", "timeTextColor"]

export const defaultShortcuts = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]]))

export const defaultPreferences = (): Preferences => ({
  version: VERSION,
  shortcuts: defaultShortcuts(),
  timeframes: [...DEFAULT_TIMEFRAMES],
  tools: TOOLBAR_IDS.filter((id) => DEFAULT_TOOLS.includes(id) || TOOLBAR_BUTTONS.some((b) => b.id === id)),
  chart: { ...DEFAULT_CHART },
  watchlist: null,
  killzones: defaultKillzones(),
  rectangle: defaultRectangle(),
  position: defaultPosition(),
  toolStyles: {},
})

/** Copy the saved values that have the right type over the defaults. */
function overlay<T extends object>(defaults: T, saved: unknown): T {
  const out = { ...defaults } as Record<string, unknown>
  const input = (saved ?? {}) as Record<string, unknown>
  for (const key of Object.keys(out)) {
    const value = input[key]
    if (typeof value !== typeof out[key] || value === null) continue
    if (typeof value === "number" && !Number.isFinite(value)) continue
    if (/color$/i.test(key) && !/^#[0-9a-f]{6}$/i.test(value as string)) continue
    out[key] = typeof value === "object" ? overlay(out[key] as object, value) : value
  }
  return out as T
}

/** Read a saved file defensively: anything missing or invalid falls back to the default. */
export function parsePreferences(saved: unknown): Preferences {
  const out = defaultPreferences()
  const input = (saved ?? {}) as Partial<Record<keyof Preferences, unknown>>
  // Version 1 showed every tool in menus and had candle borders off.
  const outdated = input.version !== VERSION

  const shortcuts = (input.shortcuts ?? {}) as Record<string, unknown>
  for (const { id } of ACTIONS) {
    const keys = shortcuts[id]
    if (Array.isArray(keys)) out.shortcuts[id] = keys.filter((k) => typeof k === "string")
  }
  if (Array.isArray(input.timeframes)) {
    const list = TIMEFRAMES.map((t) => t.id as string).filter((id) => (input.timeframes as unknown[]).includes(id))
    if (list.length) out.timeframes = list
  }
  if (Array.isArray(input.tools)) {
    const list = input.tools as unknown[]
    const isTool = (id: string) => TOOLS.some((t) => t.id === id)
    out.tools = TOOLBAR_IDS.filter((id) =>
      outdated && isTool(id) ? DEFAULT_TOOLS.includes(id) : list.includes(id),
    )
  }
  const chart = (input.chart ?? {}) as Record<string, unknown>
  const target = out.chart as unknown as Record<string, unknown>
  // Styles the crosshair offered before it shared the other lines' menu.
  if (chart.crosshairStyle === "largeDashed") chart.crosshairStyle = "dashed"
  if (chart.crosshairStyle === "sparseDotted") chart.crosshairStyle = "dotted"
  for (const key of Object.keys(DEFAULT_CHART)) {
    const value = chart[key]
    if (outdated && key === "borderVisible") continue
    if (typeof value !== typeof target[key]) continue
    const optional = value === "" && OPTIONAL_COLORS.includes(key)
    if (key.endsWith("Color") && !optional && !/^#[0-9a-f]{6}$/i.test(value as string)) continue
    if (/(crosshair|session|priceLine|scaleBorder)Style$/.test(key) && !["solid", "dotted", "dashed"].includes(value as string)) continue
    if (key === "crosshairMode" && !["normal", "magnet", "hidden"].includes(value as string)) continue
    const [min, max] = key.endsWith("Opacity") ? [0, 100] : key.endsWith("Width") ? [1, 4] : [null, null]
    target[key] = min === null ? value : Math.max(min, Math.min(max, Math.round(value as number) || 0))
  }
  out.watchlist = parseWatchlist(input.watchlist)
  out.killzones = parseKillzones(input.killzones)
  out.rectangle = overlay(out.rectangle, input.rectangle)
  out.position = overlay(out.position, input.position)
  const savedStyles = (input.toolStyles ?? {}) as Record<string, Partial<Record<keyof ToolStyle, unknown>> | null>
  for (const [tool, style] of Object.entries(savedStyles)) {
    const { color, opacity, width, lineStyle, keep } = style ?? {}
    out.toolStyles[tool] = {
      ...(typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? { color } : {}),
      ...(typeof opacity === "number" && opacity >= 0 && opacity <= 100 ? { opacity } : {}),
      ...(typeof width === "number" && width >= 1 && width <= 8 ? { width } : {}),
      ...(lineStyle === "solid" || lineStyle === "dotted" || lineStyle === "dashed" ? { lineStyle } : {}),
      ...(keep === true ? { keep } : {}),
    }
  }
  return out
}

/** Give `combo` to one action only. Returns the other actions that lost it. */
export function assignShortcut(shortcuts: Record<string, string[]>, id: string, combo: string) {
  const next: Record<string, string[]> = {}
  const taken: string[] = []
  for (const [action, keys] of Object.entries(shortcuts)) {
    next[action] = keys.filter((k) => k !== combo)
    if (action !== id && next[action].length !== keys.length) taken.push(action)
  }
  next[id] = [combo]
  return { next, taken }
}
