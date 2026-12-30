import { X } from "lucide-react"
import { useEffect, useState } from "react"

import { Section } from "@/components/settings/controls"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { comboLabel, comboOf, isReserved } from "@/lib/keys"
import { ACTIONS, assignShortcut, defaultShortcuts, type Preferences } from "@/lib/preferences"

export function ShortcutsTab({ preferences, onChange, recording, onRecording }: {
  preferences: Preferences
  onChange: (next: Preferences) => void
  recording: string | null
  onRecording: (id: string | null) => void
}) {
  const [note, setNote] = useState("")
  const [query, setQuery] = useState("")
  const labelOf = (id: string) => ACTIONS.find((a) => a.id === id)!.label

  useEffect(() => {
    if (!recording) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === "Escape") return onRecording(null)
      const combo = comboOf(e)
      if (!combo) return
      if (isReserved(combo)) return setNote(`${comboLabel(combo)} is reserved. Try another.`)
      const { next, taken } = assignShortcut(preferences.shortcuts, recording, combo)
      onChange({ ...preferences, shortcuts: next })
      setNote(taken.length ? `${comboLabel(combo)} was removed from ${taken.map(labelOf).join(", ")}.` : "")
      onRecording(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [recording, preferences, onChange, onRecording])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground">Click a shortcut, then press the new keys. Esc cancels. To change the interval, just type a number on the chart.</p>
        <Button variant="secondary" size="sm" onClick={() => onChange({ ...preferences, shortcuts: defaultShortcuts() })}>
          Restore defaults
        </Button>
      </div>
      {note && <p role="status" className="text-amber-400">{note}</p>}
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter commands and tools" aria-label="Filter shortcuts" className="shrink-0 select-text" />
      {["Commands", "Drawing tools"].map((group) => (
        <Section key={group} title={group}>
          {ACTIONS.filter((a) => a.group === group && a.label.toLowerCase().includes(query.toLowerCase())).map(({ id, label }) => {
            const keys = preferences.shortcuts[id] ?? []
            return (
              <div key={id} className="flex min-h-12 items-center gap-2 py-2">
                <span className="flex-1">{label}</span>
                <Button
                  variant={recording === id ? "default" : "secondary"}
                  size="sm"
                  className="min-w-32"
                  aria-label={`Shortcut for ${label}`}
                  onClick={() => {
                    setNote("")
                    onRecording(recording === id ? null : id)
                  }}
                >
                  {recording === id ? "Press keys…" : keys.map((k) => comboLabel(k)).join("  or  ") || "Not set"}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Clear shortcut for ${label}`}
                  disabled={!keys.length}
                  onClick={() => onChange({ ...preferences, shortcuts: { ...preferences.shortcuts, [id]: [] } })}
                >
                  <X />
                </Button>
              </div>
            )
          })}
        </Section>
      ))}
    </div>
  )
}
