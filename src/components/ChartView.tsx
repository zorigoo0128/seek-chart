import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  LineStyle,
  type IPriceLine,
  TickMarkType,
  type CandlestickData,
  type IChartApi,
  type ISeriesApi,
  type Logical,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts"
import { Scissors } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { DrawingTextInput } from "@/components/DrawingTextInput"
import { api } from "@/lib/api"
import { Killzones, type KillzoneSettings } from "@/lib/indicators/killzones"
import { isLight, rgba } from "@/lib/colors"
import { captureChart } from "@/lib/screenshot"
import { SessionBreaks } from "@/lib/session-breaks"
import { PriceLabel } from "@/lib/price-label"
import { applyPrice, byId, mergeCandles, spreadPips, type Timeframe } from "@/lib/candles"
import { DrawingController, type ToolStyles, type ControllerState } from "@/lib/drawing/controller"
import { isMac } from "@/lib/keys"
import { contractSize, conversionPair } from "@/lib/position"
import { barEnd, historyUntil, nextBar, type Replay } from "@/lib/replay"
import type { ChartAppearance, RectangleSettings } from "@/lib/preferences"
import type { Candle, Instrument, StreamState } from "@/lib/types"

const PAGE = 500
const STYLES = {
  solid: LineStyle.Solid,
  dotted: LineStyle.Dotted,
  dashed: LineStyle.Dashed,
}
const MODES = { normal: CrosshairMode.Normal, magnet: CrosshairMode.Magnet, hidden: CrosshairMode.Hidden }


/** Daily and longer bars are labelled by trading day (they open at 17:00 New York). */
function formatTime(time: number, daily: boolean, options: Intl.DateTimeFormatOptions) {
  return new Date((daily ? time + 3 * 3600 : time) * 1000).toLocaleString("en-GB", {
    ...options,
    ...(daily ? { timeZone: "UTC" } : {}),
  })
}

const toBar = (c: Candle) => ({ ...c, time: c.time as UTCTimestamp })

interface Props {
  instruments: Instrument[]
  instrument: Instrument
  timeframe: Timeframe
  appearance: ChartAppearance
  killzones: KillzoneSettings
  onController: (controller: DrawingController | null) => void
  onStyles: (styles: ToolStyles, rectangle: RectangleSettings) => void
  /** Filled with a function that paints the chart, without the app's controls, to a canvas. */
  captureRef: React.RefObject<(() => HTMLCanvasElement | null) | null>
  onDrawingState: (state: ControllerState) => void
  onStream: (state: StreamState | null) => void
  onError: (message: string) => void
  drawingState: ControllerState | null
  /** Where the price legend sits, below the app's top bars. */
  legendTop: number
  replay: Replay | null
  replayEnded: number
  onReplay: (patch: Partial<Replay>) => void
  /** Filled with a function that shows one more bar of the replay. */
  forwardRef: React.RefObject<(() => void) | null>
}

/**
 * The drawing tools ask for the bars once for every point that falls between two of
 * them, so the converted list is kept until the candles change.
 */
function cachedBars(candles: () => Candle[]) {
  let source: Candle[] | null = null
  let last: Candle | undefined
  let bars: ReturnType<typeof toBar>[] = []
  return () => {
    const next = candles()
    // A new bar or price replaces the last candle; anything else replaces the list.
    if (next !== source || next.length !== bars.length || next.at(-1) !== last) {
      source = next
      last = next.at(-1)
      bars = next.map(toBar)
    }
    return bars
  }
}

export function ChartView({ instruments, instrument, timeframe, appearance, killzones, onStyles, captureRef, onController, onDrawingState, onStream, onError, drawingState, legendTop, replay, replayEnded, onReplay, forwardRef }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const chartRef = useRef<{ chart: IChartApi; series: ISeriesApi<"Candlestick">; drawing: DrawingController } | null>(null)
  const candles = useRef<Candle[]>([])
  const daily = useRef(false)
  /** The timeframe on screen, and how the user had it zoomed. */
  const shown = useRef("")
  const view = useRef<{ timeframe: string; bars: number; offset: number; price: { from: number; to: number } | null } | null>(null)
  const [legend, setLegend] = useState<Candle | null>(null)
  const [loading, setLoading] = useState(true)
  const hovering = useRef(false)
  const look = useRef(appearance)
  const styleSink = useRef(onStyles)
  styleSink.current = onStyles
  const breaks = useRef<SessionBreaks | null>(null)
  const zones = useRef<Killzones | null>(null)
  const priceColor = useRef("")
  // Room taken by the price and time scales, where their border lines go.
  const [scales, setScales] = useState({ width: 0, height: 0 })
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null)

  /** How far the replay has come, and the bars fetched to continue it. */
  const until = useRef<number | null>(null)
  until.current = replay?.until ?? null
  const future = useRef<Candle[]>([])
  const [cutLine, setCutLine] = useState<number | null>(null)
  const selecting = !!replay?.selecting

  const [quote, setQuote] = useState<{ bid: number; ask: number } | null>(null)
  const quoteLines = useRef<IPriceLine[]>([])
  // Live prices only: a replay shows the past.
  const spread = appearance.spread && replay?.until == null ? quote : null

  /** Without a chosen color the price line follows the last candle. */
  const paintPriceLine = () => {
    const a = look.current
    const last = candles.current.at(-1)
    const base = a.priceLineColor || (last && last.close < last.open ? a.downColor : a.upColor)
    const color = rgba(base, a.priceLineOpacity)
    if (color === priceColor.current) return
    priceColor.current = color
    chartRef.current?.series.applyOptions({ priceLineColor: color })
  }

  // Create the chart once.
  useEffect(() => {
    const element = container.current!
    const chart = createChart(element, {
      autoSize: true,
      // The attribution TradingView asks for is shown under Settings, About.
      layout: { attributionLogo: false },
      // Keep candles clear of the floating bars.
      // The borders are drawn below, as the library cannot style them.
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.18, bottom: 0.1 } },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        rightOffset: 8,
        tickMarkFormatter: (time: Time, type: TickMarkType) =>
          formatTime(
            time as number,
            daily.current,
            type === TickMarkType.Year
              ? { year: "numeric" }
              : type === TickMarkType.Month
                ? { month: "short" }
                : type === TickMarkType.DayOfMonth
                  ? { day: "numeric" }
                  : { hour: "2-digit", minute: "2-digit" },
          ),
      },
      localization: {
        timeFormatter: (time: Time) =>
          formatTime(time as number, daily.current, {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "2-digit",
            ...(daily.current ? {} : { hour: "2-digit", minute: "2-digit" }),
          }),
      },
    })
    // Its label on the price scale is drawn by `PriceLabel`.
    const series = chart.addSeries(CandlestickSeries, { lastValueVisible: false })
    chart.subscribeCrosshairMove((e) => {
      const bar = e.seriesData.get(series) as CandlestickData | undefined
      hovering.current = !!bar
      setLegend(bar ? (bar as unknown as Candle) : (candles.current.at(-1) ?? null))
    })
    // The drawing tools read the bars with their volume (profiles, VWAP).
    const drawing = new DrawingController(
      chart,
      series,
      cachedBars(() => candles.current),
      onDrawingState,
      (name, drawings) => {
        api.saveDrawings(name, drawings).catch((e) => onError(String(e)))
      },
      (styles, rectangle) => styleSink.current(styles, rectangle),
    )
    chartRef.current = { chart, series, drawing }
    breaks.current = new SessionBreaks(() => candles.current)
    series.attachPrimitive(breaks.current)
    zones.current = new Killzones(() => candles.current)
    series.attachPrimitive(zones.current)
    series.attachPrimitive(
      new PriceLabel(() => {
        const last = candles.current.at(-1)
        const tf = byId(shown.current)
        if (!last || !tf) return null
        const a = look.current
        const color = a.priceLineColor || (last.close < last.open ? a.downColor : a.upColor)
        // A replayed bar is closed, and so is the last one of a closed market.
        const end = barEnd(last.time, tf)
        const open = until.current === null && end - Date.now() / 1000 <= end - last.time
        return { price: last.close, color, closesAt: open ? end : null }
      }),
    )
    const measure = () =>
      setScales((old) => {
        const next = { width: chart.priceScale("right").width(), height: chart.timeScale().height() }
        return next.width === old.width && next.height === old.height ? old : next
      })
    // A wider price scale narrows the time scale.
    chart.timeScale().subscribeSizeChange(measure)
    const frame = window.requestAnimationFrame(measure)
    onController(drawing)
    return () => {
      window.cancelAnimationFrame(frame)
      onController(null)
      drawing.destroy()
      chart.remove()
      quoteLines.current = []
      chartRef.current = null
    }
  }, [onController, onDrawingState, onError])

  useEffect(() => {
    const { chart, series } = chartRef.current!
    const a = appearance
    const line = {
      // Long dashes read better across a whole chart.
      style: a.crosshairStyle === "dashed" ? LineStyle.LargeDashed : STYLES[a.crosshairStyle],
      color: rgba(a.crosshairColor, a.crosshairOpacity),
      width: a.crosshairWidth as 1 | 2 | 3 | 4,
    }
    chart.applyOptions({
      layout: {
        background: a.gradient
          ? { type: ColorType.VerticalGradient, topColor: a.backgroundColor, bottomColor: a.backgroundBottomColor }
          : { type: ColorType.Solid, color: a.backgroundColor },
        textColor: a.timeTextColor || (isLight(a.backgroundColor) ? "#131722" : "#b2b5be"),
      },
      rightPriceScale: { textColor: a.priceTextColor || (isLight(a.backgroundColor) ? "#131722" : "#b2b5be") },
      grid: {
        vertLines: { visible: a.vertLines, color: a.vertLineColor },
        horzLines: { visible: a.horzLines, color: a.horzLineColor },
      },
      crosshair: { mode: MODES[a.crosshairMode], vertLine: line, horzLine: line },
    })
    series.applyOptions({
      upColor: a.upColor,
      downColor: a.downColor,
      borderVisible: a.borderVisible,
      borderUpColor: a.borderUpColor,
      borderDownColor: a.borderDownColor,
      wickUpColor: a.wickUpColor,
      wickDownColor: a.wickDownColor,
      priceLineVisible: a.priceLine,
      priceLineStyle: STYLES[a.priceLineStyle],
      priceLineWidth: a.priceLineWidth as 1 | 2 | 3 | 4,
    })
    look.current = a
    paintPriceLine()
    breaks.current?.apply({
      // A day or longer per bar has no sessions to separate.
      visible: a.sessionBreaks && timeframe.seconds < 86400,
      color: rgba(a.sessionColor, a.sessionOpacity),
      width: a.sessionWidth,
      dash: a.sessionStyle,
    })
  }, [appearance, timeframe])

  useEffect(() => {
    const { series } = chartRef.current!
    if (!spread) {
      quoteLines.current.forEach((line) => series.removePriceLine(line))
      quoteLines.current = []
      return
    }
    const options = [
      { price: spread.bid, color: appearance.bidColor },
      { price: spread.ask, color: appearance.askColor },
    ].map((o) => ({ ...o, lineWidth: 1 as const, lineStyle: LineStyle.Dotted, axisLabelVisible: false }))
    if (!quoteLines.current.length) quoteLines.current = options.map((o) => series.createPriceLine(o))
    else options.forEach((o, i) => quoteLines.current[i].applyOptions(o))
  }, [spread, appearance.bidColor, appearance.askColor])

  useEffect(() => {
    zones.current?.apply(killzones, timeframe.seconds)
  }, [killzones, timeframe])

  // Drawings belong to the instrument and are shared by all timeframes.
  useEffect(() => {
    const { drawing } = chartRef.current!
    drawing.reset(instrument.name)
    let stale = false
    const conversion = conversionPair(instrument.name, instruments)
    const rate = conversion
      ? api
          .getCandles(conversion.name, "H1", 1)
          .then((list) => {
            const close = list.at(-1)?.close
            return close ? (conversion.invert ? 1 / close : close) : 1
          })
          .catch(() => 1)
      : Promise.resolve(1)
    api
      .loadDrawings(instrument.name)
      .then(async (list) => {
        if (stale) return
        drawing.load(instrument.name, list)
        const value = await rate
        if (!stale) drawing.setMarket({ contract: contractSize(instrument), rate: value })
      })
      .catch((e) => !stale && onError(String(e)))
    return () => {
      stale = true
    }
  }, [instrument, instruments, onError])

  // Load history, then follow live prices.
  useEffect(() => {
    const { chart, series } = chartRef.current!
    let stale = false
    let loadingOlder = false
    let exhausted = false
    const unlisten: Promise<() => void>[] = []

    const sync = () => {
      paintPriceLine()
      if (!hovering.current) setLegend(candles.current.at(-1) ?? null)
    }
    const replace = (next: Candle[]) => {
      candles.current = next
      series.setData(next.map(toBar))
      sync()
    }

    // Another pair on the same timeframe keeps the zoom of the one before.
    const before = candles.current.at(-1)
    if (before && shown.current) {
      const range = chart.timeScale().getVisibleLogicalRange()
      const scale = chart.priceScale("right")
      // Only a scale zoomed or moved by hand is not automatic.
      const price = scale.options().autoScale ? null : scale.getVisibleRange()
      if (range) {
        view.current = {
          timeframe: shown.current,
          bars: range.to - range.from,
          offset: range.to - (candles.current.length - 1),
          // Relative to the last price, as pairs trade at very different levels.
          price: price && { from: price.from / before.close, to: price.to / before.close },
        }
      }
    }
    shown.current = timeframe.id
    daily.current = timeframe.seconds >= 86400
    future.current = []
    replace([])
    setLoading(true)
    series.applyOptions({
      priceFormat: { type: "price", precision: instrument.precision, minMove: 10 ** -instrument.precision },
    })

    /** Replace provisional live bars with the server's version. */
    const reconcile = async () => {
      try {
        if (until.current !== null) return
        const latest = await api.getCandles(instrument.name, timeframe.id, 3)
        const last = candles.current.at(-1)
        if (stale || !last || until.current !== null) return
        candles.current = mergeCandles(candles.current, latest)
        const previousIndex = candles.current.findIndex((c) => c.time === last.time)
        for (const c of candles.current.slice(Math.max(0, previousIndex - 2))) {
          series.update(toBar(c), c.time < last.time)
        }
        sync()
      } catch {
        // The stream status already tells the user about connection problems.
      }
    }

    const loadOlder = async () => {
      const first = candles.current[0]
      if (!first || loadingOlder || exhausted) return
      loadingOlder = true
      try {
        const older = await api.getCandles(instrument.name, timeframe.id, PAGE, first.time)
        if (stale) return
        const merged = mergeCandles(older, candles.current)
        exhausted = merged.length === candles.current.length
        if (!exhausted) replace(merged)
      } catch (e) {
        if (!stale) onError(String(e))
        return
      } finally {
        loadingOlder = false
      }
      // Zoomed far out, one page may not reach the left edge.
      if (!stale && !exhausted) onRange(chart.timeScale().getVisibleLogicalRange())
    }
    const onRange = (range: { from: number; to: number } | null) => {
      if (range && range.from < 50) void loadOlder()
    }

    let stepping = false
    /** Show the replay's next bar. */
    const forward = async () => {
      const at = until.current
      if (at === null || stepping || !candles.current.length) return
      stepping = true
      try {
        let next = nextBar(future.current, timeframe, at)
        if (!next) {
          const last = candles.current[candles.current.length - 1]
          future.current = await api.getCandlesFrom(instrument.name, timeframe.id, PAGE, last.time)
          // Exited or cut elsewhere while the request was out.
          if (stale || until.current !== at) return
          next = nextBar(future.current, timeframe, at)
        }
        if (!next) return onReplay({ playing: false })
        if (candles.current.at(-1)?.time === next.time) candles.current[candles.current.length - 1] = next
        else candles.current.push(next)
        series.update(toBar(next))
        sync()
        until.current = barEnd(next.time, timeframe)
        onReplay({ until: until.current })
      } catch (e) {
        if (!stale) {
          onReplay({ playing: false })
          onError(String(e))
        }
      } finally {
        stepping = false
      }
    }
    forwardRef.current = () => void forward()

    const at = until.current
    const history =
      at === null
        ? api.getCandles(instrument.name, timeframe.id, PAGE)
        : historyUntil(
            (granularity, count, { to, from }) =>
              from === undefined
                ? api.getCandles(instrument.name, granularity, count, to)
                : api.getCandlesFrom(instrument.name, granularity, count, from),
            timeframe,
            at,
            PAGE,
          )
    history
      .then((list) => {
        if (stale) return
        replace(list)
        setLoading(false)
        const kept = view.current?.timeframe === timeframe.id ? view.current : null
        chart.priceScale("right").applyOptions({ autoScale: true })
        chart.timeScale().resetTimeScale()
        const close = list.at(-1)?.close
        if (kept && close) {
          // Never scrolled entirely past the history that is loaded.
          const to = list.length - 1 + Math.max(kept.offset, 10 - list.length)
          chart.timeScale().setVisibleLogicalRange({ from: to - kept.bars, to })
          if (kept.price) {
            chart.priceScale("right").setVisibleRange({ from: kept.price.from * close, to: kept.price.to * close })
          }
        }
        chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)
        // A kept zoom can be wider than the first page, and setting it raised no event.
        onRange(chart.timeScale().getVisibleLogicalRange())
        if (at !== null) return
        unlisten.push(
          api.onPrice((price) => {
            const last = candles.current.at(-1)
            if (stale || price.instrument !== instrument.name || !last || until.current !== null) return
            setQuote({ bid: price.bid, ask: price.ask })
            const bar = applyPrice(last, timeframe, price.time, (price.bid + price.ask) / 2)
            if (!bar) return
            const isNew = bar.time !== last.time
            if (isNew) candles.current.push(bar)
            else candles.current[candles.current.length - 1] = bar
            series.update(toBar(bar))
            paintPriceLine()
            if (isNew) {
              sync()
              void reconcile()
            } else if (!hovering.current) {
              setLegend(bar)
            }
          }),
          api.onStreamStatus((s) => {
            if (stale || s.instrument !== instrument.name || until.current !== null) return
            onStream(s.state)
            // An old spread would look current.
            if (s.state === "reconnecting") setQuote(null)
            // Fill any gap left while disconnected.
            if (s.state === "live") void reconcile()
          }),
        )
        Promise.all(unlisten)
          .then(() => (stale ? undefined : api.startStream(instrument.name)))
          .catch((e) => !stale && onError(String(e)))
      })
      .catch((e) => {
        if (stale) return
        setLoading(false)
        onError(String(e))
      })

    const timer = window.setInterval(reconcile, 60_000)
    return () => {
      stale = true
      window.clearInterval(timer)
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange)
      unlisten.forEach((p) => void p.then((off) => off()))
      onStream(null)
      setQuote(null)
    }
  }, [instrument.name, instrument.precision, timeframe, replayEnded, onStream, onError, onReplay, forwardRef])

  const playing = !!replay?.playing
  const speed = replay?.speed ?? 1
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => forwardRef.current?.(), 1000 / speed)
    return () => window.clearInterval(timer)
  }, [playing, speed, forwardRef])

  // "Select bar": a line follows the pointer, and a click cuts the chart there.
  useEffect(() => {
    if (!selecting) return
    const { chart, series, drawing } = chartRef.current!
    drawing.setTool("cursor")
    onStream(null)
    const index = (e: MouseEventParams) => {
      const i = e.logical === undefined ? -1 : Math.round(e.logical)
      return i >= 0 && i < candles.current.length ? i : null
    }
    const move = (e: MouseEventParams) => {
      const i = index(e)
      setCutLine(i === null ? null : chart.timeScale().logicalToCoordinate(i as Logical))
    }
    const cut = (e: MouseEventParams) => {
      const i = index(e)
      if (i === null) return
      const range = chart.timeScale().getVisibleLogicalRange()
      until.current = barEnd(candles.current[i].time, timeframe)
      future.current = candles.current.slice(i + 1)
      candles.current = candles.current.slice(0, i + 1)
      series.setData(candles.current.map(toBar))
      // The chosen bar stays where it was clicked.
      if (range) chart.timeScale().setVisibleLogicalRange(range)
      setLegend(candles.current[i])
      onReplay({ until: until.current, selecting: false })
    }
    chart.subscribeCrosshairMove(move)
    chart.subscribeClick(cut)
    return () => {
      chart.unsubscribeCrosshairMove(move)
      chart.unsubscribeClick(cut)
      setCutLine(null)
    }
  }, [selecting, timeframe, onStream, onReplay])

  captureRef.current = () => {
    const current = chartRef.current
    if (!current || !container.current) return null
    const last = legend
    const title = `${instrument.displayName} · ${timeframe.label}`
    const ohlc =
      appearance.showOhlc && last
        ? {
            text: `O ${price(last.open)} H ${price(last.high)} L ${price(last.low)} C ${price(last.close)}`,
            color: last.close >= last.open ? appearance.upColor : appearance.downColor,
          }
        : null
    return current.drawing.withoutSelection(() =>
      captureChart(current.chart, container.current!.clientWidth, appearance, title, ohlc),
    )
  }

  /** Cmd (Ctrl) + drag on empty chart selects the drawings in the area. */
  const startMarquee = (e: React.PointerEvent) => {
    const drawing = chartRef.current?.drawing
    const mod = isMac ? e.metaKey : e.ctrlKey
    // Shift + drag measures; the library takes over the gesture that armed it.
    if (drawing && e.shiftKey && !mod && e.button === 0) {
      drawing.startMeasure()
      return
    }
    // On a drawing, the library's own Cmd+click adds or removes it.
    if (!drawing || !mod || e.button !== 0 || drawingState?.tool !== "cursor" || drawing.hovering()) return
    const element = container.current!
    const bounds = element.getBoundingClientRect()
    const start = { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
    const pane = chartRef.current!.chart.paneSize()
    if (start.x > pane.width || start.y > pane.height) return
    // Keeps the chart from panning.
    e.preventDefault()
    e.stopPropagation()
    const boxTo = (event: PointerEvent) => {
      const x = Math.max(0, Math.min(pane.width, event.clientX - bounds.left))
      const y = Math.max(0, Math.min(pane.height, event.clientY - bounds.top))
      return { x: Math.min(x, start.x), y: Math.min(y, start.y), w: Math.abs(x - start.x), h: Math.abs(y - start.y) }
    }
    const move = (event: PointerEvent) => setMarquee(boxTo(event))
    const up = (event: PointerEvent) => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
      setMarquee(null)
      const box = boxTo(event)
      if (event.type === "pointerup" && box.w + box.h > 6) {
        drawing.selectArea({ left: box.x, top: box.y, right: box.x + box.w, bottom: box.y + box.h })
      }
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
  }

  const border = `${appearance.scaleBorderWidth}px ${appearance.scaleBorderStyle} ${rgba(appearance.scaleBorderColor, appearance.scaleBorderOpacity)}`
  const editing = drawingState?.editing
  const price = (v: number) => v.toFixed(instrument.precision)

  return (
    <div className="relative h-full w-full">
      <div ref={container} className="absolute inset-0" onPointerDownCapture={startMarquee} />
      {scales.width > 0 && (
        <>
          <div data-scale-border="price" className="pointer-events-none absolute top-0 z-[5]" style={{ right: scales.width, bottom: scales.height, borderLeft: border }} />
          <div data-scale-border="time" className="pointer-events-none absolute inset-x-0 z-[5]" style={{ bottom: scales.height, borderTop: border }} />
        </>
      )}
      {cutLine !== null && (
        <div data-cut-line className="border-primary bg-primary/10 pointer-events-none absolute top-0 z-[6] border-l-2" style={{ left: cutLine, right: scales.width, bottom: scales.height }}>
          <Scissors className="text-primary absolute bottom-2 -left-2.5 size-5" />
        </div>
      )}
      {marquee && (
        <div
          data-marquee
          className="border-primary bg-primary/15 pointer-events-none absolute z-20 border"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}
      <div className="pointer-events-none absolute left-4 z-10 flex gap-3 text-xs" style={{ top: legendTop }}>
        <span className={isLight(appearance.backgroundColor) ? "font-semibold text-black" : "font-semibold text-white"}>
          {instrument.displayName} · {timeframe.label}
        </span>
        {appearance.showOhlc && legend && (
          <span className="tabular-nums" style={{ color: legend.close >= legend.open ? appearance.upColor : appearance.downColor }}>
            O {price(legend.open)} H {price(legend.high)} L {price(legend.low)} C {price(legend.close)}
          </span>
        )}
        {spread && <span className="text-muted-foreground tabular-nums">Spread {spreadPips(spread.bid, spread.ask, instrument.precision)}</span>}
      </div>
      {loading && <div className="text-muted-foreground absolute inset-0 grid place-items-center">Loading…</div>}
      {editing && !editing.cell && (
        <DrawingTextInput
          key={editing.id}
          request={editing}
          controller={chartRef.current!.drawing}
          color={drawingState.color ?? (isLight(appearance.backgroundColor) ? "#000000" : "#ffffff")}
        />
      )}
      {editing?.cell && (
        <textarea
          key={`${editing.id}:${editing.at.x}:${editing.at.y}`}
          ref={(el) => {
            if (el) window.setTimeout(() => el.focus(), 0)
          }}
          defaultValue={editing.value}
          aria-label="Drawing text"
          placeholder="Text, then Enter"
          className="border-primary bg-card text-card-foreground absolute z-30 min-w-40 resize border px-1 text-sm leading-[18px] outline-none select-text"
          style={{ left: Math.max(0, editing.at.x), top: Math.max(0, editing.at.y) }}
          rows={Math.max(1, editing.value.split("\n").length)}
          onBlur={(e) => chartRef.current?.drawing.finishText(e.currentTarget.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.blur()
            } else if (e.key === "Escape") {
              e.preventDefault()
              chartRef.current?.drawing.escape()
            }
          }}
        />
      )}
    </div>
  )
}
