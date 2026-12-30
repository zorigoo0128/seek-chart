/** Which style choices change how a tool's drawings look. */
export interface StyleOptions {
  color: boolean
  width: boolean
  lineStyle: boolean
}

/** Colored by their own levels, or not configurable at all. */
const NO_COLOR = /^(fib-(retracement|channel|time-zone|speed-resistance-fan|speed-resistance-arcs|wedge)|trend-based-fib-.*|regression-trend|gann-.*|signpost|bar-pattern|.*volume-profile)$/

/** Fills, markers and text without an outline to thicken. */
const NO_WIDTH = [
  "highlighter", "parallel-channel", "regression-trend", "trend-based-fib-time", "gann-square-fixed", "gann-square",
  "arrow-marker", "arrow-mark-up", "arrow-mark-down", "text", "note", "price-note", "pin", "table", "comment",
  "price-label", "signpost", "bar-pattern", "fixed-range-volume-profile", "anchored-volume-profile",
]

/** Drawn with a thickness but always as a solid line. */
const NO_LINE_STYLE = [
  "brush", "triangle-pattern", "position-forecast", "ghost-feed", "sector", "price-range", "date-range",
  "date-and-price-range", "callout", "flag-mark", "long-position", "short-position",
]

export function styleOptions(kind: string): StyleOptions {
  const width = !NO_WIDTH.includes(kind)
  return { color: !NO_COLOR.test(kind), width, lineStyle: width && !NO_LINE_STYLE.includes(kind) }
}
