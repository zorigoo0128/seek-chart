import { Color, type ColorPickerProps } from "@/components/ColorPicker"
import { Choice, Combobox, Row, Section, Toggle } from "@/components/settings/controls"
import { Button } from "@/components/ui/button"
import { isLight } from "@/lib/colors"
import { DEFAULT_CHART, type ChartAppearance, type Preferences } from "@/lib/preferences"

export function ChartTab({ preferences, onChange }: { preferences: Preferences; onChange: (next: Preferences) => void }) {
  const chart = preferences.chart
  const set = (patch: Partial<ChartAppearance>) => onChange({ ...preferences, chart: { ...chart, ...patch } })
  const color = (key: keyof ChartAppearance, label: string, more?: Partial<ColorPickerProps>) => (
    <Color label={label} value={chart[key] as string} onChange={(value) => set({ [key]: value })} {...more} />
  )
  const toggle = (key: keyof ChartAppearance, label: string) => (
    <Toggle label={label} checked={chart[key] as boolean} onChange={(value) => set({ [key]: value })} />
  )

  /** A color that follows something else until one is picked. */
  const auto = (key: "priceLineColor", label: string, follows: string, more?: Partial<ColorPickerProps>) => (
    <>
      <Button variant="secondary" size="sm" aria-label={`${label}: automatic`} disabled={!chart[key]} onClick={() => set({ [key]: "" })}>
        Auto
      </Button>
      <Color label={label} value={chart[key] || follows} onChange={(value) => set({ [key]: value })} {...more} />
    </>
  )
  const text = isLight(chart.backgroundColor) ? "#131722" : "#b2b5be"
  /** The menu sections of a line: opacity, thickness and style. */
  const line = (prefix: "crosshair" | "session" | "priceLine" | "scaleBorder"): Partial<ColorPickerProps> => ({
    opacity: chart[`${prefix}Opacity`],
    onOpacity: (opacity) => set({ [`${prefix}Opacity`]: opacity }),
    width: chart[`${prefix}Width`],
    onWidth: (width) => set({ [`${prefix}Width`]: width }),
    lineStyle: chart[`${prefix}Style`],
    onLineStyle: (style) => set({ [`${prefix}Style`]: style }),
  })

  return (
    <div className="flex flex-col gap-4">
      <Section title="Candles (up, down)">
        <Row label="Body">{color("upColor", "Up body color")}{color("downColor", "Down body color")}</Row>
        <Row label="Borders">
          {toggle("borderVisible", "Show candle borders")}
          {/* Picking a border color also switches borders on. */}
          <Color label="Up border color" value={chart.borderUpColor} onChange={(v) => set({ borderUpColor: v, borderVisible: true })} />
          <Color label="Down border color" value={chart.borderDownColor} onChange={(v) => set({ borderDownColor: v, borderVisible: true })} />
        </Row>
        <Row label="Wicks">{color("wickUpColor", "Up wick color")}{color("wickDownColor", "Down wick color")}</Row>
      </Section>
      <Section title="Background">
        <Row label="Fill">
          <Choice
            value={chart.gradient ? "gradient" : "solid"}
            options={[{ value: "solid", label: "Solid" }, { value: "gradient", label: "Gradient" }]}
            onChange={(v) => set({ gradient: v === "gradient" })}
          />
        </Row>
        <Row label={chart.gradient ? "Colors (top, bottom)" : "Color"}>
          {color("backgroundColor", "Background color")}
          {chart.gradient && color("backgroundBottomColor", "Background bottom color")}
        </Row>
      </Section>
      <Section title="Sidebar and floating bars">
        <Row label="Sidebar and bars">
          {color("panelColor", "Floating bar color", { opacity: chart.panelOpacity, onOpacity: (panelOpacity) => set({ panelOpacity }) })}
        </Row>
        <Row label="Selection">
          {color("selectedColor", "Selection color", { opacity: chart.selectedOpacity, onOpacity: (selectedOpacity) => set({ selectedOpacity }) })}
        </Row>
      </Section>
      <Section title="Grid lines">
        <Row label="Vertical">{toggle("vertLines", "Show vertical lines")}{color("vertLineColor", "Vertical line color")}</Row>
        <Row label="Horizontal">{toggle("horzLines", "Show horizontal lines")}{color("horzLineColor", "Horizontal line color")}</Row>
      </Section>
      <Section title="Crosshair">
        <Row label="Behavior">
          <Combobox
            label="Crosshair behavior"
            value={chart.crosshairMode}
            options={[{ value: "normal", label: "Free" }, { value: "magnet", label: "Magnet" }, { value: "hidden", label: "Hidden" }]}
            onChange={(crosshairMode) => set({ crosshairMode })}
          />
        </Row>
        <Row label="Line">{color("crosshairColor", "Crosshair color", line("crosshair"))}</Row>
      </Section>
      <Section title="Session breaks">
        <Row label="Line (intraday timeframes)">
          {toggle("sessionBreaks", "Show session breaks")}
          {color("sessionColor", "Session break color", line("session"))}
        </Row>
      </Section>
      <Section title="Current price line">
        <Row label="Line">
          {toggle("priceLine", "Show current price line")}
          {auto("priceLineColor", "Price line color", chart.upColor, line("priceLine"))}
        </Row>
      </Section>
      <Section title="Spread (bid and ask)">
        <Row label="Lines (bid, ask)">
          {toggle("spread", "Show spread")}
          {color("bidColor", "Bid line color")}
          {color("askColor", "Ask line color")}
        </Row>
      </Section>
      <Section title="Scale borders (price and time)">
        <Row label="Line">{color("scaleBorderColor", "Scale border color", line("scaleBorder"))}</Row>
      </Section>
      <Section title="Scale text">
        {/* Until one is picked, the text follows the background. */}
        <Row label="Price levels">{color("priceTextColor", "Price text color", { value: chart.priceTextColor || text })}</Row>
        <Row label="Timeline">{color("timeTextColor", "Time text color", { value: chart.timeTextColor || text })}</Row>
      </Section>
      <Section title="Legend">
        <Row label="Show OHLC values">{toggle("showOhlc", "Show OHLC values")}</Row>
      </Section>
      <Button variant="secondary" className="self-start" onClick={() => set(DEFAULT_CHART)}>
        Restore default look
      </Button>
    </div>
  )
}
