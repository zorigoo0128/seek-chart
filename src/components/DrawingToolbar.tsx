import { Eye, EyeOff, Lock, LockOpen, MousePointer2, Redo2, Settings2, Trash2, Undo2, X } from "lucide-react"
import { useLayoutEffect, useRef, useState, type ReactNode, useEffect } from "react"

import { Color } from "@/components/ColorPicker"
import { ToolIcon } from "@/components/tool-icons"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { type ControllerState, type DrawingController } from "@/lib/drawing/controller"
import { comboLabel } from "@/lib/keys"
import { TOOLS } from "@/lib/tools"
import { cn } from "@/lib/utils"

export const FLOATING = "chart-panel rounded-3xl border shadow-lg backdrop-blur-sm"

const ACTIVE = "selected"

function ToolButton({ label, side = "right", active, disabled, onClick, children }: {
  label: string
  side?: "right" | "bottom"
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick} className={cn("size-8", active && ACTIVE)}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}

const CELL = 32
const GAP = 2
const PADDING = 14

/**
 * Every button at once, never scrolled: they fill the available height and
 * continue in further columns.
 */
export function DrawingToolbar({ state, controller, visible, shortcuts }: {
  state: ControllerState
  controller: DrawingController
  visible: string[]
  shortcuts: Record<string, string[]>
}) {
  const area = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState(12)
  useLayoutEffect(() => {
    const element = area.current!
    const fit = () => setRows(Math.max(1, Math.floor((element.clientHeight - PADDING + GAP) / (CELL + GAP))))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const shown = (id: string) => visible.includes(id)
  const hint = (id: string, label: string) => {
    const keys = shortcuts[id]?.[0]
    return keys ? `${label} (${comboLabel(keys)})` : label
  }
  const buttons = [
    { id: "cursor", label: "Cursor", icon: <MousePointer2 />, active: state.tool === "cursor", disabled: !state.ready, run: () => controller.setTool("cursor") },
    ...TOOLS.filter((t) => shown(t.id)).map((t) => ({
      id: t.id,
      label: t.label,
      icon: <ToolIcon id={t.id} />,
      active: state.tool === t.id,
      disabled: !state.ready,
      run: () => controller.setTool(t.id),
    })),
    shown("hide") && { id: "hide", label: state.hidden ? "Show drawings" : "Hide drawings", icon: state.hidden ? <EyeOff /> : <Eye />, active: state.hidden, disabled: false, run: () => controller.toggleHidden() },
    shown("undo") && { id: "undo", label: "Undo", icon: <Undo2 />, active: undefined, disabled: !state.canUndo, run: () => controller.undo() },
    shown("redo") && { id: "redo", label: "Redo", icon: <Redo2 />, active: undefined, disabled: !state.canRedo, run: () => controller.redo() },
    shown("delete") && { id: "delete", label: "Delete selected", icon: <X />, active: undefined, disabled: !state.selected, run: () => controller.deleteSelected() },
    shown("clear") && { id: "clear", label: "Remove all drawings (can be undone)", icon: <Trash2 />, active: undefined, disabled: !state.count, run: () => controller.clear() },
  ].filter((b) => b !== false)

  return (
    <div ref={area} className="min-h-0 flex-1">
      <div
        role="toolbar"
        aria-label="Drawing tools"
        className={cn(FLOATING, "pointer-events-auto grid w-fit grid-flow-col gap-0.5 rounded-2xl p-1.5")}
        style={{ gridTemplateRows: `repeat(${Math.min(rows, buttons.length)}, ${CELL}px)` }}
      >
        {buttons.map((b) => (
          <ToolButton key={b.id} label={hint(b.id, b.label)} active={b.active} disabled={b.disabled} onClick={b.run}>
            {b.icon}
          </ToolButton>
        ))}
      </div>
    </div>
  )
}

/** The look and lock of one tool, shown while drawing or with a drawing selected. */
export function StyleBar({ state, controller, onSettings, styleOpen, onStyleOpenChange }: {
  state: ControllerState
  controller: DrawingController
  onSettings: () => void
  styleOpen: boolean
  onStyleOpenChange: (open: boolean) => void
}) {
  const { options } = state
  const hidden = state.tool === "cursor" && !state.selected
  const colored = !hidden && !!(options.color || options.width)
  // A menu left open when its button went away must not come back by itself.
  useEffect(() => {
    if (!colored && styleOpen) onStyleOpenChange(false)
  }, [colored, styleOpen, onStyleOpenChange])
  if (hidden) return null
  return (
    <div className={cn(FLOATING, "pointer-events-auto flex h-11 items-center gap-1.5 px-3")}>
      {(options.color || options.width) && (
        <Color
          label="Drawing style"
          open={styleOpen}
          onOpenChange={onStyleOpenChange}
          value={state.color ?? "#2962ff"}
          onChange={options.color ? (color) => controller.setStyle({ color }) : undefined}
          opacity={state.opacity}
          onOpacity={options.color ? (opacity) => controller.setStyle({ opacity }) : undefined}
          width={state.width}
          onWidth={options.width ? (width) => controller.setStyle({ width }) : undefined}
          lineStyle={state.lineStyle}
          onLineStyle={options.lineStyle ? (lineStyle) => controller.setStyle({ lineStyle }) : undefined}
        />
      )}
      <ToolButton label={state.keepTool ? "Unlock this tool" : "Lock this tool"} side="bottom" active={state.keepTool} onClick={() => controller.toggleKeepTool()}>
        {state.keepTool ? <Lock /> : <LockOpen />}
      </ToolButton>
      {state.inspected && (
        <>
          <Separator orientation="vertical" className="mx-1 !h-5 !self-center" />
          <ToolButton label={state.inspected.kind === "rectangle" ? "Rectangle settings" : "Position settings"} side="bottom" onClick={onSettings}>
            <Settings2 />
          </ToolButton>
        </>
      )}
    </div>
  )
}
