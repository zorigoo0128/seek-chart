import type { Instrument } from "./types"

export const STATS = [
  { id: "tpPriceOffset", label: "Target: price distance", on: true },
  { id: "tpPercentOffset", label: "Target: percent", on: true },
  { id: "tpTickOffset", label: "Target: tick offset", on: true },
  { id: "tpAmount", label: "Target: account value", on: true },
  { id: "tpPL", label: "Target: profit", on: false },
  { id: "slPriceOffset", label: "Stop: price distance", on: true },
  { id: "slPercentOffset", label: "Stop: percent", on: true },
  { id: "slTickOffset", label: "Stop: tick offset", on: true },
  { id: "slAmount", label: "Stop: account value", on: true },
  { id: "slPL", label: "Stop: loss", on: false },
  { id: "openClosePL", label: "Open or closed PnL", on: true },
  { id: "qty", label: "Lot size", on: true },
  { id: "riskRewardRatio", label: "Risk/reward ratio", on: true },
] as const

export type StatId = (typeof STATS)[number]["id"]

export interface PositionSettings {
  stopColor: string
  targetColor: string
  textColor: string
  fontSize: number
  compactStats: boolean
  /** The dashed arrow from the entry to where the price is now. */
  priceArrow: boolean
  positionStats: Record<StatId, boolean>
  /** In USD. */
  accountUsd: number
  riskPercent: number
  leverage: number
}

export const defaultPosition = (): PositionSettings => ({
  stopColor: "#f23645",
  targetColor: "#089981",
  textColor: "#ffffff",
  fontSize: 12,
  compactStats: false,
  priceArrow: true,
  positionStats: Object.fromEntries(STATS.map((s) => [s.id, s.on])) as Record<StatId, boolean>,
  accountUsd: 1000,
  riskPercent: 1,
  leverage: 100,
})

/** What the sizing needs to know about the instrument. */
export interface Market {
  /** Units in one lot. */
  contract: number
  /** USD for one unit of the quote currency. */
  rate: number
}

export function contractSize(instrument: Instrument) {
  if (instrument.type === "CURRENCY") return 100_000
  if (instrument.type === "METAL") return instrument.name.startsWith("XAG") ? 5000 : 100
  return 1
}

/** The pair whose price turns the quote currency into USD. `null` if none is needed or offered. */
export function conversionPair(name: string, instruments: Instrument[]) {
  const quote = name.split("_")[1]
  if (!quote || quote === "USD") return null
  const has = (n: string) => instruments.some((i) => i.name === n)
  if (has(`${quote}_USD`)) return { name: `${quote}_USD`, invert: false }
  if (has(`USD_${quote}`)) return { name: `USD_${quote}`, invert: true }
  return null
}

/** Lots to trade so that hitting the stop loses the chosen share of the account, within the leverage. */
export function positionSize(
  s: Pick<PositionSettings, "accountUsd" | "riskPercent" | "leverage">,
  market: Market,
  entry: number,
  stopDistance: number,
) {
  const riskUsd = (s.accountUsd * s.riskPercent) / 100
  const byRisk = stopDistance > 0 ? riskUsd / (stopDistance * market.rate) : Infinity
  const byLeverage = entry > 0 ? (s.accountUsd * s.leverage) / (entry * market.rate) : Infinity
  const units = Math.min(byRisk, byLeverage)
  return { lots: Number.isFinite(units) ? units / market.contract : 0, capped: byLeverage < byRisk }
}
