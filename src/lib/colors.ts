const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** The color with an opacity given in percent. */
export function withOpacity(hex: string, percent: number) {
  return `rgb(${channels(hex).join(" ")} / ${percent}%)`
}

/** What a see-through color looks like on an opaque one. */
export function blend(top: string, percent: number, bottom: string) {
  const under = channels(bottom)
  const mixed = channels(top).map((c, i) => Math.round((c * percent + under[i] * (100 - percent)) / 100))
  return `#${mixed.map((c) => c.toString(16).padStart(2, "0")).join("")}`
}

/** Whether dark text reads better than light text on this color. */
export function isLight(hex: string) {
  const [r, g, b] = channels(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b > 140
}

/** The form the chart library understands. */
export function rgba(hex: string, percent: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${percent / 100})`
}

/** `#rrggbb` with an opacity in percent; fully opaque colors stay six digits. */
export function hexAlpha(hex: string, percent: number) {
  if (percent >= 100) return hex
  return hex + Math.round((Math.max(0, percent) * 255) / 100).toString(16).padStart(2, "0")
}

/** The color and opacity of `#rrggbb` or `#rrggbbaa`; `null` for any other form. */
export function splitAlpha(value: string | undefined) {
  const match = /^(#[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(value ?? "")
  if (!match) return null
  return { color: match[1], opacity: match[2] ? Math.round((parseInt(match[2], 16) * 100) / 255) : 100 }
}

const GRAYS = ["#ffffff", "#d1d4dc", "#b2b5be", "#9598a1", "#787b86", "#5d606b", "#434651", "#2a2e39", "#131722", "#000000"]
const HUES = ["#f23645", "#ff9800", "#ffeb3b", "#4caf50", "#089981", "#00bcd4", "#2962ff", "#673ab7", "#9c27b0", "#e91e63"]

/** The color menu's grid: grays, the main hues, then each hue from light to dark. */
export const SWATCHES = [
  GRAYS,
  HUES,
  ...[25, 45, 65].map((percent) => HUES.map((hue) => blend(hue, percent, "#ffffff"))),
  ...[80, 62, 45].map((percent) => HUES.map((hue) => blend(hue, percent, "#000000"))),
]
