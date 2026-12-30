import { ClipboardPaste, Copy, Redo2, Settings, Trash2, Undo2 } from "lucide-react"
import { DropdownMenu } from "radix-ui"

import type { ControllerState, DrawingController } from "@/lib/drawing/controller"
import { cn } from "@/lib/utils"

export interface ChartMenuPosition {
  /** Where the menu opens, in the window. */
  x: number
  y: number
  /** The same place on the chart's pane, where a paste goes. */
  at: { x: number; y: number }
}

interface Props {
  position: ChartMenuPosition
  state: ControllerState
  controller: DrawingController
  onSettings: () => void
  onClose: () => void
}

const item =
  "data-highlighted:bg-accent flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2 outline-none data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:size-4"

/** The chart's right-click menu. */
export function ChartMenu({ position, state, controller, onSettings, onClose }: Props) {
  return (
    // Not modal, so that another right click on the chart moves the menu there.
    <DropdownMenu.Root open modal={false} onOpenChange={(open) => !open && onClose()}>
      <DropdownMenu.Trigger asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: position.x, top: position.y }} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={2}
          collisionPadding={8}
          aria-label="Chart menu"
          onCloseAutoFocus={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
          className="chart-panel z-50 min-w-44 rounded-xl border p-1 text-sm shadow-lg backdrop-blur-md"
        >
          {state.selected > 0 && (
            <DropdownMenu.Item className={item} onSelect={() => controller.copySelected()}>
              <Copy /> Copy
            </DropdownMenu.Item>
          )}
          {controller.canPaste() && (
            <DropdownMenu.Item className={item} onSelect={() => controller.paste(position.at)}>
              <ClipboardPaste /> Paste
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item className={item} disabled={!state.canUndo} onSelect={() => controller.undo()}>
            <Undo2 /> Undo
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} disabled={!state.canRedo} onSelect={() => controller.redo()}>
            <Redo2 /> Redo
          </DropdownMenu.Item>
          <DropdownMenu.Item className={cn(item, "text-destructive")} disabled={!state.selected} onSelect={() => controller.deleteSelected()}>
            <Trash2 /> Delete
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="bg-foreground/10 mx-1 my-1 h-px" />
          <DropdownMenu.Item className={item} onSelect={onSettings}>
            <Settings /> Settings
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
