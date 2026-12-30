import type { IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from "lightweight-charts"

import { isLight } from "./colors"
import { timeLeft } from "./countdown"

export interface LastPrice {
  price: number
  /** #rrggbb */
  color: string
  /** When the newest bar closes, in seconds since 1970; null when nothing counts down. */
  closesAt: number | null
}

const FONT = "12px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif"
const ROW = 17

/**
 * The current price on the price scale with the bar's time left under it. It
 * takes the place of the library's own label, which has room for one line only.
 */
export class PriceLabel implements ISeriesPrimitive<Time> {
  private attachedTo: SeriesAttachedParameter<Time> | null = null
  private timer: number | undefined
  private views: IPrimitivePaneView[]

  constructor(read: () => LastPrice | null) {
    this.views = [
      {
        zOrder: () => "top",
        renderer: () => ({
          draw: (target) =>
            target.useMediaCoordinateSpace(({ context, mediaSize }) => {
              const last = read()
              const series = this.attachedTo?.series
              const y = last && series?.priceToCoordinate(last.price)
              if (!last || !series || y === null || y === undefined || y < 0 || y > mediaSize.height) return
              const left = last.closesAt === null ? 0 : last.closesAt - Date.now() / 1000
              const rows = [series.priceFormatter().format(last.price)]
              if (left > 0) rows.push(timeLeft(left))
              const top = y - ROW / 2
              context.fillStyle = last.color
              context.beginPath()
              context.roundRect(1, top, mediaSize.width - 2, ROW * rows.length + 1, 3)
              context.fill()
              context.fillStyle = isLight(last.color) ? "#131722" : "#ffffff"
              context.font = FONT
              context.textAlign = "center"
              context.textBaseline = "middle"
              rows.forEach((text, i) => context.fillText(text, mediaSize.width / 2, top + ROW * (i + 0.5) + 1))
            }),
        }),
      },
    ]
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.attachedTo = param
    this.timer = window.setInterval(param.requestUpdate, 1000)
  }

  detached() {
    window.clearInterval(this.timer)
    this.attachedTo = null
  }

  priceAxisPaneViews() {
    return this.views
  }
}
