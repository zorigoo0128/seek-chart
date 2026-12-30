/**
 * ICT killzones: a strip at the bottom of the price pane marking the Asia,
 * London and New York AM sessions. Fixed in pixels, so zooming and scrolling
 * the price scale leave it where it is.
 */
import type {
  IChartApi,
  IPrimitivePaneRenderer,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts"

import { rgba } from "../colors"
import { newYorkMinutes } from "../session"
import type { Candle } from "../types"

export const ZONES = [
  { id: "asia", label: "Asia" },
  { id: "london", label: "London" },
  { id: "nyAm", label: "New York AM" },
] as const

export type ZoneId = (typeof ZONES)[number]["id"]

export interface Zone {
  show: boolean
  /** New York time, "HH:MM". An end at or before the start is on the next day. */
  start: string
  end: string
  color: string
  /** In percent. */
  opacity: number
}

export interface KillzoneSettings {
  show: boolean
  zones: Record<ZoneId, Zone>
  /** One shared row, or one row per killzone. */
  singleRow: boolean
  /** Pixels. */
  laneHeight: number
  bottomOffset: number
}

const LANE_GAP = 3
/** A bar this long, or longer, cannot show a session. */
const MAX_BAR_SECONDS = 4 * 3600

const zone = (start: string, end: string, color: string): Zone => ({ show: true, start, end, color, opacity: 90 })

export const defaultKillzones = (): KillzoneSettings => ({
  show: false,
  zones: {
    asia: zone("20:00", "00:00", "#3b82f6"),
    london: zone("02:00", "05:00", "#10b981"),
    nyAm: zone("07:00", "10:00", "#f59e0b"),
  },
  singleRow: true,
  laneHeight: 14,
  bottomOffset: 12,
})

/** Read saved settings, falling back to the default for anything invalid. */
export function parseKillzones(saved: unknown): KillzoneSettings {
  const out = defaultKillzones()
  const input = (saved ?? {}) as Partial<Record<keyof KillzoneSettings, unknown>>
  const number = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback
  const time = (value: unknown, fallback: string) =>
    typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback

  if (typeof input.show === "boolean") out.show = input.show
  if (typeof input.singleRow === "boolean") out.singleRow = input.singleRow
  out.laneHeight = number(input.laneHeight, 3, 30, out.laneHeight)
  out.bottomOffset = number(input.bottomOffset, 0, 200, out.bottomOffset)
  const zones = (input.zones ?? {}) as Partial<Record<ZoneId, Partial<Zone>>>
  for (const { id } of ZONES) {
    const from = zones[id] ?? {}
    const to = out.zones[id]
    if (typeof from.show === "boolean") to.show = from.show
    to.start = time(from.start, to.start)
    to.end = time(from.end, to.end)
    if (typeof from.color === "string" && /^#[0-9a-f]{6}$/i.test(from.color)) to.color = from.color
    to.opacity = number(from.opacity, 0, 100, to.opacity)
  }
  return out
}

const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3))

/** Whether a bar that opens at `time` belongs to the killzone. */
export function inZone(time: number, { start, end }: Pick<Zone, "start" | "end">) {
  const at = newYorkMinutes(time)
  const from = minutes(start)
  const to = minutes(end)
  return from < to ? at >= from && at < to : at >= from || at < to
}

/** Height of the strip in pixels, from the bottom of the price pane. */
export function stripHeight(s: KillzoneSettings) {
  const rows = s.singleRow ? 1 : ZONES.length
  return s.bottomOffset + rows * s.laneHeight + (rows - 1) * LANE_GAP
}

export const fitsTimeframe = (seconds: number) => seconds < MAX_BAR_SECONDS

export class Killzones implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private update: () => void = () => {}
  private settings = defaultKillzones()
  private visible = false

  constructor(private bars: () => Candle[]) {}

  attached({ chart, requestUpdate }: SeriesAttachedParameter<Time>) {
    this.chart = chart as IChartApi
    this.update = requestUpdate
  }

  detached() {
    this.chart = null
  }

  apply(settings: KillzoneSettings, barSeconds: number) {
    this.settings = settings
    this.visible = settings.show && fitsTimeframe(barSeconds)
    this.update()
  }

  paneViews() {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const scale = this.chart?.timeScale()
        const range = scale?.getVisibleLogicalRange()
        if (!this.visible || !scale || !range) return
        const bars = this.bars()
        const first = Math.max(0, Math.floor(range.from))
        const last = Math.min(bars.length - 1, Math.ceil(range.to))
        const x = (i: number) => scale.logicalToCoordinate(i as Logical) ?? 0
        const half = (x(first + 1) - x(first)) / 2
        const { zones, singleRow, laneHeight, bottomOffset } = this.settings
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save()
          ZONES.forEach(({ id }, lane) => {
            const zone = zones[id]
            if (!zone.show) return
            const row = singleRow ? 0 : lane
            const y = mediaSize.height - bottomOffset - (row + 1) * laneHeight - row * LANE_GAP
            context.fillStyle = rgba(zone.color, zone.opacity)
            // Neighbouring bars are merged into one rectangle, without seams.
            let start = -1
            for (let i = first; i <= last + 1; i++) {
              const on = i <= last && inZone(bars[i].time, zone)
              if (on && start < 0) start = i
              if (!on && start >= 0) {
                context.fillRect(x(start) - half, y, x(i - 1) - x(start) + 2 * half, laneHeight)
                start = -1
              }
            }
          })
          context.restore()
        })
      },
    }
    return [{ zOrder: () => "bottom" as const, renderer: () => renderer }]
  }
}
