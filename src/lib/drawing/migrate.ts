/** Convert drawings saved by SeekChart 0.1 to the library's model. */

interface OldDrawing {
  id: string
  type: "line" | "rect" | "brush" | "text" | "anchored"
  color: string
  width: number
  points: { time: number; price: number }[]
  text?: string
  screen?: { x: number; y: number }
}

const KINDS = { line: "trend-line", rect: "rectangle", brush: "brush", text: "text", anchored: "text" }

export function migrateDrawings(saved: unknown): unknown[] {
  if (!Array.isArray(saved)) return []
  return saved.map((item) => {
    const old = item as OldDrawing
    if (!old || !("type" in old) || !(old.type in KINDS)) return item
    const style: Record<string, unknown> = { color: old.color, width: old.width, lineStyle: "solid" }
    if (old.type === "rect") Object.assign(style, { fillBackground: true, backgroundColor: old.color, transparency: 85 })
    if (old.type === "text" || old.type === "anchored") Object.assign(style, { textColor: old.color, fontSize: 14 })
    return {
      id: old.id,
      kind: KINDS[old.type],
      // An anchored text ignores its point, but the model needs one.
      points: old.points.length ? old.points : [{ time: 0, price: 0 }],
      style,
      ...(old.text ? { text: old.text } : {}),
      ...(old.screen ? { anchored: old.screen } : {}),
    }
  })
}
