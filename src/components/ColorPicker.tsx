import { Plus } from "lucide-react"
import { Popover } from "radix-ui"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { SWATCHES, withOpacity } from "@/lib/colors"
import type { LineKind } from "@/lib/preferences"
import { cn } from "@/lib/utils"

const DASHES: Record<LineKind, string | undefined> = { solid: undefined, dashed: "6 4", dotted: "2 3" }
const STYLE_NAMES: Record<LineKind, string> = { solid: "Solid", dashed: "Dashed", dotted: "Dotted" }

function Line({ width, style = "solid" }: { width: number; style?: LineKind }) {
  return (
    <svg width="24" height="10" aria-hidden>
      <line x1="1" y1="5" x2="23" y2="5" stroke="currentColor" strokeWidth={width} strokeDasharray={DASHES[style]} />
    </svg>
  )
}

function Segments<T extends string | number>({ name, value, options, onChange, draw, label }: {
  name: string
  value: T | null
  options: readonly T[]
  onChange: (value: T) => void
  draw: (option: T) => ReactNode
  label: (option: T) => string
}) {
  return (
    <div>
      <div className="text-muted-foreground mb-1 text-xs">{name}</div>
      <div className="bg-muted flex gap-0.5 rounded-lg p-0.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-label={label(option)}
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={cn("flex h-7 flex-1 cursor-pointer items-center justify-center rounded-md", option === value ? "bg-foreground text-background" : "hover:bg-background/60")}
          >
            {draw(option)}
          </button>
        ))}
      </div>
    </div>
  )
}

export interface ColorPickerProps {
  label: string
  /** `#rrggbb`. Leave out, with `onChange`, where there is no color to choose. */
  value?: string
  onChange?: (color: string) => void
  /** Each further section shows only when its handler is given. */
  opacity?: number
  onOpacity?: (opacity: number) => void
  width?: number | null
  onWidth?: (width: number) => void
  lineStyle?: LineKind | null
  onLineStyle?: (style: LineKind) => void
  /** To open the menu from elsewhere; leave out to let the swatch handle it. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/** A color swatch that opens one menu with everything about how the thing looks. */
export function Color({ label, value, onChange, opacity = 100, onOpacity, width, onWidth, lineStyle, onLineStyle, open, onOpenChange }: ColorPickerProps) {
  const color = value?.toLowerCase()
  const [own, setOwn] = useState(false)
  const shown = open ?? own
  const setShown = onOpenChange ?? setOwn
  const trigger = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)

  // The chart keeps presses on a drawing to itself, so the popover never hears
  // of them. Listen before it does.
  useEffect(() => {
    if (!shown) return
    const press = (e: PointerEvent) => {
      const target = e.target as Node
      if (!content.current?.contains(target) && !trigger.current?.contains(target)) setShown(false)
    }
    window.addEventListener("pointerdown", press, true)
    return () => window.removeEventListener("pointerdown", press, true)
  }, [shown, setShown])

  return (
    <Popover.Root open={shown} onOpenChange={setShown}>
      <Popover.Trigger asChild>
        <button ref={trigger} type="button" aria-label={label} title={label} data-color={color} className="bg-background/40 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border">
          {onChange && color ? (
            <span className="block size-5 rounded-[5px] border border-white/20" style={{ background: withOpacity(color, onOpacity ? opacity : 100) }} />
          ) : (
            <Line width={width ?? 2} style={lineStyle ?? "solid"} />
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={content}
          aria-label={`${label} options`}
          sideOffset={8}
          collisionPadding={8}
          className="chart-panel backdrop-blur-md pointer-events-auto z-[60] flex max-h-(--radix-popover-content-available-height) w-64 flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-2xl border p-3 text-sm shadow-xl select-none"
        >
          {onChange && (
            <>
              <div className="flex flex-col gap-1">
                {SWATCHES.map((row, i) => (
                  <div key={i} className={cn("grid grid-cols-10 gap-1", i === 2 && "mt-1")}>
                    {row.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        aria-label={swatch}
                        aria-pressed={swatch === color}
                        onClick={() => onChange(swatch)}
                        className={cn("aspect-square cursor-pointer rounded-[4px] border border-white/10", swatch === color && "ring-foreground ring-offset-popover ring-2 ring-offset-1")}
                        style={{ background: swatch }}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <label className="hover:bg-muted relative flex size-7 cursor-pointer items-center justify-center rounded-md border" title="Custom color">
                <Plus className="size-4" />
                <input type="color" aria-label="Custom color" value={color ?? "#2962ff"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
              </label>
            </>
          )}
          {onOpacity && (
            <div>
              <div className="text-muted-foreground mb-1 text-xs">Opacity</div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  aria-label="Opacity"
                  value={opacity}
                  onChange={(e) => onOpacity(Number(e.target.value))}
                  className="opacity-slider flex-1"
                  style={{ "--slider-color": color ?? "#2962ff" } as React.CSSProperties}
                />
                <span className="w-11 rounded-md border py-0.5 text-center text-xs tabular-nums">{opacity}%</span>
              </div>
            </div>
          )}
          {onWidth && (
            <Segments name="Thickness" value={width ?? null} options={[1, 2, 3, 4]} onChange={onWidth} label={(w) => `Line width ${w}`} draw={(w) => <Line width={w} />} />
          )}
          {onLineStyle && (
            <Segments name="Line style" value={lineStyle ?? null} options={["solid", "dashed", "dotted"] as const} onChange={onLineStyle} label={(s) => STYLE_NAMES[s]} draw={(s) => <Line width={2} style={s} />} />
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
