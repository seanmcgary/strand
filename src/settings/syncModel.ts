import type { ConfigPatch, Device, SyncConfig, WledConfig } from "../../shared/apiTypes"
import { groupsText } from "./format"

export type SyncDraft = { send: SyncConfig["send"]; recv: SyncConfig["recv"]; recvOn: boolean }
export type SyncRow = { name: string; kind: "offline" | "unknown" | "checking" | "both" | "out" | "in"; text: string }

export const GROUPS = [1, 2, 3, 4, 5, 6, 7, 8]

export const syncToDraft = (cfg: WledConfig): SyncDraft => ({
  send: { ...cfg.if.sync.send },
  // Remembers the groups while receiving is off.
  recv: { ...cfg.if.sync.recv, grp: cfg.if.sync.recv.grp || 1 },
  recvOn: cfg.if.sync.recv.grp > 0,
})

export const syncPatch = (d: SyncDraft): ConfigPatch => ({
  if: { sync: { send: d.send, recv: { ...d.recv, grp: d.recvOn ? d.recv.grp : 0 } } },
})

export const syncErrors = (d: SyncDraft): { sendGrp: string; recvGrp: string } => ({
  sendGrp: d.send.en && d.send.grp === 0 ? "Pick at least one group to send to." : "",
  recvGrp: d.recvOn && d.recv.grp === 0 ? "Pick at least one group, or turn receiving off." : "",
})

/** Another device and its config: null while it loads, or after `failed`, a read that did not work. */
export type SyncOther = { device: Device; config: WledConfig | null; failed?: boolean }

/** Who mirrors whom, from every other device's sync groups and this one's draft. Devices that share no group are left out. */
export function syncRows(name: string, d: SyncDraft, others: SyncOther[]): SyncRow[] {
  const mySend = d.send.en ? d.send.grp : 0
  const myRecv = d.recvOn ? d.recv.grp : 0
  const rows: SyncRow[] = []
  for (const { device, config, failed } of others) {
    if (!device.online) {
      rows.push({ name: device.name, kind: "offline", text: "offline, can't check" })
      continue
    }
    if (!config && failed) {
      rows.push({ name: device.name, kind: "unknown", text: "can't check" })
      continue
    }
    if (!config) {
      rows.push({ name: device.name, kind: "checking", text: "checking…" })
      continue
    }
    const s = config.if.sync
    const out = mySend & s.recv.grp
    const inn = (s.send.en ? s.send.grp : 0) & myRecv
    if (!out && !inn) continue
    if (out && inn) rows.push({ name: device.name, kind: "both", text: `mirror each other (${groupsText(out | inn)})` })
    else if (out) rows.push({ name: device.name, kind: "out", text: `follows ${name} (${groupsText(out)})` })
    else rows.push({ name: device.name, kind: "in", text: `${name} follows it (${groupsText(inn)})` })
  }
  return rows
}
