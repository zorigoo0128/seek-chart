import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import type { Environment, SettingsView } from "@/lib/types"

export function AuthTab({ settings, onSaved }: { settings: SettingsView | null; onSaved: () => void }) {
  const [token, setToken] = useState("")
  const [environment, setEnvironment] = useState<Environment>(settings?.environment ?? "practice")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const save = async (next: string | null) => {
    setBusy(true)
    setError("")
    try {
      await api.saveSettings(next, environment)
      setToken("")
      onSaved()
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save(token.trim() || null)
      }}
    >
      <p className="text-muted-foreground">
        Create a personal access token in your OANDA account under API access. It is stored only on this computer, in the
        app's settings file, and is only used to read prices.
      </p>
      <p>{settings?.hasToken ? `Connected with a ${settings.environment} token.` : "No token saved. Showing demo data."}</p>
      <div className="flex gap-2">
        {(["practice", "live"] as const).map((value) => (
          <Button
            key={value}
            type="button"
            variant={environment === value ? "default" : "secondary"}
            aria-pressed={environment === value}
            onClick={() => setEnvironment(value)}
          >
            {value === "practice" ? "Practice (demo)" : "Live"}
          </Button>
        ))}
      </div>
      <Input
        type="password"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder={settings?.hasToken ? "Token saved. Enter a new one to replace it" : "API token"}
        aria-label="API token"
        autoComplete="off"
        className="select-text"
      />
      {error && <p className="text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        {settings?.hasToken && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void save("")}>
            Remove token and use demo data
          </Button>
        )}
        <Button type="submit" disabled={busy || (!token.trim() && !settings?.hasToken)}>
          {busy ? "Checking…" : "Save"}
        </Button>
      </div>
    </form>
  )
}
