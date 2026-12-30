import { Check, ChevronDown } from "lucide-react"
import { Select } from "radix-ui"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"

/** A group of settings on its own card, with a line between each. */
export function Section({ title, actions, above, children }: {
  title?: string
  /** Buttons beside the title. */
  actions?: ReactNode
  /** Something between the title and the card, like a search field. */
  above?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      {title && (
        <div className="flex items-center gap-2 px-4">
          <h3 className="text-muted-foreground flex-1 font-medium">{title}</h3>
          {actions}
        </div>
      )}
      {above}
      <div className="bg-foreground/5 divide-foreground/10 divide-y rounded-2xl px-4 empty:hidden">{children}</div>
    </section>
  )
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 py-2">
      <span>{label}</span>
      <div className="flex items-center gap-3">{children}</div>
    </div>
  )
}

export function Toggle({ label, checked, onChange, disabled }: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return <Switch aria-label={label} checked={checked} onCheckedChange={onChange} disabled={disabled} />
}

export function Choice<T extends string>({ value, options, onChange }: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {options.map((o) => (
        <Button key={o.value} size="sm" variant={o.value === value ? "default" : "secondary"} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </Button>
      ))}
    </div>
  )
}

export function Combobox<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <Select.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <Select.Trigger aria-label={label} className="bg-background/40 flex h-8 w-36 cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5">
        <Select.Value />
        <Select.Icon>
          <ChevronDown className="size-4 opacity-60" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content position="popper" sideOffset={4} className="chart-panel z-[60] min-w-(--radix-select-trigger-width) rounded-xl border p-1 text-sm shadow-xl backdrop-blur-md">
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} className="data-highlighted:bg-accent flex h-8 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 outline-none">
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check className="size-4" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

export function Opacity({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-primary w-40 cursor-pointer"
      />
      <span className="w-10 text-right tabular-nums">{value}%</span>
    </div>
  )
}
