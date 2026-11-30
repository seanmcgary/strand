import { describe, expect, it } from "vitest"
import type { Device, WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { syncRows, syncToDraft } from "./syncModel"

const cfg = (over: (c: WledConfig) => void = () => {}): WledConfig => {
  const c = structuredClone(seeds.frontRoof.cfg)
  over(c)
  return c
}
const dev = (name: string, online = true): Device => ({ id: name, name, host: "h", port: 80, lastIp: "", mac: "", online, lastSeen: null, pinLocked: false })
const mine = () => syncToDraft(structuredClone(seeds.backyard.cfg))

describe("syncRows", () => {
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

  // Fails if a device with no config yet stops saying "checking…".
  it("lists a device whose config is not loaded yet", () => {
    expect(syncRows("Backyard", mine(), [{ device: dev("Garage"), config: null }])).toEqual([{ name: "Garage", kind: "checking", text: "checking…" }])
  })

  // Fails if a device that shares no group is listed.
  it("leaves out a device with no shared group", () => {
    const other = cfg((c) => {
      c.if.sync.recv.grp = 4
    })
    expect(syncRows("Backyard", mine(), [{ device: dev("Front Roof"), config: other }])).toEqual([])
  })
})
