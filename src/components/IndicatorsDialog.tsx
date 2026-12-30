import { Color } from "@/components/ColorPicker"
import { Row, Section, Toggle } from "@/components/settings/controls"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { defaultKillzones, ZONES, type KillzoneSettings, type Zone, type ZoneId } from "@/lib/indicators/killzones"

/** A pixel count, applied as soon as it is a number. */
function Pixels({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <Row label={label}>
      <Input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Math.round(Number(e.target.value)) || min)))}
        className="w-24 text-right select-text"
      />
    </Row>
  )
}

function Killzones({ settings, onChange }: { settings: KillzoneSettings; onChange: (next: KillzoneSettings) => void }) {
  const set = (patch: Partial<KillzoneSettings>) => onChange({ ...settings, ...patch })
  const setZone = (id: ZoneId, patch: Partial<Zone>) => set({ zones: { ...settings.zones, [id]: { ...settings.zones[id], ...patch } } })
  return (
    <>
      <p className="text-muted-foreground px-4 text-xs">Times are New York time. Shown on timeframes below 4h.</p>
      <Section title="Sessions">
      {ZONES.map(({ id, label }) => {
        const zone = settings.zones[id]
        const time = (key: "start" | "end", name: string) => (
          <input
            type="time"
            aria-label={`${label} ${name}`}
            value={zone[key]}
            onChange={(e) => e.target.value && setZone(id, { [key]: e.target.value })}
            className="bg-transparent h-8 rounded-md border px-1 tabular-nums select-text"
          />
        )
        return (
          <Row key={id} label={label}>
            <Toggle label={`Show ${label}`} checked={zone.show} onChange={(show) => setZone(id, { show })} />
            {time("start", "start")}
            {time("end", "end")}
            <Color label={`${label} color`} value={zone.color} onChange={(color) => setZone(id, { color })} opacity={zone.opacity} onOpacity={(opacity) => setZone(id, { opacity })} />
          </Row>
        )
      })}
      </Section>
      <Section title="Layout">
      <Row label="All in one row">
        <Toggle label="All in one row" checked={settings.singleRow} onChange={(singleRow) => set({ singleRow })} />
      </Row>
      <Pixels label="Row height (px)" value={settings.laneHeight} min={3} max={30} onChange={(laneHeight) => set({ laneHeight })} />
      <Pixels label="Distance from bottom (px)" value={settings.bottomOffset} min={0} max={200} onChange={(bottomOffset) => set({ bottomOffset })} />
      </Section>
      <Button variant="secondary" size="sm" className="shrink-0 self-start" onClick={() => onChange({ ...defaultKillzones(), show: true })}>
        Restore defaults
      </Button>
    </>
  )
}

/** The built-in indicators, each switched on here and set up below its switch. */
export function IndicatorsDialog({ open, onOpenChange, killzones, onKillzones }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  killzones: KillzoneSettings
  onKillzones: (next: KillzoneSettings) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent movable aria-describedby={undefined} className="!max-w-[500px]">
        <DialogTitle>Indicators</DialogTitle>
        <div className="flex max-h-[65vh] flex-col gap-3 overflow-x-hidden overflow-y-auto pr-1">
          <Section>
            <Row label="ICT Killzones">
              <Toggle label="ICT Killzones" checked={killzones.show} onChange={(show) => onKillzones({ ...killzones, show })} />
            </Row>
          </Section>
          {killzones.show && <Killzones settings={killzones} onChange={onKillzones} />}
        </div>
      </DialogContent>
    </Dialog>
  )
}
