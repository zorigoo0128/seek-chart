<p align="center">
  <img src="design/app-icon.png" alt="" width="112">
</p>

<h1 align="center">SeekChart</h1>

<p align="center">A desktop viewer for OANDA charts with drawing tools.<br>It only reads prices; it cannot place trades.</p>

<p align="center">
  <a href="https://github.com/zorigoo0128/seek-chart/releases/latest/download/SeekChart_aarch64.dmg"><b>Download for macOS (Apple Silicon)</b></a>
</p>

![SeekChart with a trend line, a rectangle and a long position on a chart](docs/chart.png)

<sub>Screenshots show made-up demo data.</sub>

## Install

1. Download the `.dmg` above and move SeekChart to Applications.
2. The app is not signed with an Apple Developer ID, so macOS blocks it at first launch. Try to
   open it, then allow it under System Settings → Privacy & Security → **Open Anyway**. If macOS
   says the app is damaged, run `xattr -cr /Applications/SeekChart.app`.

After that the app offers each new release itself, and installs it for you.

## Connect to OANDA

- Without a token the app shows **made-up demo data**, clearly labelled.
- For real prices open **Settings → Auth**, pick Practice or Live, and paste
  a personal access token. The token is saved unencrypted in `settings.json` in the app's
  config folder, readable only by your user account (on macOS and Linux).

## Features

- Drawing tools come from
  [lightweight-charts-drawing](https://github.com/deepentropy/lightweight-charts-drawing): lines,
  channels, Fibonacci, Gann, patterns, measuring, shapes and notes.
- The toolbar starts with a few tools; switch on any of the 84 under **Settings → Tools**.
- Drawings are saved per pair on your computer and shown on every timeframe.
- The bar under the chart has the tool's look (color, opacity, thickness, line style, where they
  apply) and a lock that keeps that tool active after each drawing. A rectangle's color there is
  its fill; its border color is in its settings.
- Rectangles and long/short positions have their own settings: select one (or its tool) and
  use the button at the end of that bar.
- **Indicators** (next to the timeframes): ICT Killzones marks the Asia (20:00–00:00), London
  (02:00–05:00) and New York AM (07:00–10:00) sessions, New York time, in a strip at the bottom
  of the chart. Times, colors and size can be changed; it shows on timeframes below 4h.
- **Spread:** live bid and ask lines, with the spread in pips beside the OHLC values. Switch it off
  or recolor it in Settings, Chart view.
- **Bar replay:** press Replay next to the timeframes and click a bar; everything after it is
  hidden. Step forward one bar at a time or play at 1x, 2x, 5x or 10x. Every pair and timeframe
  stops at the same moment until you exit.
- **Lot size** of a position = the amount you risk ÷ the loss per unit at the stop, capped by
  your leverage. One lot is 100,000 units of a currency, 100 oz of gold, 5,000 oz of silver or
  1 CFD unit; check your broker's sizes. Pairs not priced in USD are converted at the latest rate.
- **Pair list:** drag pairs and sections to reorder, search to add a pair, and the folder button
  adds a section. Click a pair's flag to tag it with the last used color (right-click for the
  others). Click a tag above the list to filter.
- **Price scale:** the current price with the time left in the bar under it.
- **Right-click menu** on the chart: copy, paste (also onto another pair), undo, redo, delete and
  settings. Left and right arrows move the selected drawings one bar.

![Chart view settings](docs/settings.png)

## Settings and shortcuts

**Settings** (`⌘/Ctrl+,`) has tabs for the OANDA account, keyboard shortcuts, timeframes,
toolbar buttons and the chart's look. Default shortcuts:

| Action | Input |
| --- | --- |
| Trend line / rectangle | `Alt+T` / `Alt+Shift+R`, then drag or click twice |
| Horizontal line / vertical line / fib retracement | `Alt+H` / `Alt+V` / `Alt+F` |
| Snap line to 45°, square rectangle | hold `Shift` |
| Edit a text | double-click it |
| Delete selected | `Delete` or `Backspace` |
| Undo / redo | `⌘/Ctrl+Z` / `⌘/Ctrl+Shift+Z` |
| Measure date and price range (temporary) | `Shift` + drag |
| Take screenshot (saved to Pictures/SeekChart and copied) | `⌘/Ctrl` + `Alt` + `S` |
| Change interval | type a number |
| Next pair in the list | `Space` |
| Select drawings in an area | `⌘/Ctrl` + drag |
| Reset chart view | `Alt+R` |
| Show or hide the sidebar | `⌘/Ctrl+B` |

**Text** stays at its price and time. **Anchored text** stays at its place on screen.

## Develop

Built with [Tauri](https://tauri.app) (Rust), React, shadcn/ui and
[Lightweight Charts](https://github.com/tradingview/lightweight-charts). Needs Node 22+, stable
Rust and the [Tauri prerequisites](https://tauri.app/start/prerequisites/). Only the macOS build
is released so far.

```sh
npm ci
npm run tauri dev     # run the app
npm test              # frontend tests
npm run build && cargo test --manifest-path src-tauri/Cargo.toml
```

## Release

Publish a GitHub release with a new tag such as `v1.0.0`. The workflow builds the `.dmg` and the
update files and attaches them to the release. The tag becomes the app version.

For in-app updates, set up once:

1. Run `npx @tauri-apps/cli signer generate -w ~/.tauri/seekchart.key`. Keep the key and its
   password safe: without them, installed apps can no longer be updated.
2. In the repository, under Settings → Secrets and variables → Actions, add:
   - secret `TAURI_SIGNING_PRIVATE_KEY`: the contents of `~/.tauri/seekchart.key`
   - secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: its password (leave out if you set none)
   - variable `UPDATER_PUBKEY`: the contents of `~/.tauri/seekchart.key.pub`

If you build from a fork, change the release address in `src-tauri/src/updates.rs`.

The app icon is compiled from `design/SeekChartLogo.icon` with Xcode 26 or later.

## Credits and license

SeekChart is released under the [MIT License](LICENSE). Charts by
[TradingView Lightweight Charts™](https://www.tradingview.com/) (Apache 2.0), drawing tools by
[lightweight-charts-drawing](https://github.com/deepentropy/lightweight-charts-drawing) (MIT).

This project is not affiliated with OANDA or TradingView, and nothing in it is financial advice.
