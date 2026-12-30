import { useState } from "react"

import { Row, Section, Toggle } from "@/components/settings/controls"
import { ToolIcon } from "@/components/tool-icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { TOOLBAR_BUTTONS, TOOLBAR_IDS, type Preferences } from "@/lib/preferences"
import { TOOLS } from "@/lib/tools"

export function ToolsTab({ preferences, onChange }: { preferences: Preferences; onChange: (next: Preferences) => void }) {
  const [query, setQuery] = useState("")
  const set = (ids: string[], on: boolean) =>
    onChange({
      ...preferences,
      tools: TOOLBAR_IDS.filter((x) => (ids.includes(x) ? on : preferences.tools.includes(x))),
    })
  const toggle = (id: string, label: string) => (
    <Toggle label={`Show ${label}`} checked={preferences.tools.includes(id)} onChange={(on) => set([id], on)} />
  )
  const toolIds = TOOLS.map((t) => t.id)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground">
        Choose what the drawing toolbar shows. Hidden tools still work through their shortcuts. With the lock on, the
        selected tool stays active after each drawing.
      </p>
      <Section title="Buttons">
        {TOOLBAR_BUTTONS.map(({ id, label }) => (
          <Row key={id} label={label}>{toggle(id, label)}</Row>
        ))}
      </Section>
      <Section
        title="Drawing tools"
        actions={
          <>
            <Button size="xs" variant="secondary" aria-label="Show all tools" onClick={() => set(toolIds, true)}>All</Button>
            <Button size="xs" variant="secondary" aria-label="Hide all tools" onClick={() => set(toolIds, false)}>None</Button>
          </>
        }
        above={<Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tools" aria-label="Search tools" className="shrink-0 select-text" />}
      >
        {TOOLS.filter((t) => t.label.toLowerCase().includes(query.toLowerCase())).map(({ id, label }) => (
          <div key={id} className="flex min-h-12 items-center gap-3 py-2 [&>svg]:size-5">
            <ToolIcon id={id} />
            <span className="flex-1">{label}</span>
            {toggle(id, label)}
          </div>
        ))}
      </Section>
    </div>
  )
}
