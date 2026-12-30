import type { IChartApi } from "lightweight-charts"

import { isLight, rgba } from "./colors"
import type { ChartAppearance } from "./preferences"

/**
 * The chart as drawn (candles, session breaks, price line, drawings, scales),
 * plus the lines and legend the app lays over it. No toolbars or sidebar.
 */
export function captureChart(
  chart: IChartApi,
  cssWidth: number,
  look: ChartAppearance,
  title: string,
  ohlc: { text: string; color: string } | null,
) {
  const source = chart.takeScreenshot(true, false)
  const canvas = document.createElement("canvas")
  canvas.width = source.width
  canvas.height = source.height
  const context = canvas.getContext("2d")!
  // Filled first, in case the chart leaves its background see-through.
  context.fillStyle = look.backgroundColor
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0)

  const scale = source.width / cssWidth
  context.scale(scale, scale)
  const width = cssWidth
  const height = source.height / scale
  const right = width - chart.priceScale("right").width()
  const bottom = height - chart.timeScale().height()

  const line = look.scaleBorderWidth
  context.strokeStyle = rgba(look.scaleBorderColor, look.scaleBorderOpacity)
  context.lineWidth = line
  context.setLineDash(
    look.scaleBorderStyle === "solid" ? [] : look.scaleBorderStyle === "dotted" ? [line, line] : [line * 3, line * 3],
  )
  context.beginPath()
  context.moveTo(right + line / 2, 0)
  context.lineTo(right + line / 2, bottom)
  context.moveTo(0, bottom + line / 2)
  context.lineTo(width, bottom + line / 2)
  context.stroke()

  context.textBaseline = "top"
  context.font = "600 13px Inter, system-ui, sans-serif"
  context.fillStyle = isLight(look.backgroundColor) ? "#000000" : "#ffffff"
  context.fillText(title, 12, 12)
  if (ohlc) {
    const after = 12 + context.measureText(title).width + 12
    context.font = "12px Inter, system-ui, sans-serif"
    context.fillStyle = ohlc.color
    context.fillText(ohlc.text, after, 13)
  }
  return canvas
}
