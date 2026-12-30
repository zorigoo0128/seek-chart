const newYork = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" })
const offsets = new Map<number, number>()

/** Hours New York is behind UTC (4 or 5), looked up once per hour of time. */
function offset(time: number) {
  const hour = Math.floor(time / 3600)
  let value = offsets.get(hour)
  if (value === undefined) {
    value = (((hour % 24) - Number(newYork.format(hour * 3_600_000))) + 24) % 24
    offsets.set(hour, value)
  }
  return value
}

/** OANDA's trading day, which starts at 17:00 New York. Times are in seconds. */
export const tradingDay = (time: number) => Math.floor((time - offset(time) * 3600 + 7 * 3600) / 86400)

/** Minutes past midnight in New York. */
export const newYorkMinutes = (time: number) =>
  Math.floor((((time - offset(time) * 3600) % 86400) + 86400) % 86400 / 60)
