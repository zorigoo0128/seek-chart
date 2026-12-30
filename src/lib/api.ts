import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"

import type { Candle, Environment, Instrument, Price, SettingsView, StreamState } from "./types"

export const api = {
  getSettings: () => invoke<SettingsView>("get_settings"),
  saveSettings: (token: string | null, environment: Environment) =>
    invoke<void>("save_settings", { token, environment }),
  loadPreferences: () => invoke<unknown>("load_preferences"),
  savePreferences: (preferences: unknown) => invoke<void>("save_preferences", { preferences }),
  listInstruments: () => invoke<Instrument[]>("list_instruments"),
  getCandles: (instrument: string, granularity: string, count: number, to?: number) =>
    invoke<Candle[]>("get_candles", { instrument, granularity, count, to: to ?? null }),
  /** The candles that opened at `from` or later, oldest first. */
  getCandlesFrom: (instrument: string, granularity: string, count: number, from: number) =>
    invoke<Candle[]>("get_candles", { instrument, granularity, count, from }),
  startStream: (instrument: string) => invoke<void>("start_stream", { instrument }),
  loadDrawings: (instrument: string) => invoke<unknown>("load_drawings", { instrument }),
  saveDrawings: (instrument: string, drawings: unknown[]) =>
    invoke<void>("save_drawings", { instrument, drawings }),
  /** Writes a PNG to the Pictures folder and returns where it went. */
  saveScreenshot: (name: string, png: Uint8Array) =>
    invoke<string>("save_screenshot", png, { headers: { "x-name": name } }),
  updateStatus: () => invoke<{ configured: boolean }>("update_status"),
  /** The newer version that can be installed, or `null` when there is none. */
  checkUpdate: () => invoke<string | null>("check_update"),
  installUpdate: () => invoke<void>("install_update"),
  onPrice: (handler: (price: Price) => void) => listen<Price>("price", (e) => handler(e.payload)),
  onStreamStatus: (handler: (s: { instrument: string; state: StreamState }) => void) =>
    listen<{ instrument: string; state: StreamState }>("stream-status", (e) => handler(e.payload)),
}
