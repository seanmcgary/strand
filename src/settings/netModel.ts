import type { ConfigPatch, WifiEntry, WledConfig } from "../../shared/apiTypes"
import { ipToString, isValidSubnet, isZeroIp, parseIp } from "./format"

export type NetEntryDraft = {
  key: string
  ssid: string
  pskl: number
  psk: string | null
  secured: boolean | null
  mode: "dhcp" | "static"
  ip: string
  gw: string
  sn: string
}
export type NetDraft = {
  nets: NetEntryDraft[]
  mdns: string
  ap: { ssid: string; pskl: number; psk: string | null; chan: number; behav: number; hide: boolean }
}

export const AP_BEHAVIORS: { v: number; label: string }[] = [
  { v: 0, label: "When not connected after boot" },
  { v: 1, label: "When disconnected" },
  { v: 2, label: "Always" },
  { v: 4, label: "Temporary, closes after 5 min" },
]

const ZERO_IP = [0, 0, 0, 0]
const NO_MASK = [255, 255, 255, 0]

/** Saved entries are keyed `w<i>`, entries added in the form `n<...>`. */
export const isSavedEntry = (n: NetEntryDraft): boolean => n.key.startsWith("w")

export function netToDraft(cfg: WledConfig): NetDraft {
  return {
    nets: cfg.nw.ins.map((e, i) => {
      const dhcp = isZeroIp(e.ip)
      return {
        key: `w${i}`,
        ssid: e.ssid,
        pskl: e.pskl,
        psk: null,
        secured: null,
        mode: dhcp ? "dhcp" : "static",
        ip: dhcp ? "" : ipToString(e.ip),
        gw: dhcp ? "" : ipToString(e.gw),
        sn: dhcp ? "255.255.255.0" : ipToString(e.sn),
      }
    }),
    mdns: cfg.id.mdns,
    ap: { ssid: cfg.ap.ssid, pskl: cfg.ap.pskl, psk: null, chan: cfg.ap.chan, behav: cfg.ap.behav, hide: cfg.ap.hide },
  }
}

export function newNetEntry(key: string): NetEntryDraft {
  return { key, ssid: "", pskl: 0, psk: "", secured: null, mode: "dhcp", ip: "", gw: "", sn: "255.255.255.0" }
}

/** Static settings to start from when a network switches to static: the device's own address and `.1` as the router. */
export function staticGuess(currentIp: string): Pick<NetEntryDraft, "ip" | "gw" | "sn"> {
  const g = parseIp(currentIp)
  return { ip: g ? ipToString(g) : "", gw: g ? `${g[0]}.${g[1]}.${g[2]}.1` : "", sn: "255.255.255.0" }
}

export function netEntry(n: NetEntryDraft): WifiEntry {
  const st = n.mode === "static"
  return {
    ssid: n.ssid.trim(),
    pskl: n.pskl,
    ...(n.psk !== null ? { psk: n.psk } : {}),
    ip: st ? (parseIp(n.ip) ?? ZERO_IP) : ZERO_IP,
    gw: st ? (parseIp(n.gw) ?? ZERO_IP) : ZERO_IP,
    sn: st ? (parseIp(n.sn) ?? NO_MASK) : NO_MASK,
  }
}

/** Exactly what the device receives; also what "has anything changed?" compares. */
export function netPatch(d: NetDraft): ConfigPatch {
  return {
    id: { mdns: d.mdns.trim() },
    nw: { ins: d.nets.map(netEntry) },
    ap: { ssid: d.ap.ssid.trim(), pskl: d.ap.pskl, ...(d.ap.psk !== null ? { psk: d.ap.psk } : {}), chan: d.ap.chan, behav: d.ap.behav, hide: d.ap.hide },
  }
}

/** A reconnect change drops the device off the network; a reboot change needs a restart. */
export function netClassify(base: NetDraft, d: NetDraft): { reconnect: boolean; reboot: boolean } {
  const reconnect =
    base.nets.map((n) => n.ssid.trim()).join("|") !== d.nets.map((n) => n.ssid.trim()).join("|") ||
    d.nets.some((n) => n.psk !== null) ||
    base.ap.ssid !== d.ap.ssid.trim() ||
    d.ap.psk !== null ||
    base.ap.chan !== d.ap.chan
  const ipKey = (x: NetDraft) => x.nets.map((n) => JSON.stringify([netEntry(n).ip, netEntry(n).gw, netEntry(n).sn])).join("|")
  const reboot = ipKey(base) !== ipKey(d) || base.mdns !== d.mdns.trim()
  return { reconnect, reboot }
}

/** The draft's field errors, keyed `n<i>.<field>`, `mdns`, `ap.ssid` and `ap.psk`. `base` is what the device has. */
export function netErrors(d: NetDraft, base: NetDraft): Record<string, string> {
  const e: Record<string, string> = {}
  const seen = new Set<string>()
  d.nets.forEach((n, i) => {
    const ssid = n.ssid.trim()
    if (!ssid) e[`n${i}.ssid`] = "Enter the network name."
    else if (ssid.length > 32) e[`n${i}.ssid`] = "Network names are at most 32 characters."
    else if (seen.has(ssid)) e[`n${i}.ssid`] = "This network is already in the list."
    seen.add(ssid)
    if (n.psk !== null) {
      if (n.psk.length > 0 && (n.psk.length < 8 || n.psk.length > 63)) e[`n${i}.psk`] = "Wi-Fi passwords are 8 to 63 characters."
      // A saved entry now on another network needs that network's password; on the same network, a cleared one is blocked.
      else if (n.psk === "" && n.pskl > 0 && base.nets.find((x) => x.key === n.key)?.ssid.trim() !== ssid)
        e[`n${i}.psk`] = `Enter the password for ${ssid || "this network"}.`
      else if (n.psk === "" && n.pskl > 0) e[`n${i}.psk`] = "Enter a new password, or keep the saved one."
      else if (n.psk === "" && n.secured) e[`n${i}.psk`] = `Enter the password for ${ssid || "this network"}.`
    }
    if (n.mode === "static") {
      const ip = parseIp(n.ip)
      const gw = parseIp(n.gw)
      const sn = parseIp(n.sn)
      if (!ip || isZeroIp(ip)) e[`n${i}.ip`] = "Enter an address like 192.168.1.50."
      if (!gw) e[`n${i}.gw`] = "Enter the router's address, like 192.168.1.1."
      if (!sn || !isValidSubnet(sn)) e[`n${i}.sn`] = "Enter a subnet mask like 255.255.255.0."
      if (ip && gw && sn && isValidSubnet(sn) && !ip.every((o, k) => (o & sn[k]!) === (gw[k]! & sn[k]!))) e[`n${i}.gw`] = "The gateway must be on the same subnet as the address."
    }
  })
  const mdns = d.mdns.trim()
  if (mdns && !/^[A-Za-z0-9-]+$/.test(mdns)) e.mdns = "Use letters, digits and hyphens only."
  else if (mdns.length > 32) e.mdns = "Keep it to 32 characters."
  else if (mdns.startsWith("-") || mdns.endsWith("-")) e.mdns = "It can't start or end with a hyphen."
  if (!d.ap.ssid.trim()) e["ap.ssid"] = "The access point needs a name."
  else if (d.ap.ssid.trim().length > 32) e["ap.ssid"] = "Keep it to 32 characters."
  if (d.ap.psk !== null && d.ap.psk.length > 0 && (d.ap.psk.length < 8 || d.ap.psk.length > 63)) e["ap.psk"] = "Use 8 to 63 characters, or leave it empty for an open access point."
  return e
}

/** The network the device should join after a reconnect save: the first new one, else the first. */
export function reconnectTarget(base: NetDraft, d: NetDraft): string {
  const added = d.nets.find((n) => !base.nets.some((b) => b.ssid === n.ssid.trim()))
  return (added ?? d.nets[0])?.ssid.trim() ?? ""
}
