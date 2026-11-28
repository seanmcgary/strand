import { describe, expect, it } from "vitest"
import type { WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { deviceErrors, devicePatch, draftFor, isDirty, sectionSummary, systemRows } from "./sections"

const cfg = (s = seeds.backyard): WledConfig => structuredClone(s.cfg)
const info = () => structuredClone(seeds.backyard.info)

describe("sectionSummary", () => {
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

describe("device section", () => {
  // Fails if a name of spaces alone counts as a name.
  it("treats a name of spaces as no name", () => {
    expect(deviceErrors({ name: "  ", def: { on: true, bri: 1 } }).name).toBe("Give the device a name.")
  })

  // Fails if Device writes anything besides the name and the boot defaults.
  it("patches the trimmed name and the boot defaults only", () => {
    expect(devicePatch({ name: " Yard ", def: { on: true, bri: 90 } })).toEqual({ id: { name: "Yard" }, def: { on: true, bri: 90 } })
  })
})

describe("isDirty", () => {
  // Fails if a cleared number field (NaN) compares equal to a null in the base, as plain JSON.stringify makes it.
  it("keeps NaN apart from null", () => {
    const base = draftFor("led-hardware", cfg())
    if (base.section !== "led-hardware") throw new Error("section")
    const nullBase = { ...base, v: { ...base.v, maxpwr: null as unknown as number } }
    expect(isDirty(nullBase, { ...base, v: { ...base.v, maxpwr: NaN } })).toBe(true)
    expect(isDirty(base, { ...base, v: { ...base.v, maxpwr: NaN } })).toBe(true)
  })
})
