import type { DrawingLabel } from "lightweight-charts-drawing"

import { STATS, type PositionSettings, type StatId } from "../position"

const number = (v: number, digits: number) =>
  v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })

/**
 * Position labels: the quantity is in lots, and money is in USD even when the
 * pair is priced in another currency (`rate` is USD for one unit of it).
 * `undefined` keeps the library's text.
 */
export function labelFor(
  label: DrawingLabel,
  style: Partial<PositionSettings> | undefined,
  rate: number,
): string | undefined {
  if (label.id === "position-middle") return label.text.replace("Qty:", "Lots:")
  if (label.id !== "position-target" && label.id !== "position-stop") return undefined

  const target = label.id === "position-target"
  const prefix = target ? "tp" : "sl"
  const on = (stat: string) => {
    const id = `${prefix}${stat}` as StatId
    return style?.positionStats?.[id] ?? STATS.find((s) => s.id === id)!.on
  }
  const compact = !!style?.compactStats
  let text = ""
  const add = (part: string, separator: string) => {
    text += (text ? separator : "") + part
  }
  const distance = number(label.distance, label.digits)
  if (on("PriceOffset")) add(compact ? distance : `${target ? "Target" : "Stop"}: ${distance}`, "")
  if (on("PercentOffset")) add(text ? `(${label.percent.toFixed(3)}%)` : `${label.percent.toFixed(3)}%`, " ")
  // The library counts the smallest price steps, which are tenths of a pip.
  if (on("TickOffset")) add((label.ticks / 10).toLocaleString("en-US", { maximumFractionDigits: 1 }), " ")
  const amount = number(label.amount * rate, 2)
  if (on("Amount")) add(compact ? amount : `Amount: ${amount}`, compact ? " " : ", ")
  const pnl = number(label.pnl * rate, 2)
  if (on("PL")) add(compact ? pnl : `PnL: ${pnl}`, compact ? " " : ", ")
  return text
}
