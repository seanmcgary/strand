import { describe, expect, it } from "vitest"
import type { WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { netClassify, netErrors, netPatch, netToDraft, newNetEntry, reconnectTarget, staticGuess, type NetDraft } from "./netModel"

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

  // Fails if a hostname change stops needing a reboot, or starts needing a reconnect.
  it("treats a hostname change as a reboot", () => {
    expect(netClassify(base(), { ...base(), mdns: "wled-yard" })).toEqual({ reconnect: false, reboot: true })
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

  // Fails if the SSID rules (empty, too long, duplicate) change.
  it("checks the network name", () => {
    expect(err(first(base(), { ssid: "" }), "n0.ssid")).toBe("Enter the network name.")
    expect(err(first(base(), { ssid: "x".repeat(33) }), "n0.ssid")).toBe("Network names are at most 32 characters.")
    expect(err(added({ ssid: "HomeNet" }), "n1.ssid")).toBe("This network is already in the list.")
  })

  // Fails if the password length rule changes.
  it("checks the password length", () => {
    expect(err(first(base(), { psk: "abc" }), "n0.psk")).toBe("Wi-Fi passwords are 8 to 63 characters.")
  })

  // Fails if a saved network's password can be cleared (the server answers 422 for that).
  it("blocks clearing a saved password", () => {
    expect(err(first(base(), { psk: "" }), "n0.psk")).toBe("Enter a new password, or keep the saved one.")
  })

  // Fails if a new secured network can be saved without a password.
  it("requires a password for a new secured network", () => {
    expect(err(added({ secured: true, psk: "" }), "n1.psk")).toBe("Enter the password for HomeNet-IoT.")
  })

  // Fails if a static address, gateway or subnet is accepted when wrong.
  it("checks static settings", () => {
    const st = (o: Partial<NetDraft["nets"][number]>) => first(base(), { mode: "static", ip: "192.168.1.50", gw: "192.168.1.1", sn: "255.255.255.0", ...o })
    expect(err(st({ ip: "0.0.0.0" }), "n0.ip")).toBe("Enter an address like 192.168.1.50.")
    expect(err(st({ gw: "10.0.0.1" }), "n0.gw")).toBe("The gateway must be on the same subnet as the address.")
    expect(err(st({ sn: "255.0.255.0" }), "n0.sn")).toBe("Enter a subnet mask like 255.255.255.0.")
  })

  // Fails if the hostname rules change.
  it("checks the hostname", () => {
    expect(err({ ...base(), mdns: "wled_x" }, "mdns")).toBe("Use letters, digits and hyphens only.")
    expect(err({ ...base(), mdns: "-wled" }, "mdns")).toBe("It can't start or end with a hyphen.")
  })

  // Fails if the access point name or password rules change.
  it("checks the access point", () => {
    const d = base()
    expect(err({ ...d, ap: { ...d.ap, ssid: "" } }, "ap.ssid")).toBe("The access point needs a name.")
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
  // Fails if the target stops being the newly added network.
  it("names the new network", () => {
    const d = base()
    expect(reconnectTarget(d, { ...d, nets: [...d.nets, { ...newNetEntry("n1"), ssid: "HomeNet-IoT" }] })).toBe("HomeNet-IoT")
  })

  // Fails if the target stops falling back to the first network.
  it("falls back to the first network", () => {
    const d = base()
    expect(reconnectTarget(d, { ...d, ap: { ...d.ap, chan: 6 } })).toBe("HomeNet")
  })
})

describe("staticGuess", () => {
  // Fails if the guess stops using the device's address with .1 as the router.
  it("proposes the current address, a .1 router and a /24 mask", () => {
    expect(staticGuess("192.168.1.42")).toEqual({ ip: "192.168.1.42", gw: "192.168.1.1", sn: "255.255.255.0" })
  })
})
