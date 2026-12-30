import { ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Timeframe } from "@/lib/candles"
import { cn } from "@/lib/utils"

/** How many timeframes are in view at once. */
const VIEW = 3

/** The timeframes as a strip around the chosen one; the arrows step to the one before or after. */
export function TimeframeCarousel({ timeframes, selected, onSelect }: {
  timeframes: readonly Timeframe[]
  selected: string
  onSelect: (id: string) => void
}) {
  const index = timeframes.findIndex((t) => t.id === selected)
  const start = Math.max(0, Math.min(index - 1, timeframes.length - VIEW))

  const arrow = (step: -1 | 1) => {
    const next = timeframes[index + step]
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={step < 0 ? "Previous timeframe" : "Next timeframe"}
        disabled={!next}
        onClick={() => next && onSelect(next.id)}
      >
        {step < 0 ? <ChevronLeft /> : <ChevronRight />}
      </Button>
    )
  }

  return (
    <div role="group" aria-label="Timeframe" className="flex items-center gap-0.5">
      {arrow(-1)}
      {timeframes.slice(start, start + VIEW).map((t) => (
        <Button
          key={t.id}
          variant="ghost"
          // One width, so the bar stays still while stepping through.
          className={cn("w-11 px-0", t.id === selected && "selected")}
          size="sm"
          aria-pressed={t.id === selected}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </Button>
      ))}
      {arrow(1)}
    </div>
  )
}
