import type { Capabilities, ConfigPatch, LedOutput, PinInfo, WledConfig } from "../../shared/apiTypes"
import { pinLabel } from "@/lights/model"
import { formatAmps } from "./format"

export type LedType = Capabilities["ledTypes"][number]
export type LedKind = "digital" | "digital2" | "pwm" | "relay" | "network" | "other"
export type OutputDraft = LedOutput & { key: string; customStart: boolean; ledmaCustom: boolean }
export type LedDraft = { outs: OutputDraft[]; maxpwr: number; scaleBri: number }
export type PinOption = { p: number; disabled: boolean; note?: string; warn?: "boot" | "strapping" }

export const COLOR_ORDERS = ["GRB", "RGB", "BRG", "RBG", "BGR", "GBR"]
export const LEDMA_PRESETS = [
  { v: 55, label: "5 V WS281x (55 mA)" },
  { v: 35, label: "5 V eco WS2812 (35 mA)" },
  { v: 30, label: "12 V WS2811 (30 mA)" },
  { v: 255, label: "WS2815 (12 mA)" },
  { v: 15, label: "Fairy/seed lights (15 mA)" },
]
export const BOOT_WARNING = "May stop the board from booting if the strip pulls this pin."
export const TYPE_GROUPS: [string, LedKind][] = [
  ["Digital (1 wire)", "digital"],
  ["Digital (2 wire)", "digital2"],
  ["PWM", "pwm"],
  ["On/Off relay", "relay"],
  ["Network", "network"],
]

const PWM_LABELS: Record<number, string[]> = {
  41: ["White"],
  42: ["Warm white", "Cold white"],
  43: ["Red", "Green", "Blue"],
  44: ["Red", "Green", "Blue", "White"],
  45: ["Red", "Green", "Blue", "Warm white", "Cold white"],
}

const lenOf = (o: { len: number }): number => (Number.isFinite(o.len) ? o.len : 0)
const typeIn = (types: LedType[], i: number): LedType | undefined => types.find((t) => t.i === i)

export function kindOf(t?: LedType): LedKind {
  if (!t) return "other"
  if (t.t === "D") return "digital"
  if (t.t === "2P") return "digital2"
  if (/^A+$/.test(t.t)) return "pwm"
  if (t.t === "") return "relay"
  if (t.t === "N") return "network"
  return "other"
}

export function isDigital(t?: LedType): boolean {
  const k = kindOf(t)
  return k === "digital" || k === "digital2"
}

/** The pin pickers an output of this type shows. */
export function pinSlots(t?: LedType): string[] {
  const k = kindOf(t)
  if (k === "digital") return ["Data"]
  if (k === "relay") return ["Relay"]
  if (k === "digital2") return ["Data", "Clock"]
  if (k === "pwm" && t) return PWM_LABELS[t.i] ?? t.t.split("").map((_, i) => `Channel ${i + 1}`)
  return []
}

/** Color channels per LED, from the type's capability bits. */
export function channels(t?: LedType): number {
  if (!t) return 3
  return (t.c & 1 ? 3 : 0) + (t.c & 2 ? 1 : 0) + (t.c & 4 ? 1 : 0)
}

const outputMemory = (o: OutputDraft, t?: LedType): number => lenOf(o) * channels(t) * 2 + lenOf(o) * 8

/** WLED stores 12 mA per LED as 255. */
const maPerLed = (ledma: number): number => (ledma === 255 ? 12 : ledma)

export function toLedDraft(cfg: WledConfig): LedDraft {
  let end = 0
  const outs = cfg.hw.led.ins.map((o, i) => {
    const custom = o.start !== end
    end = o.start + o.len
    return { ...o, pin: [...o.pin], key: `o${i}`, customStart: custom, ledmaCustom: !LEDMA_PRESETS.some((p) => p.v === o.ledma) }
  })
  return { outs, maxpwr: cfg.hw.led.maxpwr, scaleBri: cfg.light["scale-bri"] }
}

export function fromLedDraft(d: LedDraft): { maxpwr: number; ins: LedOutput[] } {
  return {
    maxpwr: d.maxpwr,
    ins: d.outs.map(({ key: _k, customStart: _c, ledmaCustom: _m, ...o }) => o),
  }
}

/** Outputs without a custom start begin where the one before ends. */
export function autoStarts(outs: OutputDraft[]): OutputDraft[] {
  let end = 0
  return outs.map((o) => {
    const start = o.customStart ? o.start : end
    end = (Number.isFinite(start) ? start : 0) + lenOf(o)
    return start === o.start ? o : { ...o, start }
  })
}

export const outputsChanged = (base: LedDraft, next: LedDraft): boolean => JSON.stringify(base.outs) !== JSON.stringify(next.outs)

/**
 * The LED save's patch. It sends `ins` only when the outputs changed: writing
 * `ins` re-creates the LED buses, so a new current limit alone must not blink the lights.
 */
export const ledPatch = (base: LedDraft, next: LedDraft): ConfigPatch => ({
  hw: { led: outputsChanged(base, next) ? fromLedDraft(next) : { maxpwr: next.maxpwr } },
  light: { "scale-bri": next.scaleBri },
})

export function recommendedSupply(outs: OutputDraft[], types: LedType[]): { fullWhiteA: number; typicalA: number } {
  const total = 100 + outs.filter((o) => isDigital(typeIn(types, o.type))).reduce((t, o) => t + lenOf(o) * maPerLed(o.ledma), 0)
  return { fullWhiteA: Math.ceil(total / 500) / 2, typicalA: Math.ceil(total / 1500) / 2 }
}

const usablePin = (p: PinInfo, caps: Capabilities): boolean => !caps.reservedPins.includes(p.p) && !caps.inputOnlyPins.includes(p.p) && !(p.c & 32)

export function pinOptions(pins: PinInfo[], caps: Capabilities, outs: OutputDraft[], outIndex: number, slotIndex: number, slotNames: string[]): PinOption[] {
  return pins
    .filter((p) => usablePin(p, caps))
    .map((p): PinOption => {
      const warn = p.c & 8 ? "boot" : p.c & 16 ? "strapping" : undefined
      if (p.a && p.n && p.n !== "LEDs") return { p: p.p, disabled: true, note: `in use by ${p.n}`, warn }
      for (let i = 0; i < outs.length; i++) {
        const idx = outs[i]!.pin.indexOf(p.p)
        if (idx === -1) continue
        if (i === outIndex && idx === slotIndex) continue
        if (i === outIndex) return { p: p.p, disabled: true, note: `used for ${slotNames[idx] ?? "another pin"}`, warn }
        return { p: p.p, disabled: true, note: `used by Output ${i + 1}`, warn }
      }
      return { p: p.p, disabled: false, warn }
    })
}

/** The first pin no output uses and no device feature owns, preferring one without a boot or strapping bit. -1 when none. */
export function firstFreePin(pins: PinInfo[], caps: Capabilities, outs: OutputDraft[], exclude: number[] = []): number {
  const used = new Set([...outs.flatMap((o) => o.pin), ...exclude])
  const usable = pins.filter((p) => usablePin(p, caps) && !(p.a && p.n !== "LEDs") && !used.has(p.p))
  return (usable.find((p) => !(p.c & 24)) ?? usable[0])?.p ?? -1
}

export const typeName = (types: LedType[], i: number): string => typeIn(types, i)?.n ?? `Type ${i}`

function describeOutput(o: OutputDraft, types: LedType[]): string {
  const t = typeIn(types, o.type)
  return `${t?.n ?? `Type ${o.type}`}, ${pinLabel(o.pin)}${isDigital(t) ? `, ${lenOf(o)} LEDs` : ""}`
}

/** One line per change, for the confirm dialog. */
export function diffLines(base: LedDraft, next: LedDraft, types: LedType[]): string[] {
  const lines: string[] = []
  const name = (i: number) => typeName(types, i)
  next.outs.forEach((o, i) => {
    const before = base.outs.find((b) => b.key === o.key)
    if (!before) {
      lines.push(`Add Output ${i + 1}: ${describeOutput(o, types)}`)
      return
    }
    const parts: string[] = []
    if (before.type !== o.type) parts.push(`${name(before.type)} → ${name(o.type)}`)
    if (before.len !== o.len) parts.push(`${before.len} → ${o.len} LEDs`)
    if (before.pin.join() !== o.pin.join()) parts.push(`${pinLabel(before.pin)} → ${pinLabel(o.pin)}`)
    if (before.start !== o.start) parts.push(`starts at ${before.start} → ${o.start}`)
    if ((before.order & 15) !== (o.order & 15)) parts.push(`${COLOR_ORDERS[before.order & 15]} → ${COLOR_ORDERS[o.order & 15]}`)
    if (before.rev !== o.rev) parts.push(o.rev ? "reversed" : "no longer reversed")
    if (before.skip !== o.skip) parts.push(`skip ${before.skip} → ${o.skip} LEDs`)
    if (before.ledma !== o.ledma) parts.push(`${maPerLed(before.ledma)} → ${maPerLed(o.ledma)} mA per LED`)
    const oldIndex = base.outs.indexOf(before)
    const label = oldIndex !== i ? `Output ${oldIndex + 1} (now ${i + 1})` : `Output ${i + 1}`
    if (parts.length) lines.push(`${label}: ${parts.join(", ")}`)
  })
  base.outs.forEach((b, i) => {
    if (!next.outs.some((o) => o.key === b.key)) lines.push(`Remove Output ${i + 1} (${describeOutput(b, types)})`)
  })
  if (base.maxpwr !== next.maxpwr) {
    if (!next.maxpwr) lines.push("Turn the current limiter off")
    else if (!base.maxpwr) lines.push(`Limit current to ${formatAmps(next.maxpwr)}`)
    else lines.push(`Current limit: ${formatAmps(base.maxpwr)} → ${formatAmps(next.maxpwr)}`)
  }
  if (base.scaleBri !== next.scaleBri) lines.push(`Brightness factor: ${base.scaleBri}% → ${next.scaleBri}%`)
  return lines
}

export function ledErrors(d: LedDraft, caps: Capabilities): Record<string, string> {
  const e: Record<string, string> = {}
  d.outs.forEach((o, i) => {
    const t = typeIn(caps.ledTypes, o.type)
    const slots = pinSlots(t)
    slots.forEach((s, j) => {
      if ((o.pin[j] ?? -1) < 0) e[`o${i}.pin${j}`] = slots.length > 1 ? `Choose a pin for ${s}.` : "Choose a pin."
    })
    if (isDigital(t)) {
      if (!Number.isInteger(o.len) || o.len < 1) e[`o${i}.len`] = "Enter how many LEDs are on this output."
      else if (o.len > caps.limits.maxLedsPerOutput) e[`o${i}.len`] = `One output can drive up to ${caps.limits.maxLedsPerOutput.toLocaleString()} LEDs.`
    }
    if (o.customStart && (!Number.isInteger(o.start) || o.start < 0)) e[`o${i}.start`] = "Enter a whole number, 0 or more."
    if (!Number.isInteger(o.skip) || o.skip < 0 || o.skip > 255) e[`o${i}.skip`] = "Enter 0 to 255."
    if (o.ledmaCustom && (!Number.isInteger(o.ledma) || o.ledma < 1 || o.ledma > 254)) e[`o${i}.ledma`] = "Enter 1 to 254 mA."
  })
  const total = d.outs.reduce((t, o) => t + lenOf(o), 0)
  if (total > caps.limits.maxLeds) e.total = `This chip handles up to ${caps.limits.maxLeds.toLocaleString()} LEDs in total.`
  if (d.maxpwr !== 0 && (!Number.isFinite(d.maxpwr) || d.maxpwr < 250 || d.maxpwr > 65000)) e.maxpwr = "Enter 0.25 to 65 A."
  return e
}

export function ledTotals(d: LedDraft, caps: Capabilities): { leds: number; mem: number; memPct: number; digital: number; pwmPins: number } {
  const typeOf = (i: number) => typeIn(caps.ledTypes, i)
  const leds = d.outs.reduce((t, o) => t + lenOf(o), 0)
  const mem = d.outs.reduce((t, o) => t + outputMemory(o, typeOf(o.type)), 0)
  const digital = d.outs.filter((o) => isDigital(typeOf(o.type))).length
  const pwmPins = d.outs.filter((o) => kindOf(typeOf(o.type)) === "pwm").reduce((t, o) => t + o.pin.length, 0)
  return { leds, mem, memPct: (mem / caps.limits.ledMemoryBytes) * 100, digital, pwmPins }
}

/** Milliamps as the amps the Power supply field shows. */
export const ampsText = (mA: number): string => (Number.isFinite(mA) ? String(Math.round(mA / 10) / 100) : "")

/** Why an output cannot switch to `lt`, as a suffix for its option label. "" when it can. */
export function typeReason(lt: LedType, o: OutputDraft, totals: ReturnType<typeof ledTotals>, caps: Capabilities): string {
  if (lt.i === o.type) return ""
  const cur = typeIn(caps.ledTypes, o.type)
  const digitalElsewhere = totals.digital - (isDigital(cur) ? 1 : 0)
  const pwmElsewhere = totals.pwmPins - (kindOf(cur) === "pwm" ? o.pin.length : 0)
  const k = kindOf(lt)
  if (k === "network" || k === "other") return " (set up in WLED Advanced UI)"
  if ((k === "digital" || k === "digital2") && digitalElsewhere >= caps.limits.maxDigitalOutputs) return ` (chip has ${caps.limits.maxDigitalOutputs} digital outputs)`
  if (k === "pwm" && pwmElsewhere + lt.t.length > caps.limits.maxPwmPins) return " (not enough PWM channels left)"
  return ""
}

/** The output with its type changed: keeps the pins it has and fills new pickers with free ones. */
export function changeType(o: OutputDraft, nt: LedType, pins: PinInfo[], caps: Capabilities, others: OutputDraft[]): OutputDraft {
  const next = pinSlots(nt).map((_, j) => o.pin[j] ?? -1)
  next.forEach((p, j) => {
    if (p < 0) next[j] = firstFreePin(pins, caps, others, next.filter((x) => x >= 0))
  })
  return { ...o, type: nt.i, pin: next, len: isDigital(nt) ? (o.len > 1 ? o.len : 30) : 1 }
}

/** A new output after the last one: WS281x when a digital output is free, else PWM White. The caller runs `autoStarts`. */
export function newOutput(d: LedDraft, pins: PinInfo[], caps: Capabilities, key: string): OutputDraft {
  const digitalOk = ledTotals(d, caps).digital < caps.limits.maxDigitalOutputs
  return {
    type: digitalOk ? 22 : 41,
    pin: [firstFreePin(pins, caps, d.outs)],
    start: 0,
    len: digitalOk ? 30 : 1,
    order: 0,
    rev: false,
    skip: 0,
    ledma: 55,
    key,
    customStart: false,
    ledmaCustom: false,
  }
}
