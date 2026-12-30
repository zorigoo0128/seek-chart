import { Pause, Play, Scissors, StepForward, X } from "lucide-react"
import { DropdownMenu } from "radix-ui"

import { FLOATING } from "@/components/DrawingToolbar"
import { Button } from "@/components/ui/button"
import { SPEEDS, type Replay } from "@/lib/replay"
import { cn } from "@/lib/utils"

/** The bar replay controls, beside the timeframe bar. */
export function ReplayBar({ replay, onChange, onForward, onClose }: {
  replay: Replay
  onChange: (patch: Partial<Replay>) => void
  onForward: () => void
  onClose: () => void
}) {
  const waiting = replay.until === null
  return (
    <div role="toolbar" aria-label="Bar replay" className={cn(FLOATING, "pointer-events-auto flex h-11 items-center gap-0.5 px-2")}>
      <Button variant="ghost" size="sm" aria-pressed={replay.selecting} className={cn(replay.selecting && "selected")} onClick={() => onChange({ selecting: !replay.selecting, playing: false })}>
        <Scissors /> Select bar
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label={replay.playing ? "Pause" : "Play"} title={replay.playing ? "Pause" : "Play"} disabled={waiting} onClick={() => onChange({ playing: !replay.playing, selecting: false })}>
        {replay.playing ? <Pause /> : <Play />}
      </Button>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label="Play speed" title="Play speed" className="tabular-nums">{replay.speed}x</Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content sideOffset={8} className="chart-panel backdrop-blur-md z-50 min-w-20 rounded-xl border p-1 text-sm shadow-lg">
            <DropdownMenu.RadioGroup value={String(replay.speed)} onValueChange={(v) => onChange({ speed: Number(v) })}>
              {SPEEDS.map((speed) => (
                <DropdownMenu.RadioItem key={speed} value={String(speed)} className="data-[highlighted]:bg-accent data-[state=checked]:font-semibold cursor-pointer rounded-lg px-3 py-1 outline-none">
                  {speed}x
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Button variant="ghost" size="icon-sm" aria-label="Forward one bar" title="Forward one bar" disabled={waiting || replay.playing} onClick={onForward}>
        <StepForward />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Exit replay" title="Exit replay" onClick={onClose}>
        <X />
      </Button>
    </div>
  )
}
