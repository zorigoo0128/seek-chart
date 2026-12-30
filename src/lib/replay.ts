/**
 * Bar replay: the chart shows history only up to a chosen moment (`until`, in
 * seconds), the same for every pair and timeframe.
 */
import { TIMEFRAMES, type Timeframe } from "./candles"
import type { Candle } from "./types"

export const SPEEDS = [1, 2, 5, 10]

export interface Replay {
  /** `null` until a bar has been selected. */
  until: number | null
  selecting: boolean
  playing: boolean
  /** Bars per second while playing. */
  speed: number
}

export const startReplay = (): Replay => ({ until: null, selecting: true, playing: false, speed: 1 })

/** When the bar that opened at `time` closes. */
export function barEnd(time: number, tf: Timeframe) {
  if (tf.id !== "M") return time + tf.seconds
  // Months differ in length. OANDA opens them at 17:00 New York the day before.
  const shift = 3 * 3600
  const date = new Date((time + shift) * 1000)
  date.setUTCMonth(date.getUTCMonth() + 1)
  return date.getTime() / 1000 - shift
}

/** A timeframe to build a still-open bar from: the finest that needs 500 at most. */
export function finerThan(tf: Timeframe) {
  return TIMEFRAMES.find((t) => t.seconds < tf.seconds && tf.seconds / t.seconds <= 500) ?? null
}

/** One candle covering all of `parts`, which must not be empty. */
export function combine(time: number, parts: Candle[]): Candle {
  return {
    time,
    open: parts[0].open,
    high: Math.max(...parts.map((c) => c.high)),
    low: Math.min(...parts.map((c) => c.low)),
    close: parts[parts.length - 1].close,
    volume: parts.reduce((sum, c) => sum + c.volume, 0),
  }
}

/** The first candle that was not completely shown at `until`. */
export function nextBar(candles: Candle[], tf: Timeframe, until: number) {
  return candles.find((c) => barEnd(c.time, tf) > until) ?? null
}

type Fetch = (granularity: string, count: number, range: { to?: number; from?: number }) => Promise<Candle[]>

/**
 * History as it looked at `until`. A bar that was still open then is rebuilt
 * from finer ones, so nothing later than `until` leaks into it.
 */
export async function historyUntil(fetch: Fetch, tf: Timeframe, until: number, count: number) {
  const bars = await fetch(tf.id, count, { to: until })
  const last = bars.at(-1)
  if (!last || barEnd(last.time, tf) <= until) return bars
  bars.pop()
  const finer = finerThan(tf)
  if (finer) {
    const parts = (await fetch(finer.id, 500, { from: last.time })).filter((c) => barEnd(c.time, finer) <= until)
    if (parts.length) bars.push(combine(last.time, parts))
  }
  return bars
}
