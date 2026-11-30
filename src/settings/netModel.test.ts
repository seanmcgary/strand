import { describe, expect, it } from "vitest"
import type { WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { netClassify, netErrors, netPatch, netToDraft, newNetEntry, reconnectTarget, type NetDraft } from "./netModel"

const cfg = (): WledConfig => structuredClone(seeds.backyard.cfg)
const base = (): NetDraft => netToDraft(cfg())
const first = (d: NetDraft, over: Partial<NetDraft["nets"][number]>): NetDraft => ({ ...d, nets: [{ ...d.nets[0]!, ...over }, ...d.nets.slice(1)] })

describe("netClassify", () => {
  // Fails if a changed SSID list stops counting as a reconnect.
  it("treats a new network as a reconnect", () => {
    const d = base()
    expect(netClassify(d, { ...d, nets: [...d.nets, { ...newNetEntry("n1"), ssid: "HomeNet-IoT" }] }).reconnect).toBe(true)
  })

  // Fails if setting a password stops counting as a reconnect.
  it("treats a new password as a reconnect", () => {
    expect(netClassify(base(), first(base(), { psk: "hunter22" })).reconnect).toBe(true)
  })

  // Fails if a static address change stops needing a reboot.
  it("treats a static address change as a reboot", () => {
    const d = first(base(), { mode: "static", ip: "192.168.1.90", gw: "192.168.1.1", sn: "255.255.255.0" })
    expect(netClassify(base(), d)).toEqual({ reconnect: false, reboot: true })
  })

  // Fails if the access point behavior starts to need a reconnect or reboot.
  it("treats an access point behavior change as neither", () => {
    const d = base()
    expect(netClassify(d, { ...d, ap: { ...d.ap, behav: 2 } })).toEqual({ reconnect: false, reboot: false })
  })
})

describe("netErrors", () => {
  const err = (d: NetDraft, key: string) => netErrors(d, base())[key]
  const added = (over: Partial<NetDraft["nets"][number]>): NetDraft => {
    const d = base()
    return { ...d, nets: [...d.nets, { ...newNetEntry("n1"), ssid: "HomeNet-IoT", ...over }] }
  }

  // Fails if the SSID rules (too long, duplicate) change.
  it("checks the network name", () => {
    expect(err(first(base(), { ssid: "x".repeat(33) }), "n0.ssid")).toBe("Network names are at most 32 characters.")
    expect(err(added({ ssid: "HomeNet" }), "n1.ssid")).toBe("This network is already in the list.")
  })

  // Fails if a static address or subnet mask is accepted when wrong.
  it("checks static settings", () => {
    const st = (o: Partial<NetDraft["nets"][number]>) => first(base(), { mode: "static", ip: "192.168.1.50", gw: "192.168.1.1", sn: "255.255.255.0", ...o })
    expect(err(st({ ip: "0.0.0.0" }), "n0.ip")).toBe("Enter an address like 192.168.1.50.")
    expect(err(st({ sn: "255.0.255.0" }), "n0.sn")).toBe("Enter a subnet mask like 255.255.255.0.")
  })

  // Fails if a hostname can start or end with a hyphen.
  it("checks the hostname's ends", () => {
    expect(err({ ...base(), mdns: "-wled" }, "mdns")).toBe("It can't start or end with a hyphen.")
  })

  // Fails if the access point password rule changes.
  it("checks the access point password", () => {
    const d = base()
    expect(err({ ...d, ap: { ...d.ap, psk: "short" } }, "ap.psk")).toBe("Use 8 to 63 characters, or leave it empty for an open access point.")
  })
})

describe("netPatch", () => {
  // Fails if the patch carries a password the user did not change, or drops a field.
  it("is the exact device body, with no password keys for untouched passwords", () => {
    expect(netPatch(base())).toEqual({
      id: { mdns: "wled-backyard" },
      nw: { ins: [{ ssid: "HomeNet", pskl: 12, ip: [0, 0, 0, 0], gw: [0, 0, 0, 0], sn: [255, 255, 255, 0] }] },
      ap: { ssid: "WLED-AP", pskl: 8, chan: 1, behav: 0, hide: false },
    })
  })
})

describe("reconnectTarget", () => {
  // Fails if the target stops falling back to the first network.
  it("falls back to the first network", () => {
    const d = base()
    expect(reconnectTarget(d, { ...d, ap: { ...d.ap, chan: 6 } })).toBe("HomeNet")
  })
})
