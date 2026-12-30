"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Dialog as DialogPrimitive } from "radix-ui"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      // Not dimmed, so a see-through dialog is the same color as the sidebar.
      className={cn("cn-dialog-overlay fixed inset-0 isolate z-50 !bg-transparent !backdrop-blur-none", className)}
      {...props}
    />
  )
}

/** The strip along the top of a movable dialog that drags it. */
const HANDLE = 56
const CONTROLS = "button, input, select, textarea, a, label, [role=slider], [role=switch], [role=tab]"

/** Moves a dialog by its top strip, keeping enough of it in the window to grab again. */
function useMovable() {
  const [offset, setOffset] = React.useState({ x: 0, y: 0 })
  const drag = React.useRef<((e: React.PointerEvent) => void) | null>(null)

  const onHandle = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    return (
      // Menus opened from the dialog are elsewhere in the page, but their events come here.
      e.currentTarget.contains(target) &&
      !target.closest(CONTROLS) &&
      e.clientY - e.currentTarget.getBoundingClientRect().top < HANDLE
    )
  }

  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || !onHandle(e)) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      const box = e.currentTarget.getBoundingClientRect()
      const start = { x: e.clientX, y: e.clientY }
      const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
      drag.current = (move) => {
        const dx = clamp(move.clientX - start.x, 80 - box.right, window.innerWidth - 80 - box.left)
        const dy = clamp(move.clientY - start.y, -box.top, window.innerHeight - HANDLE - box.top)
        setOffset({ x: offset.x + dx, y: offset.y + dy })
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (drag.current) return drag.current(e)
      e.currentTarget.style.cursor = onHandle(e) ? "move" : ""
    },
    onLostPointerCapture: () => {
      drag.current = null
    },
  }
  const translate = `calc(-50% + ${offset.x}px) calc(-50% + ${offset.y}px)`
  return { handlers, translate }
}

/** Rendered only while the dialog is open, so the next opening is centered again. */
function MovableContent({ style, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  const { handlers, translate } = useMovable()
  // The dialog style's duration would otherwise ease every move, trailing the mouse.
  return <DialogPrimitive.Content {...props} {...handlers} style={{ ...style, translate, transition: "none" }} />
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  overlayClassName,
  movable = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  overlayClassName?: string
  /** Lets the dialog be dragged by its top strip. It opens centered again. */
  movable?: boolean
}) {
  const Content = movable ? MovableContent : DialogPrimitive.Content
  return (
    <DialogPortal>
      <DialogOverlay className={overlayClassName} />
      <Content
        data-slot="dialog-content"
        className={cn(
          "cn-dialog-content chart-panel backdrop-blur-md fixed top-1/2 left-1/2 z-50 w-full -translate-x-1/2 -translate-y-1/2 outline-none",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close data-slot="dialog-close" asChild>
            <Button variant="ghost" className="cn-dialog-close" size="icon-sm">
              <XIcon  />
              <span className="sr-only">Close</span>
            </Button>
          </DialogPrimitive.Close>
        )}
      </Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("cn-dialog-header flex flex-col", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "cn-dialog-footer flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("cn-dialog-title cn-font-heading", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("cn-dialog-description", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
