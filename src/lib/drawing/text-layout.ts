/**
 * Where the library painted a drawing's text, so that the input typed into can
 * lie exactly over it.
 */
import type { SceneItem } from "lightweight-charts-drawing"

type TextItem = Extract<SceneItem, { t: "text" }>

export interface TextBox {
  left: number
  top: number
  width: number
  lineHeight: number
  font: string
  align: "left" | "center" | "right"
  /** Degrees, turning about `origin` (relative to the box). */
  angle: number
  origin: { x: number; y: number }
}

/** What the library shows while there is no text yet. */
const PLACEHOLDER = "Add text"
/** Stands in where an empty text would not be laid out at all. */
export const INVISIBLE = "\u200B"

function textItems(items: SceneItem[], transform = ""): { item: TextItem; transform: string }[] {
  return items.flatMap((item) => {
    if (item.t === "group") return textItems(item.items, item.transform ?? transform)
    return item.t === "text" ? [{ item, transform }] : []
  })
}

let canvas: CanvasRenderingContext2D | null = null

export function textBox(scene: SceneItem[], value: string): TextBox | null {
  const items = textItems(scene)
  // Some tools paint each line by itself, others the whole text at once.
  const whole = items.find((t) => value && t.item.text === value)
  const lines = value.split("\n")
  const found: { item: TextItem; transform: string; line: number }[] = []
  if (whole) found.push({ ...whole, line: 0 })
  else if (value) {
    let next = 0
    lines.forEach((text, line) => {
      const at = items.findIndex((t, i) => i >= next && text !== "" && t.item.text === text)
      if (at < 0) return
      next = at + 1
      found.push({ ...items[at], line })
    })
  } else {
    const empty = items.find((t) => t.item.text === PLACEHOLDER || t.item.text === INVISIBLE)
    if (empty) found.push({ ...empty, line: 0 })
  }
  const first = found[0]
  if (!first) return null

  const { item } = first
  const last = found[found.length - 1]
  const lineHeight = last.line > first.line ? (last.item.y - item.y) / (last.line - first.line) : item.size * 1.15
  const family = item.family ?? getComputedStyle(document.body).fontFamily
  const weight = item.weight ?? 400
  const font = `${item.fontStyle ?? "normal"} ${weight} ${item.size}px/${lineHeight}px ${family}`
  canvas ??= document.createElement("canvas").getContext("2d")!
  canvas.font = `${item.fontStyle ?? "normal"} ${weight} ${item.size}px ${family}`
  // Room for the cursor after the last letter.
  const width = Math.ceil(Math.max(...lines.map((text) => canvas!.measureText(text).width))) + 2

  const align = item.anchor === "middle" ? "center" : item.anchor === "end" ? "right" : "left"
  const left = item.x - (align === "center" ? width / 2 : align === "right" ? width : 0)
  // `y` is the middle of a line, except where text hangs from it.
  const top = item.y - first.line * lineHeight - (item.baseline === "hanging" ? 0 : lineHeight / 2)
  const turn = /rotate\(\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)/.exec(first.transform)
  return {
    left,
    top,
    width,
    lineHeight,
    font,
    align,
    angle: turn ? Number(turn[1]) : 0,
    origin: turn ? { x: Number(turn[2]) - left, y: Number(turn[3]) - top } : { x: 0, y: 0 },
  }
}
