import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { parseInterval, TIMEFRAMES, type Timeframe } from "@/lib/candles"

const UNITS: Record<string, string> = { M: "minute", H: "hour" }

function describe(t: Timeframe) {
  if (t.id === "D") return "1 day"
  if (t.id === "W") return "1 week"
  if (t.id === "M") return "1 month"
  const count = Number(t.id.slice(1))
  return `${count} ${UNITS[t.id[0]]}${count > 1 ? "s" : ""}`
}

function Form({ initial, onPick }: { initial: string; onPick: (id: string) => void }) {
  const [text, setText] = useState(initial)
  const match = parseInterval(text)
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (match) onPick(match.id)
      }}
    >
      <Input
        ref={(el) => {
          if (el && document.activeElement !== el) el.focus()
        }}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Interval"
        className="text-center text-lg select-text"
      />
      <p role="status" className="text-muted-foreground text-center">
        {match ? `${describe(match)} (Enter)` : "Not available"}
      </p>
      <div className="flex flex-wrap justify-center gap-1">
        {TIMEFRAMES.map((t) => (
          <Button key={t.id} type="button" size="sm" variant={t.id === match?.id ? "default" : "secondary"} onClick={() => onPick(t.id)}>
            {t.label}
          </Button>
        ))}
      </div>
    </form>
  )
}

/** Opened by typing a number on the chart, as in TradingView. */
export function IntervalDialog({ initial, onClose, onPick }: {
  /** The key that opened it; `null` while closed. */
  initial: string | null
  onClose: () => void
  onPick: (id: string) => void
}) {
  return (
    <Dialog open={initial !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="!max-w-[320px]">
        <DialogTitle className="text-center">Change interval</DialogTitle>
        {initial !== null && (
          <Form
            initial={initial}
            onPick={(id) => {
              onPick(id)
              onClose()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
