export type Environment = "practice" | "live"

export interface Instrument {
  name: string
  displayName: string
  type: string
  precision: number
}

export interface Candle {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface Price {
  instrument: string
  time: number
  bid: number
  ask: number
}

export interface SettingsView {
  environment: Environment
  hasToken: boolean
}

export type StreamState = "demo" | "live" | "reconnecting"
