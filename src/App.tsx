import { ChartNoAxesCombined, History, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { ChartMenu, type ChartMenuPosition } from "@/components/ChartMenu"
import { ChartView } from "@/components/ChartView"
import { DrawingSettings, type DrawingSettingsChange } from "@/components/DrawingSettings"
import { DrawingToolbar, FLOATING, StyleBar } from "@/components/DrawingToolbar"
import { IndicatorsDialog } from "@/components/IndicatorsDialog"
import { IntervalDialog } from "@/components/IntervalDialog"
import { ReplayBar } from "@/components/ReplayBar"
import { TimeframeCarousel } from "@/components/TimeframeCarousel"
import { PairSidebar } from "@/components/PairSidebar"
import { SettingsDialog, type SettingsTab } from "@/components/SettingsDialog"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { api } from "@/lib/api"
import { blend, isLight, withOpacity } from "@/lib/colors"
import { byId, TIMEFRAMES } from "@/lib/candles"
import type { ControllerState, DrawingController } from "@/lib/drawing/controller"
import { fitsTimeframe, stripHeight } from "@/lib/indicators/killzones"
import { comboOf } from "@/lib/keys"
import { defaultPreferences, parsePreferences, type Preferences } from "@/lib/preferences"
import { startReplay, type Replay } from "@/lib/replay"
import type { Instrument, SettingsView, StreamState } from "@/lib/types"
import { nextPair, seedWatchlist, type TagId, type Watchlist } from "@/lib/watchlist"
import { cn } from "@/lib/utils"

function remembered(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function useRemembered(key: string, fallback: string) {
  const [value, setValue] = useState(() => remembered(key, fallback))
  useEffect(() => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Only a convenience.
    }
  }, [key, value])
  return [value, setValue] as const
}

export default function App() {
  const [instruments, setInstruments] = useState<Instrument[]>([])
  const [pair, setPair] = useRemembered("pair", "EUR_USD")
  const [timeframeId, setTimeframeId] = useRemembered("timeframe", "H1")
  const [settings, setSettings] = useState<SettingsView | null>(null)
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null)
  const [preferences, setPreferences] = useState(defaultPreferences)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const saveTimer = useRef<number>(undefined)
  const [controller, setController] = useState<DrawingController | null>(null)
  const [drawingState, setDrawingState] = useState<ControllerState | null>(null)
  const [stream, setStream] = useState<StreamState | null>(null)
  const [error, setError] = useState("")
  const [drawingSettings, setDrawingSettings] = useState(false)
  const [styleMenu, setStyleMenu] = useState(false)
  const [indicators, setIndicators] = useState(false)
  const [chartMenu, setChartMenu] = useState<ChartMenuPosition | null>(null)

  // The webview's own right-click menu (Reload and so on) has no place in the app.
  useEffect(() => {
    const block = (e: MouseEvent) => e.preventDefault()
    document.addEventListener("contextmenu", block)
    return () => document.removeEventListener("contextmenu", block)
  }, [])
  const [notice, setNotice] = useState("")
  /** A newer version found at startup. */
  const [update, setUpdate] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const capture = useRef<(() => HTMLCanvasElement | null) | null>(null)
  const [interval, setIntervalKey] = useState<string | null>(null)
  const [tagFilter, setTagFilter] = useState<TagId | null>(null)
  // Bumped when the account changes, to reload everything from the new source.
  const [source, setSource] = useState(0)

  /** Bar replay, `null` when off. Its position is shared by every pair. */
  const [replay, setReplay] = useState<Replay | null>(null)
  // Bumped when replay ends, to load the latest bars again.
  const [replayEnded, setReplayEnded] = useState(0)
  const forward = useRef<(() => void) | null>(null)
  const changeReplay = useCallback((patch: Partial<Replay>) => setReplay((old) => old && { ...old, ...patch }), [])
  const closeReplay = () => {
    if (replay?.until != null) setReplayEnded((n) => n + 1)
    setReplay(null)
  }

  // The top bars wrap in a narrow window, which moves the price legend down.
  const [barsHeight, setBarsHeight] = useState(44)
  const measureBars = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    const observer = new ResizeObserver(() => setBarsHeight(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const timeframe = byId(timeframeId) ?? byId("H1")!
  const instrument = instruments.find((i) => i.name === pair) ?? instruments[0]

  const load = useCallback(async () => {
    setError("")
    try {
      setSettings(await api.getSettings())
      setInstruments(await api.listInstruments())
      setSource((n) => n + 1)
    } catch (e) {
      setError(String(e))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    api
      .loadPreferences()
      .then((saved) => setPreferences(parsePreferences(saved)))
      .catch((e) => setError(String(e)))
  }, [])

  /** Apply at once; write to disk shortly after, as color pickers change rapidly. */
  const changePreferences = useCallback(
    (next: Preferences) => {
      setPreferences(next)
      // Only when the shown one was just switched off: others can be typed in.
      if (preferences.timeframes.includes(timeframeId) && !next.timeframes.includes(timeframeId)) {
        setTimeframeId(next.timeframes[0])
      }
      if (!next.tools.includes("hide")) controller?.showDrawings()
      window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(() => {
        api.savePreferences(next).catch((e) => setError(String(e)))
      }, 300)
    },
    [controller, preferences.timeframes, timeframeId, setTimeframeId],
  )

  const watchlist = useMemo(
    () => preferences.watchlist ?? seedWatchlist(instruments),
    [preferences.watchlist, instruments],
  )
  const changeWatchlist = (next: Watchlist) => changePreferences({ ...preferences, watchlist: next })

  useEffect(() => {
    controller?.setDefaults(preferences.rectangle, preferences.position, preferences.toolStyles)
  }, [controller, preferences.rectangle, preferences.position, preferences.toolStyles])

  // Quietly: being offline is not worth a message at startup.
  useEffect(() => {
    api.checkUpdate().then(setUpdate).catch(() => {})
  }, [])

  const installUpdate = () => {
    setUpdating(true)
    api.installUpdate().catch((e) => {
      setUpdating(false)
      setNotice(String(e))
    })
  }

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(""), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const takeScreenshot = useCallback(() => {
    const canvas = capture.current?.()
    if (!canvas || !instrument) return
    const png = new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png"),
    )
    // Asked for during the key press, which the clipboard requires.
    const copied = Promise.resolve()
      .then(() => navigator.clipboard.write([new ClipboardItem({ "image/png": png })]))
      .then(() => true, () => false)
    const d = new Date()
    const two = (n: number) => String(n).padStart(2, "0")
    const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`
    png
      .then(async (blob) => {
        const path = await api.saveScreenshot(
          `${instrument.name} ${timeframe.label} ${stamp}`,
          new Uint8Array(await blob.arrayBuffer()),
        )
        setNotice(`Screenshot saved to ${path}${(await copied) ? " and copied" : ""}`)
      })
      .catch((e) => setNotice(`Screenshot failed: ${e}`))
  }, [instrument, timeframe.label])

  // A change also becomes the default for the next drawing of that kind.
  const changeDrawing: DrawingSettingsChange = (kind, settings, levels) => {
    const next = { ...preferences, [kind]: settings }
    changePreferences(next)
    controller?.setDefaults(next.rectangle, next.position, next.toolStyles)
    const id = drawingState?.inspected?.id
    if (id) controller?.applySettings(id, settings, levels)
  }

  useEffect(() => {
    if (!drawingState?.inspected) setDrawingSettings(false)
  }, [drawingState?.inspected])

  // The style menu goes away with the selection it was opened for.
  useEffect(() => {
    if (!drawingState?.selected) setStyleMenu(false)
  }, [drawingState?.selected])

  useEffect(() => {
    if (!controller) return
    controller.onOpenSettings = (menu) => (menu === "dialog" ? setDrawingSettings(true) : setStyleMenu(true))
  }, [controller])

  useEffect(() => {
    const run = (action: string) => {
      if (action === "sidebar") return setSidebarOpen((open) => !open)
      if (action === "settings") return setSettingsTab("auth")
      if (action === "screenshot") return takeScreenshot()
      if (action === "nextPair") {
        const next = nextPair(watchlist, instruments.map((i) => i.name), tagFilter, instrument?.name)
        if (next) setPair(next)
        return
      }
      if (!controller) return
      if (action === "undo") controller.undo()
      else if (action === "redo") controller.redo()
      else if (action === "delete") controller.deleteSelected()
      else if (action === "clear") controller.clear()
      else if (action === "lock") controller.toggleKeepTool()
      else if (action === "hide") controller.toggleHidden()
      else if (action === "resetView") controller.resetView()
      else controller.setTool(action)
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input:not([type=color]), textarea, [role=dialog], [role=menu]")) return
      if (e.key === "Escape") {
        controller?.escape()
        return
      }
      const combo = comboOf(e)
      const action = combo && Object.keys(preferences.shortcuts).find((id) => preferences.shortcuts[id].includes(combo))
      if (!action) {
        const bars = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0
        if (bars && controller && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
          e.preventDefault()
          controller.nudge(bars)
          return
        }
        // A number asks for another interval.
        if (/^[0-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault()
          setIntervalKey(e.key)
        }
        return
      }
      // Also tells the pair search that this key is taken.
      e.preventDefault()
      run(action)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [controller, preferences, watchlist, instruments, instrument?.name, tagFilter, setPair, takeScreenshot])

  // macOS leaves full screen on an Escape the page did not claim. Listening
  // last, so that dialogs and menus still see it unclaimed and close.
  useEffect(() => {
    const claim = (e: KeyboardEvent) => {
      if (e.key === "Escape") e.preventDefault()
    }
    window.addEventListener("keydown", claim)
    return () => window.removeEventListener("keydown", claim)
  }, [])

  // The space around the sidebar takes the chart's background.
  const { backgroundColor, backgroundBottomColor, gradient } = preferences.chart
  const background = gradient ? `linear-gradient(${backgroundColor}, ${backgroundBottomColor})` : backgroundColor

  // Text colors follow what each see-through surface looks like on the chart.
  const { panelColor, panelOpacity, selectedColor, selectedOpacity } = preferences.chart
  const lightPanel = isLight(blend(panelColor, panelOpacity, backgroundColor))
  const underSelection = blend(panelColor, panelOpacity, backgroundColor)
  const lightSelected = isLight(blend(selectedColor, selectedOpacity, underSelection))

  // Menus and dialogs are drawn outside the app's element, so they read these from the page.
  const panel = withOpacity(panelColor, panelOpacity)
  const selected = withOpacity(selectedColor, selectedOpacity)
  const selectedText = lightSelected ? "#131722" : "#ffffff"
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty("--panel", panel)
    root.style.setProperty("--selected", selected)
    root.style.setProperty("--selected-foreground", selectedText)
    root.classList.toggle("light-panel", lightPanel)
  }, [panel, selected, selectedText, lightPanel])

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        className="h-full min-h-0"
        style={
          {
            "--sidebar-width": "19rem",
            "--sidebar": "transparent",
            background,
          } as React.CSSProperties
        }
      >
        <PairSidebar
          instruments={instruments}
          watchlist={watchlist}
          selected={instrument?.name}
          filter={tagFilter}
          onFilter={setTagFilter}
          onSelect={setPair}
          onChange={changeWatchlist}
          onSettings={() => setSettingsTab("auth")}
        />
        {/* The chart takes the whole area; every control floats over it. */}
        <SidebarInset className="relative min-h-0 min-w-0 overflow-hidden bg-transparent">
          <div
            className="absolute inset-0"
            onContextMenu={(e) => {
              const at = controller?.contextAt(e.nativeEvent)
              setChartMenu(at ? { x: e.clientX, y: e.clientY, at } : null)
            }}
          >
            {instrument && (
              <ChartView
                key={source}
                instruments={instruments}
                captureRef={capture}
                legendTop={barsHeight + 24}
                replay={replay}
                replayEnded={replayEnded}
                onReplay={changeReplay}
                forwardRef={forward}
                onStyles={(toolStyles, rectangle) => changePreferences({ ...preferences, toolStyles, rectangle })}
                instrument={instrument}
                timeframe={timeframe}
                appearance={preferences.chart}
                killzones={preferences.killzones}
                drawingState={drawingState}
                onController={setController}
                onDrawingState={setDrawingState}
                onStream={setStream}
                onError={setError}
              />
            )}
          </div>

          {/* Stops short of the price scale on the right and the chart logo below. */}
          <div className="pointer-events-none absolute top-3 right-24 bottom-10 left-3 z-20 flex flex-col items-start gap-2">
            <div ref={measureBars} className="flex max-w-full flex-wrap items-start gap-2">
              <header className={cn(FLOATING, "pointer-events-auto flex h-11 max-w-full items-center gap-0.5 overflow-x-auto px-2")}>
                <SidebarTrigger />
                <TimeframeCarousel
                  timeframes={TIMEFRAMES.filter((t) => preferences.timeframes.includes(t.id) || t.id === timeframe.id)}
                  selected={timeframe.id}
                  onSelect={setTimeframeId}
                />
                <Separator orientation="vertical" className="mx-1 !h-5 !self-center" />
                <Button variant="ghost" size="icon-sm" aria-label="Indicators" title="Indicators" onClick={() => setIndicators(true)}>
                  <ChartNoAxesCombined />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Replay"
                  title="Replay"
                  aria-pressed={!!replay}
                  className={cn(replay && "selected")}
                  onClick={() => (replay ? closeReplay() : setReplay(startReplay()))}
                >
                  <History />
                </Button>
              </header>
              {replay && <ReplayBar replay={replay} onChange={changeReplay} onForward={() => forward.current?.()} onClose={closeReplay} />}
            </div>
            {/* The price legend sits in this gap. */}
            <div className="h-5 shrink-0" />
            {controller && drawingState && (
              <DrawingToolbar state={drawingState} controller={controller} visible={preferences.tools} shortcuts={preferences.shortcuts} />
            )}
          </div>

          <div
            className="absolute right-24 bottom-10 z-20 flex items-center gap-3 text-xs whitespace-nowrap"
            // Above the killzone strip, when it is there.
            style={preferences.killzones.show && fitsTimeframe(timeframe.seconds) ? { bottom: stripHeight(preferences.killzones) + 34 } : undefined}
          >
            {settings && !settings.hasToken && (
              <button className="rounded-full bg-amber-500/15 px-3 py-1 font-medium text-amber-400" onClick={() => setSettingsTab("auth")}>
                Demo data, not real prices
              </button>
            )}
            {replay && (
              <span className="text-amber-400">{replay.selecting ? "Click a bar to cut the chart there" : "● Replay"}</span>
            )}
            {stream === "live" && <span className="text-[#26a69a]">● Live</span>}
            {stream === "reconnecting" && <span className="text-amber-400">● Reconnecting…</span>}
          </div>

          {chartMenu && controller && drawingState && (
            <ChartMenu
              key={`${chartMenu.x},${chartMenu.y}`}
              position={chartMenu}
              state={drawingState}
              controller={controller}
              onSettings={() => setSettingsTab("chart")}
              onClose={() => setChartMenu(null)}
            />
          )}

          {controller && drawingState && (
            <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center">
              <StyleBar state={drawingState} controller={controller} onSettings={() => setDrawingSettings(true)} styleOpen={styleMenu} onStyleOpenChange={setStyleMenu} />
            </div>
          )}

          {error && (
            <div role="alert" className={cn(FLOATING, "border-destructive/50 absolute bottom-34 left-1/2 z-30 flex w-max max-w-[80%] -translate-x-1/2 items-center gap-2 py-1 pr-2 pl-4")}>
              <span className="min-w-0 truncate" title={error}>{error}</span>
              <Button variant="ghost" size="sm" onClick={() => void load()}>Retry</Button>
              <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => setError("")}><X /></Button>
            </div>
          )}
        </SidebarInset>
        {update && (
          <div role="status" className={cn("absolute right-20 bottom-20 z-30 flex items-center gap-2 py-1.5 pr-1.5 pl-4 text-sm", FLOATING)}>
            <span>Version {update} is available</span>
            <Button size="sm" disabled={updating} onClick={installUpdate}>
              {updating ? "Updating…" : "Update and restart"}
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Later" disabled={updating} onClick={() => setUpdate(null)}><X /></Button>
          </div>
        )}
        {notice && (
          <div role="status" className={cn("absolute top-3 right-20 z-30 max-w-md px-4 py-2 text-sm break-all", FLOATING)}>
            {notice}
          </div>
        )}
        <IndicatorsDialog
          open={indicators}
          onOpenChange={setIndicators}
          killzones={preferences.killzones}
          onKillzones={(killzones) => changePreferences({ ...preferences, killzones })}
        />
        <IntervalDialog initial={interval} onClose={() => setIntervalKey(null)} onPick={setTimeframeId} />
        <DrawingSettings
          inspected={drawingState?.inspected ?? null}
          open={drawingSettings}
          onOpenChange={setDrawingSettings}
          precision={instrument?.precision ?? 5}
          onChange={changeDrawing}
        />
        <SettingsDialog
          tab={settingsTab}
          onTab={setSettingsTab}
          settings={settings}
          onSaved={() => void load()}
          preferences={preferences}
          onChange={changePreferences}
        />
      </SidebarProvider>
    </TooltipProvider>
  )
}
