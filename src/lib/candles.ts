import type { Candle } from "./types"

/** Every granularity OANDA offers from one minute up. */
export const TIMEFRAMES = [
  { id: "M1", label: "1m", seconds: 60 },
  { id: "M2", label: "2m", seconds: 120 },
  { id: "M4", label: "4m", seconds: 240 },
  { id: "M5", label: "5m", seconds: 300 },
  { id: "M10", label: "10m", seconds: 600 },
  { id: "M15", label: "15m", seconds: 900 },
  { id: "M30", label: "30m", seconds: 1800 },
  { id: "H1", label: "1h", seconds: 3600 },
  { id: "H2", label: "2h", seconds: 7200 },
  { id: "H3", label: "3h", seconds: 10800 },
  { id: "H4", label: "4h", seconds: 14400 },
  { id: "H6", label: "6h", seconds: 21600 },
  { id: "H8", label: "8h", seconds: 28800 },
  { id: "H12", label: "12h", seconds: 43200 },
  { id: "D", label: "D", seconds: 86400 },
  { id: "W", label: "W", seconds: 604800 },
  { id: "M", label: "M", seconds: 2592000 },
] as const

/** The ones on the top bar until the user chooses others. */
export const DEFAULT_TIMEFRAMES: string[] = ["M1", "M5", "M15", "M30", "H1", "H4", "D", "W", "M"]

export type Timeframe = (typeof TIMEFRAMES)[number]

/**
 * Apply a live price to the newest candle. Returns the candle to draw, or null
 * if the price is older than what is shown. New candles are counted from the
 * previous one, which keeps OANDA's alignment (4h and daily bars do not start
 * at midnight UTC). Month lengths vary, so monthly bars are left to the server.
 */
export function applyPrice(last: Candle, tf: Timeframe, time: number, mid: number): Candle | null {
  if (time < last.time) return null
  const steps = tf.id === "M" ? 0 : Math.floor((time - last.time) / tf.seconds)
  if (steps > 0) {
    const open = last.time + steps * tf.seconds
    return { time: open, open: mid, high: mid, low: mid, close: mid, volume: 1 }
  }
  return { ...last, high: Math.max(last.high, mid), low: Math.min(last.low, mid), close: mid }
}

/** Merge two candle lists by time; entries in `newer` win. */
export function mergeCandles(older: Candle[], newer: Candle[]): Candle[] {
  const byTime = new Map(older.map((c) => [c.time, c]))
  for (const c of newer) byTime.set(c.time, c)
  return [...byTime.values()].sort((a, b) => a.time - b.time)
}

/**
 * What "Change interval" understands, as in TradingView: a bare number or
 * "m" is minutes, then h, d and w. A capital M is months.
 */
export function parseInterval(input: string): Timeframe | null {
  const match = /^(\d*)\s*([a-z]?)$/i.exec(input.trim())
  if (!match || !(match[1] || match[2])) return null
  const count = match[1] ? Number(match[1]) : 1
  const unit = match[2]
  if (unit === "M") return count === 1 ? byId("M") : null
  const seconds = { "": 60, m: 60, h: 3600, d: 86400, w: 604800 }[unit.toLowerCase()]
  return seconds ? (TIMEFRAMES.find((t) => t.id !== "M" && t.seconds === count * seconds) ?? null) : null
}

export const byId = (id: string) => TIMEFRAMES.find((t) => t.id === id) ?? null

/** The gap between ask and bid in pips. A pip is one digit above the last one quoted. */
export function spreadPips(bid: number, ask: number, precision: number) {
  return ((ask - bid) * 10 ** (precision - 1)).toFixed(1)
}
