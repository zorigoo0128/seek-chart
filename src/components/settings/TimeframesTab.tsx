import { Row, Section, Toggle } from "@/components/settings/controls"
import { TIMEFRAMES } from "@/lib/candles"
import type { Preferences } from "@/lib/preferences"

export function TimeframesTab({ preferences, onChange }: { preferences: Preferences; onChange: (next: Preferences) => void }) {
  const shown = preferences.timeframes
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">Choose the timeframes on the chart's top bar. At least one stays on.</p>
      <Section>
      {TIMEFRAMES.map((t) => {
        const on = shown.includes(t.id)
        return (
          <Row key={t.id} label={t.label}>
            <Toggle
              label={`Show timeframe ${t.label}`}
              checked={on}
              disabled={on && shown.length === 1}
              onChange={(checked) =>
                onChange({
                  ...preferences,
                  timeframes: TIMEFRAMES.map((x) => x.id as string).filter((id) => (id === t.id ? checked : shown.includes(id))),
                })
              }
            />
          </Row>
        )
      })}
      </Section>
    </div>
  )
}
