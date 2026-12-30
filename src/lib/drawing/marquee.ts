import type { Scene } from "lightweight-charts-drawing"

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

type Point = { x: number; y: number }

const overlaps = (box: Box, left: number, top: number, right: number, bottom: number) =>
  left <= box.right && right >= box.left && top <= box.bottom && bottom >= box.top

/** Whether the segment a-b passes through the box (Liang-Barsky clipping). */
export function segmentHits(box: Box, a: Point, b: Point) {
  let from = 0
  let to = 1
  const dx = b.x - a.x
  const dy = b.y - a.y
  for (const [p, q] of [
    [-dx, a.x - box.left],
    [dx, box.right - a.x],
    [-dy, a.y - box.top],
    [dy, box.bottom - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return false
    } else if (p < 0) from = Math.max(from, q / p)
    else to = Math.min(to, q / p)
  }
  return from <= to
}

const path = (box: Box, pts: Point[], closed: boolean) =>
  pts.some((p, i) => (i > 0 || closed) && segmentHits(box, pts.at(i - 1)!, p))

/** Whether anything a drawing paints touches the box. */
export function hitsBox(scene: Scene, box: Box): boolean {
  return scene.some((item) => {
    switch (item.t) {
      case "line":
        return segmentHits(box, item.a, item.b)
      case "polyline":
        return path(box, item.pts, false)
      case "polygon":
        return path(box, item.pts, true)
      case "rect":
      case "image":
        return overlaps(box, item.x, item.y, item.x + item.w, item.y + item.h)
      case "circle":
        return overlaps(box, item.cx - item.r, item.cy - item.r, item.cx + item.r, item.cy + item.r)
      case "ellipse":
        return overlaps(box, item.cx - item.rx, item.cy - item.ry, item.cx + item.rx, item.cy + item.ry)
      case "text": {
        const width = item.text.length * item.size * 0.55
        const left = item.x - (item.anchor === "middle" ? width / 2 : item.anchor === "end" ? width : 0)
        return overlaps(box, left, item.y - item.size, left + width, item.y + item.size)
      }
      case "group":
        return hitsBox(item.items, box)
      default:
        return false
    }
  })
}
