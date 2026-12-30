import { Check, Copy } from "lucide-react"
import { useEffect, useState } from "react"

import { Color } from "@/components/ColorPicker"
import { Row, Section, Toggle } from "@/components/settings/controls"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { Inspected, LevelPrices } from "@/lib/drawing/controller"
import { STATS, type PositionSettings } from "@/lib/position"
import type { RectangleSettings } from "@/lib/preferences"

export type DrawingSettingsChange = (
  kind: Inspected["kind"],
  settings: RectangleSettings | PositionSettings,
  levels?: LevelPrices,
) => void

/** Puts a price on the clipboard, and shows a tick for a moment. */
function CopyButton({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Copy ${label.toLowerCase()}`}
      title={copied ? "Copied" : "Copy to clipboard"}
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  )
}

/** A number field that only reports complete, positive numbers. */
function Num({ label, value, onChange, copy }: {
  label: string
  value: number
  onChange: (value: number) => void
  /** Text for a copy button beside the field. */
  copy?: string
}) {
  const [text, setText] = useState(String(value))
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (Number(text) !== value) setText(String(value))
  }
  return (
    <Row label={label}>
      {copy !== undefined && <CopyButton label={label} text={copy} />}
      <Input
        type="number"
        step="any"
        min={0}
        aria-label={label}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const next = Number(e.target.value)
          if (Number.isFinite(next) && next > 0) onChange(next)
        }}
        onBlur={() => setText(String(value))}
        className="w-36 text-right select-text"
      />
    </Row>
  )
}

function Rectangle({ settings, onChange }: { settings: RectangleSettings; onChange: (s: RectangleSettings) => void }) {
  const set = (patch: Partial<RectangleSettings>) => onChange({ ...settings, ...patch })
  return (
    <Section>
      <Row label="Extend left">
        <Toggle label="Extend left" checked={settings.extendLeft} onChange={(extendLeft) => set({ extendLeft })} />
      </Row>
      <Row label="Extend right">
        <Toggle label="Extend right" checked={settings.extendRight} onChange={(extendRight) => set({ extendRight })} />
      </Row>
      <Row label="Border">
        <Toggle label="Show border" checked={settings.showBorder} onChange={(showBorder) => set({ showBorder })} />
        <Color label="Border color" value={settings.color} onChange={(color) => set({ color, showBorder: true })} />
      </Row>
      <Row label="Background">
        <Toggle label="Show background" checked={settings.fillBackground} onChange={(fillBackground) => set({ fillBackground })} />
        <Color
          label="Background color"
          value={settings.backgroundColor}
          onChange={(backgroundColor) => set({ backgroundColor })}
          opacity={100 - settings.transparency}
          onOpacity={(opacity) => set({ transparency: 100 - opacity })}
        />
      </Row>
    </Section>
  )
}

function Position({ inspected, precision, onChange }: {
  inspected: Extract<Inspected, { kind: "position" }>
  precision: number
  onChange: (s: PositionSettings, levels?: LevelPrices) => void
}) {
  const [tab, setTab] = useState<"inputs" | "style">("inputs")
  const [problem, setProblem] = useState("")
  const { settings, levels, lots, capped } = inspected
  const set = (patch: Partial<PositionSettings>) => onChange({ ...settings, ...patch })
  const round = (v: number) => Number(v.toFixed(precision))

  const setLevel = (patch: Partial<LevelPrices>) => {
    const current = levels!
    // Moving the entry keeps the stop and target prices.
    const next = { entry: current.entry, stop: current.stop, target: current.target, ...patch }
    const sign = current.side === "long" ? 1 : -1
    if ((next.entry - next.stop) * sign <= 0 || (next.target - next.entry) * sign <= 0) {
      return setProblem(
        current.side === "long" ? "A long needs stop < entry < target." : "A short needs target < entry < stop.",
      )
    }
    setProblem("")
    onChange(settings, next)
  }

  return (
    <>
      {/* One track with the chosen half raised, so the two read as tabs rather than actions. */}
      <div role="tablist" className="bg-foreground/5 flex shrink-0 gap-1 rounded-full p-1">
        {(["inputs", "style"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className="text-muted-foreground hover:text-foreground aria-selected:bg-foreground/15 aria-selected:text-foreground focus-visible:ring-ring h-7 flex-1 cursor-pointer rounded-full font-medium outline-none focus-visible:ring-2 aria-selected:shadow-sm"
            onClick={() => setTab(id)}
          >
            {id === "inputs" ? "Inputs" : "Style"}
          </button>
        ))}
      </div>
      {tab === "inputs" ? (
        <>
          <Section>
          <Num label="Account size (USD)" value={settings.accountUsd} onChange={(accountUsd) => set({ accountUsd })} />
          <Num label="Risk (%)" value={settings.riskPercent} onChange={(riskPercent) => set({ riskPercent: Math.min(100, riskPercent) })} />
          <Num label="Leverage" value={settings.leverage} onChange={(leverage) => set({ leverage })} />
          </Section>
          {levels ? (
            <>
              <Section>
              <Num label="Entry price" value={round(levels.entry)} copy={levels.entry.toFixed(precision)} onChange={(entry) => setLevel({ entry })} />
              <Num label="Profit level" value={round(levels.target)} copy={levels.target.toFixed(precision)} onChange={(target) => setLevel({ target })} />
              <Num label="Stop level" value={round(levels.stop)} copy={levels.stop.toFixed(precision)} onChange={(stop) => setLevel({ stop })} />
              <Row label="Lot size">
                <output aria-label="Lot size" className="font-medium tabular-nums">{lots!.toFixed(2)}</output>
              </Row>
              </Section>
              {problem && <p role="alert" className="text-destructive">{problem}</p>}
              {capped && <p className="text-muted-foreground">Limited by leverage: the risk is below the percent above.</p>}
            </>
          ) : (
            <p className="text-muted-foreground">Used for new positions. Place one, or select one, to set its prices.</p>
          )}
        </>
      ) : (
        <>
          <Section>
          <Row label="Stop color">
            <Color label="Stop color" value={settings.stopColor} onChange={(stopColor) => set({ stopColor })} />
          </Row>
          <Row label="Target color">
            <Color label="Target color" value={settings.targetColor} onChange={(targetColor) => set({ targetColor })} />
          </Row>
          <Row label="Text color">
            <Color label="Text color" value={settings.textColor} onChange={(textColor) => set({ textColor })} />
          </Row>
          <Num label="Text size" value={settings.fontSize} onChange={(v) => set({ fontSize: Math.min(32, Math.max(8, v)) })} />
          <Row label="Compact stats">
            <Toggle label="Compact stats" checked={settings.compactStats} onChange={(compactStats) => set({ compactStats })} />
          </Row>
          <Row label="Price arrow">
            <Toggle label="Price arrow" checked={settings.priceArrow} onChange={(priceArrow) => set({ priceArrow })} />
          </Row>
          </Section>
          <Section title="Stats shown">
          {STATS.map((s) => (
            <Row key={s.id} label={s.label}>
              <Toggle label={s.label} checked={settings.positionStats[s.id]} onChange={(on) => set({ positionStats: { ...settings.positionStats, [s.id]: on } })} />
            </Row>
          ))}
          </Section>
        </>
      )}
    </>
  )
}

/** Settings of one drawing tool, opened from the style bar. */
export function DrawingSettings({ inspected, open, onOpenChange, precision, onChange }: {
  inspected: Inspected | null
  open: boolean
  onOpenChange: (open: boolean) => void
  precision: number
  onChange: DrawingSettingsChange
}) {
  if (!inspected) return null
  const title = inspected.kind === "rectangle" ? "Rectangle settings" : "Position settings"
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent movable aria-describedby={undefined} className="!max-w-[420px]">
        <DialogTitle>{title}</DialogTitle>
        <div key={inspected.id ?? "new"} className="flex max-h-[65vh] flex-col gap-3 overflow-x-hidden overflow-y-auto pr-1">
          {inspected.kind === "rectangle" ? (
            <Rectangle settings={inspected.settings} onChange={(s) => onChange("rectangle", s)} />
          ) : (
            <Position inspected={inspected} precision={precision} onChange={(s, levels) => onChange("position", s, levels)} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
