import { useEffect, useRef, useState } from "react"

import type { DrawingController, TextRequest } from "@/lib/drawing/controller"
import type { TextBox } from "@/lib/drawing/text-layout"

/**
 * Typing straight into a drawing. The drawing paints the text, updated on every
 * keystroke; this input lies over it, invisible but for the cursor.
 */
export function DrawingTextInput({ request, controller, color }: {
  request: TextRequest
  controller: DrawingController
  /** Of the cursor. */
  color: string
}) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [value, setValue] = useState(request.value)
  const [box, setBox] = useState<TextBox | null>(null)

  useEffect(() => {
    // After the click that asked for the input has finished.
    const timer = window.setTimeout(() => {
      const element = input.current
      element?.focus()
      element?.setSelectionRange(element.value.length, element.value.length)
    })
    return () => window.clearTimeout(timer)
  }, [])

  // Follows the drawing as it grows, and as the chart scrolls or zooms.
  useEffect(() => {
    controller.typeText(value)
    let frame = 0
    let shown = ""
    const follow = () => {
      const next = controller.textBox(value)
      const key = JSON.stringify(next)
      if (next && key !== shown) {
        shown = key
        setBox(next)
      }
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [controller, value])

  const rows = value.split("\n").length
  return (
    <textarea
      ref={input}
      value={value}
      aria-label="Drawing text"
      wrap="off"
      spellCheck={false}
      className="absolute z-30 m-0 resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre text-transparent outline-none select-text"
      style={
        box
          ? {
              left: box.left,
              top: box.top,
              width: box.width,
              height: rows * box.lineHeight,
              font: box.font,
              textAlign: box.align,
              caretColor: color,
              transform: box.angle ? `rotate(${box.angle}deg)` : undefined,
              transformOrigin: `${box.origin.x}px ${box.origin.y}px`,
            }
          : { left: request.at.x, top: request.at.y, width: 1, height: 16, opacity: 0 }
      }
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => controller.finishText(value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          // Shift+Enter breaks the line, where the tool can show one.
          if (e.shiftKey && controller.multiline()) return
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === "Escape") {
          e.preventDefault()
          controller.escape()
        }
      }}
    />
  )
}
