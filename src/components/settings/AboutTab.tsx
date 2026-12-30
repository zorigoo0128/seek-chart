import { openUrl } from "@tauri-apps/plugin-opener"
import { useEffect, useState } from "react"

import { Section } from "@/components/settings/controls"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"

function Updates() {
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [version, setVersion] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setMessage("")
    try {
      await task()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }
  const check = async () => {
    const next = await api.checkUpdate()
    setVersion(next)
    setMessage(next ? `Version ${next} is available.` : "You have the newest version.")
  }

  useEffect(() => {
    api.updateStatus().then((s) => setConfigured(s.configured)).catch((e) => setMessage(String(e)))
  }, [])

  return (
    <Section title="Updates">
      <div className="flex flex-col items-start gap-2 py-3">
        {configured === false && (
          <p className="text-muted-foreground">This build cannot update itself. Install a signed release once.</p>
        )}
        {configured &&
          (version ? (
            <Button disabled={busy} onClick={() => void run(api.installUpdate)}>
              {busy ? "Updating…" : "Update and restart"}
            </Button>
          ) : (
            <Button variant="secondary" disabled={busy} onClick={() => void run(check)}>
              {busy ? "Checking…" : "Check for updates"}
            </Button>
          ))}
        {message && <p role="status">{message}</p>}
      </div>
    </Section>
  )
}

/** The chart library's licence asks for this notice and link to be visible to users. */
export function AboutTab() {
  return (
    <div className="flex flex-col gap-3">
      <p>SeekChart v{__APP_VERSION__}</p>
      <Updates />
      <p className="text-muted-foreground">
        Charts by TradingView Lightweight Charts™. Copyright © 2025 TradingView, Inc.
      </p>
      <button className="text-primary self-start underline" onClick={() => void openUrl("https://www.tradingview.com/")}>
        https://www.tradingview.com/
      </button>
      <p className="text-muted-foreground">
        Drawing tools by lightweight-charts-drawing, MIT License, Copyright © 2026 deepentropy.
      </p>
    </div>
  )
}
