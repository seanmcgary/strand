import { describe, expect, it } from "vitest"
import type { Device, WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { syncErrors, syncPatch, syncRows, syncToDraft } from "./syncModel"

const cfg = (over: (c: WledConfig) => void = () => {}): WledConfig => {
  const c = structuredClone(seeds.frontRoof.cfg)
  over(c)
  return c
}
const dev = (name: string, online = true): Device => ({ id: name, name, host: "h", port: 80, lastIp: "", mac: "", online, lastSeen: null, pinLocked: false })
const mine = () => syncToDraft(structuredClone(seeds.backyard.cfg))

describe("syncRows", () => {
  // Fails if a device that listens to my send group stops reading "follows <me>".
  it("says a listener follows this device", () => {
    expect(syncRows("Backyard", mine(), [{ device: dev("Front Roof"), config: cfg() }])).toEqual([{ name: "Front Roof", kind: "out", text: "follows Backyard (group 1)" }])
  })

  // Fails if a device that sends to my receive group stops reading "<me> follows it".
  it("says this device follows a sender", () => {
    const other = cfg((c) => {
      c.if.sync.recv.grp = 0
      c.if.sync.send = { en: true, dir: true, btn: false, grp: 1 }
    })
    expect(syncRows("Backyard", mine(), [{ device: dev("Front Roof"), config: other }])[0]).toMatchObject({ kind: "in", text: "Backyard follows it (group 1)" })
  })

  // Fails if two-way sharing stops reading "mirror each other".
  it("says devices mirror each other", () => {
    const other = cfg((c) => {
      c.if.sync.send = { en: true, dir: true, btn: false, grp: 1 }
    })
    expect(syncRows("Backyard", mine(), [{ device: dev("Front Roof"), config: other }])[0]).toMatchObject({ kind: "both", text: "mirror each other (group 1)" })
  })

  // Fails if an offline device stops being listed as unchecked, or a device with no config yet stops saying "checking…".
  it("lists offline and not-yet-loaded devices", () => {
    const rows = syncRows("Backyard", mine(), [
      { device: dev("Desk Lamp", false), config: null },
      { device: dev("Garage"), config: null },
    ])
    expect(rows).toEqual([
      { name: "Desk Lamp", kind: "offline", text: "offline, can't check" },
      { name: "Garage", kind: "checking", text: "checking…" },
    ])
  })

  // Fails if a device that shares no group is listed.
  it("leaves out a device with no shared group", () => {
    const other = cfg((c) => {
      c.if.sync.recv.grp = 4
    })
    expect(syncRows("Backyard", mine(), [{ device: dev("Front Roof"), config: other }])).toEqual([])
  })
})

describe("syncErrors", () => {
  // Fails if sending or receiving with no group stops being an error.
  it("requires a group when sending or receiving", () => {
    const d = mine()
    expect(syncErrors({ ...d, send: { ...d.send, en: true, grp: 0 } }).sendGrp).toBe("Pick at least one group to send to.")
    expect(syncErrors({ ...d, recvOn: true, recv: { ...d.recv, grp: 0 } }).recvGrp).toBe("Pick at least one group, or turn receiving off.")
  })
})

describe("syncPatch", () => {
  // Fails if turning receiving off stops writing group 0, or the remembered groups stop surviving in the draft.
  it("writes receive group 0 when receiving is off", () => {
    const d = { ...mine(), recvOn: false }
    expect(syncPatch(d).if?.sync?.recv?.grp).toBe(0)
    expect(d.recv.grp).toBe(1)
  })
})
