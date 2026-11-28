import { plural } from "@/lights/model"

/** "5.0 A" or "0.75 A" from milliamps (the design's `formatAmps`). */
export function formatAmps(mA: number): string {
  const a = mA / 1e3
  const s = Number.isInteger(a * 10) ? a.toFixed(1) : String(Math.round(a * 100) / 100)
  return `${s} A`
}

/** "4 d 12 h", "9 h 0 min", "5 min" or "30 s". */
export function uptimeShort(sec: number): string {
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  if (d > 0) return `${d} d ${h} h`
  if (h > 0) return `${h} h ${m} min`
  if (m > 0) return `${m} min`
  return `${Math.floor(sec)} s`
}

/** "4 days, 12 hours" with the two largest units. */
export function uptimeLong(sec: number): string {
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  if (d > 0) return `${plural(d, "day")}, ${plural(h, "hour")}`
  if (h > 0) return `${plural(h, "hour")}, ${plural(m, "minute")}`
  if (m > 0) return `${plural(m, "minute")}, ${plural(s, "second")}`
  return plural(s, "second")
}

/** "a4cf12345678" as "a4:cf:12:34:56:78". */
export function formatMac(mac: string): string {
  return (mac.match(/.{1,2}/g) ?? []).join(":")
}

export const formatKB = (bytes: number): string => `${Math.round(bytes / 1024)} kB`

export const formatMB = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`

export function archLabel(arch: string): string {
  if (arch === "esp32") return "ESP32"
  if (arch === "esp8266") return "ESP8266"
  return arch
}

/** Seconds as "m:ss". */
export function elapsed(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

export function rssiQuality(rssi: number): "Excellent" | "Good" | "Fair" | "Weak" {
  if (rssi >= -50) return "Excellent"
  if (rssi >= -62) return "Good"
  if (rssi >= -74) return "Fair"
  return "Weak"
}

export const formatRssi = (rssi: number): string => `${rssi} dBm · ${rssiQuality(rssi)}`

export function rssiBars(rssi: number): 1 | 2 | 3 | 4 {
  if (rssi >= -50) return 4
  if (rssi >= -62) return 3
  if (rssi >= -74) return 2
  return 1
}

export const ipToString = (ip: number[]): string => ip.join(".")

export const isZeroIp = (ip: number[]): boolean => ip.every((n) => n === 0)

/** Four decimal octets, or null. */
export function parseIp(text: string): number[] | null {
  const parts = text.trim().split(".")
  if (parts.length !== 4) return null
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN))
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null
  return nums
}

/** A subnet mask is ones followed by zeros. */
export function isValidSubnet(ip: number[]): boolean {
  const bits = ip.map((n) => n.toString(2).padStart(8, "0")).join("")
  return /^1+0*$/.test(bits)
}

/** A sync group mask as "group 1", "groups 1 and 3" or "groups 1, 2 and 3". */
export function groupsText(mask: number): string {
  const g = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => mask & (1 << (n - 1)))
  if (!g.length) return ""
  const list = g.length > 2 ? `${g.slice(0, -1).join(", ")} and ${g.at(-1)}` : g.join(" and ")
  return `${g.length > 1 ? "groups" : "group"} ${list}`
}
