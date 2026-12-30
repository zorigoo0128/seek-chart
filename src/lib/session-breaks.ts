import type {
  IChartApi,
  IPrimitivePaneRenderer,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts"

import { tradingDay } from "./session"
import type { Candle } from "./types"

export interface BreakStyle {
  visible: boolean
  color: string
  width: number
  dash: "solid" | "dotted" | "dashed"
}

/** Vertical lines between trading days, painted behind the candles. */
export class SessionBreaks implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private update: () => void = () => {}
  private style: BreakStyle = { visible: false, color: "#000", width: 1, dash: "solid" }

  constructor(private bars: () => Candle[]) {}

  attached({ chart, requestUpdate }: SeriesAttachedParameter<Time>) {
    this.chart = chart as IChartApi
    this.update = requestUpdate
  }

  detached() {
    this.chart = null
  }

  apply(style: BreakStyle) {
    this.style = style
    this.update()
  }

  paneViews() {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const range = this.chart?.timeScale().getVisibleLogicalRange()
        if (!this.style.visible || !range) return
        const scale = this.chart!.timeScale()
        const bars = this.bars()
        const from = Math.max(1, Math.floor(range.from))
        const to = Math.min(bars.length - 1, Math.ceil(range.to))
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          const { color, width, dash } = this.style
          context.save()
          context.strokeStyle = color
          context.lineWidth = width
          context.setLineDash(dash === "solid" ? [] : dash === "dotted" ? [width, width * 2] : [width * 6, width * 4])
          context.beginPath()
          for (let i = from; i <= to; i++) {
            if (tradingDay(bars[i].time) === tradingDay(bars[i - 1].time)) continue
            const a = scale.logicalToCoordinate((i - 1) as Logical)
            const b = scale.logicalToCoordinate(i as Logical)
            if (a === null || b === null) continue
            const x = Math.round((a + b) / 2) + (width % 2) / 2
            context.moveTo(x, 0)
            context.lineTo(x, mediaSize.height)
          }
          context.stroke()
          context.restore()
        })
      },
    }
    return [{ zOrder: () => "bottom" as const, renderer: () => renderer }]
  }
}
