import { describe, expect, it } from "vitest"
import type { WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { deviceErrors, devicePatch, diagnosticsText, draftFor, isDirty, sectionSummary, systemRows } from "./sections"

const cfg = (s = seeds.backyard): WledConfig => structuredClone(s.cfg)
const info = () => structuredClone(seeds.backyard.info)

describe("sectionSummary", () => {
  // Fails if any Backyard summary line changes wording.
  it("summarizes each section for Backyard", () => {
    const c = cfg()
    const i = info()
    const ids = ["device", "led-hardware", "network", "sync", "system", "advanced"] as const
    expect(ids.map((id) => sectionSummary(id, c, i))).toEqual([
      "Backyard · turns on at boot to 50%",
      "2 outputs · 300 LEDs · 5.0 A limit",
      "HomeNet · 192.168.1.42 · wled-backyard.local",
      "Sending to group 1 · receiving from group 1",
      "WLED 0.16.0 · ESP32 · up 4 d 12 h",
      "Open the WLED settings for everything else",
    ])
  })

  // Fails if a device with no limiter stops saying "no current limit", or "1 output" gets a plural.
  it("words a single output with no limiter", () => {
    expect(sectionSummary("led-hardware", cfg(seeds.frontRoof), null)).toBe("1 output · 300 LEDs · no current limit")
  })

  // Fails if the System summary shows something before the device info loads.
  it("is null for System without info", () => {
    expect(sectionSummary("system", cfg(), null)).toBeNull()
  })
})

describe("systemRows", () => {
  // Fails if any System row changes its format.
  it("formats the ten rows for Backyard", () => {
    const rows = Object.fromEntries(systemRows(info(), 4 * 86400 + 12 * 3600))
    expect(rows).toMatchObject({
      "WLED version": "0.16.0 (build 2510180)",
      Hardware: "ESP32 · 240 MHz · 4 MB flash",
      "MAC address": "a4:cf:12:34:56:78",
      Uptime: "4 days, 12 hours",
      "Wi-Fi signal": "-52 dBm · Good",
      "Free memory": "142 kB",
      Storage: "48 / 983 kB",
      LEDs: "300 LEDs · 42 FPS",
    })
    expect(systemRows(info(), 0)).toHaveLength(10)
  })

  // Fails if Current stops showing the draw against the limit, or the off state.
  it("shows the current against the limit, or the limiter off", () => {
    const i = info()
    i.leds.pwr = 1234
    expect(Object.fromEntries(systemRows(i, 0)).Current).toBe("1.2 A of 5.0 A")
    i.leds.maxpwr = 0
    expect(Object.fromEntries(systemRows(i, 0)).Current).toBe("Limiter off")
  })
})

describe("diagnosticsText", () => {
  // Fails if the heading or a row line changes.
  it("starts with the name and time and lists each row as key: value", () => {
    const text = diagnosticsText("Backyard", info(), 100, "2026-11-28T10:00:00.000Z")
    expect(text.startsWith("Backyard (Strand diagnostics, 2026-11-28T10:00:00.000Z)")).toBe(true)
    expect(text).toContain("WLED version: 0.16.0 (build 2510180)")
  })
})

describe("device section", () => {
  // Fails if the name check or its wording changes.
  it("checks the name", () => {
    expect(deviceErrors({ name: "  ", def: { on: true, bri: 1 } }).name).toBe("Give the device a name.")
    expect(deviceErrors({ name: "x".repeat(33), def: { on: true, bri: 1 } }).name).toBe("Keep it to 32 characters (33 now).")
  })

  // Fails if Device writes anything besides the name and the boot defaults.
  it("patches the trimmed name and the boot defaults only", () => {
    expect(devicePatch({ name: " Yard ", def: { on: true, bri: 90 } })).toEqual({ id: { name: "Yard" }, def: { on: true, bri: 90 } })
  })
})

describe("isDirty", () => {
  // Fails if a password toggled to "" and back to null counts as a change.
  it("ignores a network password opened and closed again", () => {
    const base = draftFor("network", cfg())
    if (base.section !== "network") throw new Error("section")
    const opened = { ...base, v: { ...base.v, nets: [{ ...base.v.nets[0]!, psk: "" }] } }
    expect(isDirty(base, opened)).toBe(true)
    const closed = { ...base, v: { ...base.v, nets: [{ ...base.v.nets[0]!, psk: null }] } }
    expect(isDirty(base, closed)).toBe(false)
  })

  // Fails if a changed Device field stops counting as dirty.
  it("sees a changed device name", () => {
    const base = draftFor("device", cfg())
    if (base.section !== "device") throw new Error("section")
    expect(isDirty(base, { ...base, v: { ...base.v, name: "Yard" } })).toBe(true)
    expect(isDirty(base, draftFor("device", cfg()))).toBe(false)
  })

  // Fails if a cleared number field (NaN) compares equal to a null in the base, as plain JSON.stringify makes it.
  it("keeps NaN apart from null", () => {
    const base = draftFor("led-hardware", cfg())
    if (base.section !== "led-hardware") throw new Error("section")
    const nullBase = { ...base, v: { ...base.v, maxpwr: null as unknown as number } }
    expect(isDirty(nullBase, { ...base, v: { ...base.v, maxpwr: NaN } })).toBe(true)
    expect(isDirty(base, { ...base, v: { ...base.v, maxpwr: NaN } })).toBe(true)
  })
})
