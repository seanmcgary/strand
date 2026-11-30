import type { ConfigPatch, WledConfig, WledInfo } from "../../shared/apiTypes"
import { briToPct } from "../../shared/brightness"
import type { IconName } from "@/components/ui/iconPaths"
import { archLabel, formatAmps, formatKB, formatMB, formatMac, formatRssi, groupsText, uptimeLong, uptimeShort } from "./format"
import { toLedDraft, type LedDraft } from "./ledModel"
import { netPatch, netToDraft, type NetDraft } from "./netModel"
import { syncPatch, syncToDraft, type SyncDraft } from "./syncModel"

export type SectionId = "device" | "led-hardware" | "network" | "sync" | "system" | "advanced"
export type FormSection = "device" | "led-hardware" | "network" | "sync"
export type DeviceDraft = { name: string; def: { on: boolean; bri: number } }
export type SectionDraft =
  | { section: "device"; v: DeviceDraft }
  | { section: "led-hardware"; v: LedDraft }
  | { section: "network"; v: NetDraft }
  | { section: "sync"; v: SyncDraft }

export const SECTIONS: { id: SectionId; title: string; icon: IconName }[] = [
  { id: "device", title: "Device", icon: "lightbulb" },
  { id: "led-hardware", title: "LED Hardware", icon: "cable" },
  { id: "network", title: "Network", icon: "wifi" },
  { id: "sync", title: "Sync", icon: "repeat-2" },
  { id: "system", title: "System", icon: "cpu" },
  { id: "advanced", title: "Advanced", icon: "external-link" },
]

/** The one-line summary under a section's title on the settings list. Null while the data it needs is missing. */
export function sectionSummary(id: SectionId, cfg: WledConfig | null, info: WledInfo | null): string | null {
  if (id === "advanced") return "Open the WLED settings for everything else"
  if (id === "system") return info ? `WLED ${info.ver} · ${archLabel(info.arch)} · up ${uptimeShort(info.uptime)}` : null
  if (!cfg) return null
  if (id === "device") return `${cfg.id.name} · ${cfg.def.on ? `turns on at boot to ${briToPct(cfg.def.bri)}%` : "stays off at boot"}`
  if (id === "led-hardware") {
    const n = cfg.hw.led.ins.length
    const total = cfg.hw.led.ins.reduce((t, o) => t + o.len, 0)
    return `${n} ${n === 1 ? "output" : "outputs"} · ${total} LEDs · ${cfg.hw.led.maxpwr ? `${formatAmps(cfg.hw.led.maxpwr)} limit` : "no current limit"}`
  }
  if (id === "network") return [cfg.nw.ins[0]?.ssid, info?.ip, cfg.id.mdns ? `${cfg.id.mdns}.local` : null].filter(Boolean).join(" · ")
  const s = cfg.if.sync
  return `${s.send.en ? `Sending to ${groupsText(s.send.grp)}` : "Not sending"} · ${s.recv.grp ? `receiving from ${groupsText(s.recv.grp)}` : "not receiving"}`
}

const deviceToDraft = (cfg: WledConfig): DeviceDraft => ({ name: cfg.id.name, def: { on: cfg.def.on, bri: cfg.def.bri } })

/** Device writes the name and the boot defaults, nothing else. */
export const devicePatch = (d: DeviceDraft): ConfigPatch => ({ id: { name: d.name.trim() }, def: { on: d.def.on, bri: d.def.bri } })

export function deviceErrors(d: DeviceDraft): { name: string } {
  const name = d.name.trim()
  return { name: !name ? "Give the device a name." : name.length > 32 ? `Keep it to 32 characters (${name.length} now).` : "" }
}

export function draftFor(section: FormSection, cfg: WledConfig): SectionDraft {
  switch (section) {
    case "device":
      return { section, v: deviceToDraft(cfg) }
    case "led-hardware":
      return { section, v: toLedDraft(cfg) }
    case "network":
      return { section, v: netToDraft(cfg) }
    case "sync":
      return { section, v: syncToDraft(cfg) }
  }
}

/** What "has anything changed?" compares: the exact patch for network and sync, the draft for the rest. */
const projection = (s: SectionDraft): unknown => (s.section === "network" ? netPatch(s.v) : s.section === "sync" ? syncPatch(s.v) : s.v)

/** JSON with NaN kept apart from null: a cleared number field is NaN, and must not read as a saved null. */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x))

export const isDirty = (base: SectionDraft, draft: SectionDraft): boolean => base.section !== draft.section || stable(projection(base)) !== stable(projection(draft))

export function systemRows(info: WledInfo, uptime: number): [string, string][] {
  return [
    ["WLED version", `${info.ver} (build ${info.vid})`],
    ["Hardware", `${archLabel(info.arch)} · ${info.clock} MHz · ${info.flash} MB flash`],
    ["IP address", info.ip],
    ["MAC address", formatMac(info.mac)],
    ["Uptime", uptimeLong(uptime)],
    ["Wi-Fi signal", formatRssi(info.wifi.rssi)],
    ["Free memory", `${formatKB(info.freeheap)}${info.psram ? ` · PSRAM ${formatMB(info.psram)}` : ""}`],
    ["Storage", `${info.fs.u} / ${info.fs.t} kB`],
    ["LEDs", `${info.leds.count} LEDs · ${info.leds.fps} FPS`],
    ["Current", info.leds.maxpwr ? `${(info.leds.pwr / 1000).toFixed(1)} A of ${formatAmps(info.leds.maxpwr)}` : "Limiter off"],
  ]
}

/** The text "Copy diagnostics" puts on the clipboard. */
export const diagnosticsText = (name: string, info: WledInfo, uptime: number, nowIso: string): string =>
  [`${name} (Strand diagnostics, ${nowIso})`, ...systemRows(info, uptime).map(([k, v]) => `${k}: ${v}`)].join("\n")
