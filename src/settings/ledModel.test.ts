import { describe, expect, it } from "vitest"
import type { WledConfig } from "../../shared/apiTypes"
import { seeds } from "../../test/fixtures/seeds"
import { ESP32_CAPS, ESP32_PINS } from "../../test/fixtures/ledCaps"
import { autoStarts, changeType, diffLines, firstFreePin, ledErrors, ledTotals, newOutput, pinOptions, recommendedSupply, toLedDraft, type LedDraft } from "./ledModel"

const cfg = (): WledConfig => structuredClone(seeds.backyard.cfg)
const backyard = (): LedDraft => toLedDraft(cfg())
const types = ESP32_CAPS.ledTypes
const type = (i: number) => types.find((t) => t.i === i)!

describe("pinOptions", () => {
  const opts = pinOptions(ESP32_PINS, ESP32_CAPS, backyard().outs, 0, 0, ["Data"])
  const at = (p: number) => opts.find((o) => o.p === p)

  // Fails if a pin owned by another feature stops being disabled with its owner named, or loses its boot warning.
  it("disables a pin another feature owns and flags a boot pin", () => {
    expect(at(0)).toEqual({ p: 0, disabled: true, note: "in use by Button", warn: "boot" })
  })

  // Fails if a pin used by another output stops being disabled, or the own pin stops being free.
  it("disables a pin another output uses and keeps this output's own pin", () => {
    expect(at(17)).toMatchObject({ disabled: true, note: "used by Output 2" })
    expect(at(16)).toMatchObject({ disabled: false })
  })

  // Fails if input-only or flash pins are offered as LED outputs.
  it("leaves out input-only and reserved pins", () => {
    const nums = opts.map((o) => o.p)
    for (const p of [34, 35, 36, 37, 38, 39, 6, 7, 8, 9, 10, 11]) expect(nums).not.toContain(p)
  })
})

describe("firstFreePin", () => {
  // Fails if it picks a used or owned pin, or stops preferring a pin with no boot or strapping bit.
  it("skips used pins and prefers one without a boot or strapping bit", () => {
    expect(firstFreePin(ESP32_PINS, ESP32_CAPS, backyard().outs)).toBe(1)
  })
})

describe("diffLines", () => {
  // Fails if a changed length or the limiter turning off stops being described.
  it("describes a length change and the limiter turning off", () => {
    const base = backyard()
    const next = { ...base, maxpwr: 0, outs: base.outs.map((o, i) => (i === 0 ? { ...o, len: 100 } : o)) }
    expect(diffLines(base, next, types)).toEqual(["Output 1: 150 → 100 LEDs", "Turn the current limiter off"])
  })

  // Fails if a removed output stops naming what it was.
  it("describes a removed output", () => {
    const base = backyard()
    expect(diffLines(base, { ...base, outs: [base.outs[0]!] }, types)).toEqual(["Remove Output 2 (WS281x RGB, GPIO 17, 150 LEDs)"])
  })

  // Fails if a new output stops being described with its type, pin and length.
  it("describes an added output", () => {
    const base = backyard()
    const added = newOutput(base, ESP32_PINS, ESP32_CAPS, "n1")
    expect(diffLines(base, { ...base, outs: [...base.outs, added] }, types)).toEqual(["Add Output 3: WS281x RGB, GPIO 1, 30 LEDs"])
  })
})

describe("ledErrors", () => {
  const withOut = (over: object) => {
    const d = backyard()
    return { ...d, outs: [{ ...d.outs[0]!, ...over }, d.outs[1]!] }
  }

  // Fails if the chip-wide LED limit stops being checked.
  it("flags a total over the chip limit", () => {
    const d = backyard()
    d.outs[0]!.len = 8192
    d.outs[1]!.len = 8193
    expect(ledErrors(d, ESP32_CAPS).total).toBe("This chip handles up to 16,384 LEDs in total.")
  })

  // Fails if the per-output LED limit stops being checked.
  it("flags a length over the output limit", () => {
    expect(ledErrors(withOut({ len: 2049 }), ESP32_CAPS)["o0.len"]).toBe("One output can drive up to 2,048 LEDs.")
  })

  // Fails if an unset PWM channel pin stops being named.
  it("names the PWM channel with no pin", () => {
    expect(ledErrors(withOut({ type: 43, pin: [-1, 4, 5] }), ESP32_CAPS)["o0.pin0"]).toBe("Choose a pin for Red.")
  })

  // Fails if the limiter's range check changes or "off" (0) stops being allowed.
  it("checks the current limit range and allows 0", () => {
    expect(ledErrors({ ...backyard(), maxpwr: 100 }, ESP32_CAPS).maxpwr).toBe("Enter 0.25 to 65 A.")
    expect(ledErrors({ ...backyard(), maxpwr: 0 }, ESP32_CAPS)).not.toHaveProperty("maxpwr")
  })
})

describe("totals and supply", () => {
  // Fails if LED, memory or digital-output counts change.
  it("totals LEDs, memory and digital outputs", () => {
    const t = ledTotals(backyard(), ESP32_CAPS)
    expect(t).toMatchObject({ leds: 300, mem: 4200, digital: 2 })
    expect(t.memPct).toBeCloseTo(4.83, 2)
  })

  // Fails if the supply recommendation formula changes.
  it("recommends a power supply", () => {
    expect(recommendedSupply(backyard().outs, types)).toEqual({ typicalA: 6, fullWhiteA: 17 })
  })
})

describe("autoStarts", () => {
  const grown = () => {
    const d = backyard()
    d.outs[0]!.len = 200
    return d.outs
  }

  // Fails if an output without a custom start stops following the one before it.
  it("moves a following output's start", () => {
    expect(autoStarts(grown())[1]!.start).toBe(200)
  })

  // Fails if a custom start gets overwritten.
  it("keeps a custom start", () => {
    const outs = grown()
    outs[1]!.customStart = true
    expect(autoStarts(outs)[1]!.start).toBe(150)
  })
})

describe("changeType", () => {
  // Fails if a type with more pins stops filling the new pickers with free pins, or PWM stops using length 1.
  it("fills new pins for PWM and resets the length", () => {
    const d = backyard()
    const o = changeType(d.outs[0]!, type(43), ESP32_PINS, ESP32_CAPS, [d.outs[1]!])
    expect(o.pin[0]).toBe(16)
    expect(o.pin).toHaveLength(3)
    expect(o.pin.slice(1).every((p) => p >= 0 && p !== 16 && p !== 17 && p !== 0)).toBe(true)
    expect(new Set(o.pin).size).toBe(3)
    expect(o.len).toBe(1)
  })

  // Fails if going back to a digital type stops giving a usable length.
  it("gives a digital type 30 LEDs from a PWM length of 1", () => {
    const d = backyard()
    const pwm = changeType(d.outs[0]!, type(43), ESP32_PINS, ESP32_CAPS, [d.outs[1]!])
    const back = changeType(pwm, type(22), ESP32_PINS, ESP32_CAPS, [d.outs[1]!])
    expect(back.len).toBe(30)
    expect(back.pin).toEqual([16])
  })
})
