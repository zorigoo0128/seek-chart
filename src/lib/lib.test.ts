import { timeLeft } from "./countdown"
import { defaultKillzones, inZone, parseKillzones } from "./indicators/killzones"
import type { Candle } from "./types"
import { barEnd, historyUntil, nextBar } from "./replay"
import { segmentHits } from "./drawing/marquee"
import { tradingDay } from "./session"
import { nextPair, toggleTag } from "./watchlist"
import { conversionPair, positionSize } from "./position"
import { moveRow, parseWatchlist, removeSection, sectionKey, updateSection, type Watchlist } from "./watchlist"
import { describe, expect, it } from "vitest"

import { blend, withOpacity } from "./colors"
import { comboLabel, comboOf, isReserved } from "./keys"
import { assignShortcut, defaultPreferences, parsePreferences } from "./preferences"
import { applyPrice, byId, mergeCandles, parseInterval, spreadPips } from "./candles"
import { parseDrawings } from "lightweight-charts-drawing"

import { migrateDrawings } from "./drawing/migrate"

const H1 = byId("H1")!
const bar = { time: 3600, open: 1, high: 2, low: 0.5, close: 1.5, volume: 1 }

describe("saved drawings", () => {
  it("converts drawings from the first version and keeps current ones", () => {
    const old = [
      { id: "a", type: "line", color: "#f23645", width: 2, points: [{ time: 10, price: 1 }, { time: 20, price: 2 }] },
      { id: "b", type: "anchored", color: "#2962ff", width: 2, points: [], text: "Plan", screen: { x: 0.1, y: 0.2 } },
      { id: "c", kind: "ray", points: [{ time: 10, price: 1 }], style: {} },
    ]
    const converted = migrateDrawings(old)
    expect(converted[0]).toMatchObject({ kind: "trend-line", style: { color: "#f23645" } })
    expect(converted[1]).toMatchObject({ kind: "text", text: "Plan", anchored: { x: 0.1, y: 0.2 } })
    expect(converted[2]).toBe(old[2])
    expect(parseDrawings(converted)).toHaveLength(3)
  })
})

describe("live candles", () => {
  it("updates the open candle", () => {
    expect(applyPrice(bar, H1, 3700, 2.5)).toMatchObject({ time: 3600, high: 2.5, close: 2.5 })
  })

  it("starts a new candle aligned to the previous one", () => {
    expect(applyPrice(bar, H1, 3600 * 4 + 5, 3)).toMatchObject({ time: 3600 * 4, open: 3 })
  })

  it("ignores old prices and never invents monthly bars", () => {
    expect(applyPrice(bar, H1, 10, 1)).toBeNull()
    expect(applyPrice(bar, byId("M")!, 1e8, 1)?.time).toBe(3600)
  })

  it("merges history without duplicates", () => {
    expect(mergeCandles([bar], [{ ...bar, close: 9 }, { ...bar, time: 0 }]).map((c) => [c.time, c.close])).toEqual([
      [0, 1.5],
      [3600, 9],
    ])
  })
})

describe("preferences and shortcuts", () => {
  const key = { code: "KeyZ", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false }

  it("names key combinations per platform", () => {
    expect(comboOf({ ...key, metaKey: true, shiftKey: true }, true)).toBe("Mod+Shift+KeyZ")
    expect(comboOf({ ...key, ctrlKey: true }, false)).toBe("Mod+KeyZ")
    expect(comboOf({ ...key, code: "ShiftLeft", shiftKey: true }, true)).toBeNull()
    expect(comboLabel("Mod+Shift+KeyZ", true)).toBe("⌘⇧Z")
    expect(comboLabel("Mod+Comma", false)).toBe("Ctrl+,")
    expect(isReserved("Mod+KeyQ")).toBe(true)
    expect(isReserved("Mod+KeyX") || isReserved("Space")).toBe(false)
  })

  it("moves a shortcut from one action to another", () => {
    const { next, taken } = assignShortcut(defaultPreferences().shortcuts, "brush", "Alt+KeyT")
    expect([next.brush, next["trend-line"], taken]).toEqual([["Alt+KeyT"], [], ["trend-line"]])
  })

  it("ignores invalid saved values", () => {
    expect(parsePreferences(null)).toEqual(defaultPreferences())
    const p = parsePreferences({ version: 2, timeframes: [], tools: ["rectangle", "nope"], chart: { upColor: "red", downColor: "#000000", gradient: "yes" } })
    expect(p.timeframes).toHaveLength(9)
    expect(p.tools).toEqual(["rectangle"])
    expect([p.chart.upColor, p.chart.downColor, p.chart.gradient]).toEqual(["#26a69a", "#000000", false])
  })

  it("moves older saved files to the short toolbar and candle borders", () => {
    const p = parsePreferences({ tools: ["ray", "gann-fan", "undo"], chart: { borderVisible: false } })
    expect(p.tools).toContain("trend-line")
    expect(p.tools).not.toContain("gann-fan")
    expect(p.tools).toContain("undo")
    expect(p.tools).not.toContain("redo")
    expect(p.chart.borderVisible).toBe(true)
  })

  it("handles see-through colors and keeps opacity in range", () => {
    expect(withOpacity("#2962ff", 30)).toBe("rgb(41 98 255 / 30%)")
    expect(blend("#ffffff", 50, "#000000")).toBe("#808080")
    expect(parsePreferences({ version: 2, chart: { panelOpacity: 400 } }).chart.panelOpacity).toBe(100)
  })
})

describe("watchlist", () => {
  const list = (): Watchlist => ({
    top: ["T"],
    sections: [
      { id: "a", name: "A", collapsed: false, pairs: ["A1", "A2"] },
      { id: "b", name: "B", collapsed: false, pairs: ["B1"] },
    ],
    tags: {},
  })
  const shape = (l: Watchlist) => [l.top, ...l.sections.map((s) => s.pairs)]

  it("moves pairs within and between sections", () => {
    expect(shape(moveRow(list(), "A2", "A1"))).toEqual([["T"], ["A2", "A1"], ["B1"]])
    expect(shape(moveRow(list(), "A1", "B1"))).toEqual([["T"], ["A2"], ["B1", "A1"]])
    expect(shape(moveRow(list(), "B1", "T"))).toEqual([["B1", "T"], ["A1", "A2"], []])
    expect(shape(moveRow(list(), "T", sectionKey("b")))).toEqual([[], ["A1", "A2"], ["T", "B1"]])
    expect(shape(moveRow(list(), "B1", sectionKey("b")))).toEqual([["T"], ["A1", "A2", "B1"], []])
  })

  it("drops into a closed section and moves sections", () => {
    const closed = updateSection(list(), "b", { collapsed: true })
    expect(shape(moveRow(closed, "A1", sectionKey("b")))).toEqual([["T"], ["A2"], ["B1", "A1"]])
    expect(moveRow(list(), sectionKey("b"), "A1").sections.map((s) => s.id)).toEqual(["b", "a"])
  })

  it("keeps pairs when a section is deleted and ignores bad saved data", () => {
    expect(shape(removeSection(list(), "a"))).toEqual([["T", "A1", "A2"], ["B1"]])
    expect(parseWatchlist({ top: ["X", "X", 1], sections: [null], tags: { X: "pink" } })).toEqual({
      top: ["X"],
      sections: [],
      tags: {},
    })
  })
})

describe("position size", () => {
  const settings = { accountUsd: 10_000, riskPercent: 1, leverage: 100 }
  const forex = (name: string) => ({ name, displayName: name, type: "CURRENCY", precision: 5 })

  it("risks the chosen share at the stop", () => {
    expect(positionSize(settings, { contract: 100_000, rate: 1 }, 1.1, 0.002).lots).toBeCloseTo(0.5)
    // USD/JPY: the loss is in yen.
    expect(positionSize(settings, { contract: 100_000, rate: 1 / 150 }, 150, 0.3).lots).toBeCloseTo(0.5)
  })

  it("is limited by the leverage", () => {
    const size = positionSize(settings, { contract: 100_000, rate: 1 }, 1, 0.000001)
    expect(size.lots).toBeCloseTo(10)
    expect(size.capped).toBe(true)
  })

  it("finds the pair that converts to USD", () => {
    const all = [forex("USD_JPY"), forex("GBP_USD")]
    expect(conversionPair("EUR_JPY", all)).toEqual({ name: "USD_JPY", invert: true })
    expect(conversionPair("EUR_GBP", all)).toEqual({ name: "GBP_USD", invert: false })
    expect(conversionPair("EUR_USD", all)).toBeNull()
  })
})

describe("interval, next pair and tags", () => {
  const list: Watchlist = {
    top: ["A"],
    sections: [
      { id: "x", name: "X", collapsed: false, pairs: ["B"] },
      { id: "y", name: "Y", collapsed: true, pairs: ["C"] },
    ],
    tags: { A: "blue", C: "blue" },
  }

  it("reads typed intervals", () => {
    expect(["5", "1m", "60", "1h", "240", "d", "1W", "1M"].map((t) => parseInterval(t)?.id ?? null)).toEqual(
      ["M5", "M1", "H1", "H1", "H4", "D", "W", "M"],
    )
    expect([parseInterval("7"), parseInterval(""), parseInterval("2M")]).toEqual([null, null, null])
  })

  it("steps through what the list shows", () => {
    const all = ["A", "B", "C"]
    expect(nextPair(list, all, null, "A")).toBe("B")
    expect(nextPair(list, all, null, "B")).toBe("A")
    expect(nextPair(list, all, "blue", "A")).toBe("C")
    expect(nextPair(list, all, "blue", "C")).toBe("A")
  })

  it("toggles the last used tag", () => {
    const tagged = toggleTag({ ...list, lastTag: "green" }, "B")
    expect(tagged.tags.B).toBe("green")
    expect(toggleTag(tagged, "B").tags.B).toBeUndefined()
  })
})

describe("sessions and area selection", () => {
  it("starts a trading day at 17:00 New York, summer and winter", () => {
    const at = (iso: string) => tradingDay(Date.parse(iso) / 1000)
    expect(at("2026-07-01T20:59:00Z")).not.toBe(at("2026-07-01T21:00:00Z"))
    expect(at("2026-12-01T21:59:00Z")).not.toBe(at("2026-12-01T22:00:00Z"))
    expect(at("2026-12-01T21:00:00Z")).toBe(at("2026-12-01T21:59:00Z"))
  })

  it("finds lines crossing the area", () => {
    const box = { left: 10, top: 10, right: 20, bottom: 20 }
    expect(segmentHits(box, { x: 0, y: 0 }, { x: 30, y: 30 })).toBe(true)
    expect(segmentHits(box, { x: 0, y: 25 }, { x: 30, y: 25 })).toBe(false)
  })
})

describe("bar replay", () => {
  const H1 = byId("H1")!
  const D = byId("D")!
  const bar = (time: number, close: number): Candle => ({ time, open: close - 1, high: close + 1, low: close - 2, close, volume: 2 })

  it("builds a still-open bar from finer ones, without later prices", async () => {
    const until = 86400 + 2 * 3600
    const bars = await historyUntil(
      async (granularity, _count, range) =>
        granularity === "D"
          ? [bar(0, 10), bar(86400, 99)]
          : [bar(range.from!, 20), bar(range.from! + 3600, 30), bar(range.from! + 40000, 99)].map((c) => ({ ...c })),
      D,
      until,
      100,
    )
    expect(bars.map((c) => [c.time, c.close])).toEqual([[0, 10], [86400, 30]])
    expect(bars[1].high).toBe(31)
  })

  it("steps to the first bar not yet complete", () => {
    const bars = [bar(0, 1), bar(3600, 2), bar(7200, 3)]
    expect(nextBar(bars, H1, 3600)?.time).toBe(3600)
    expect(nextBar(bars, H1, 5400)?.time).toBe(3600)
    expect(nextBar(bars, H1, 10800)).toBeNull()
  })

  it("ends monthly bars a calendar month later", () => {
    const month = byId("M")!
    const open = Date.UTC(2026, 0, 31, 22) / 1000
    expect(barEnd(open, month)).toBe(Date.UTC(2026, 1, 28, 22) / 1000)
  })
})

describe("ICT killzones", () => {
  const { asia, london } = defaultKillzones().zones
  const utc = (month: number, day: number, hour: number, minute = 0) => Date.UTC(2026, month - 1, day, hour, minute) / 1000

  it("follows New York time through daylight saving", () => {
    // 02:00 New York is 07:00 UTC in winter and 06:00 UTC in summer.
    expect(inZone(utc(1, 15, 7), london)).toBe(true)
    expect(inZone(utc(1, 15, 6), london)).toBe(false)
    expect(inZone(utc(7, 15, 6), london)).toBe(true)
    expect(inZone(utc(7, 15, 9), london)).toBe(false)
  })

  it("handles a session that ends at midnight", () => {
    expect(inZone(utc(1, 15, 4, 59), asia)).toBe(true)
    expect(inZone(utc(1, 15, 5), asia)).toBe(false)
    expect(inZone(utc(1, 15, 1), asia)).toBe(true)
  })

  it("ignores invalid saved values", () => {
    const parsed = parseKillzones({ show: true, laneHeight: 500, zones: { asia: { start: "25:00", color: "red" } } })
    expect(parsed).toMatchObject({ show: true, laneHeight: 30, zones: { asia: { start: "20:00", color: "#3b82f6" } } })
  })
})

describe("spread", () => {
  it("is given in pips", () => {
    expect(spreadPips(1.08, 1.0801, 5)).toBe("1.0")
    expect(spreadPips(155.1, 155.114, 3)).toBe("1.4")
  })
})

it("timeLeft", () => {
  expect([timeLeft(7), timeLeft(247), timeLeft(11525), timeLeft(190_800)]).toEqual(["00:07", "04:07", "03:12:05", "2d 5h"])
})
