/** How long the newest bar stays open: "04:07", "03:12:05" or "2d 5h". */
export function timeLeft(seconds: number) {
  const s = Math.ceil(seconds)
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
  const parts = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
  return (parts[0] ? parts : parts.slice(1)).map((n) => String(n).padStart(2, "0")).join(":")
}
