// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import type { ConfigPatch, WledConfig } from "../../../shared/apiTypes"
import { ESP32_CAPS, ESP32_PINS } from "../../../test/fixtures/ledCaps"
import { draftChanged } from "@/store/slices/settings"
import { seeds } from "../../../test/fixtures/seeds"
import { stubResizeObserver } from "../../../test/renderTab"
import { backyard, calls, count, flush, info, renderAt, setDevices, setRoutes, stubServer, type Reply, type Route } from "../../../test/screenHarness"

const CONFIG = "/api/devices/d1/config"
const CAPS = "/api/devices/d1/capabilities"
const PINS = "/api/devices/d1/pins"
const PATH = "/devices/d1/settings/led-hardware"

/** The device's reply to a PATCH config: its config with the patch's LED and light keys applied. */
const saved = (patch: ConfigPatch): Reply => {
  const cfg = seeds.backyard.cfg
  const led = patch.hw?.led ?? {}
  return { status: 200, body: { ...cfg, hw: { ...cfg.hw, led: { ...cfg.hw.led, ...led } }, light: { ...cfg.light, ...patch.light } } }
}

/** The LED hardware routes, with `over` checked first. */
const routes =
  (over: Route = () => undefined): Route =>
  (method, path, body) =>
    over(method, path, body) ??
    (method === "GET" && path === CAPS
      ? { status: 200, body: ESP32_CAPS }
      : method === "GET" && path === PINS
        ? { status: 200, body: { pins: ESP32_PINS } }
        : method === "GET" && path === "/api/devices/d1/info"
          ? { status: 200, body: info({ leds: { ...seeds.backyard.info.leds, pwr: 1234 } }) }
          : method === "PATCH" && path === CONFIG
            ? saved(body as ConfigPatch)
            : undefined)

beforeAll(stubResizeObserver)
beforeEach(() => {
  stubServer(routes())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const supplyInput = () => screen.getByLabelText<HTMLInputElement>("Power supply")
const limiter = () => screen.getByRole("switch", { name: "Limit current" })
const saveButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save" })
const typeSupply = async (value: string) => {
  fireEvent.change(supplyInput(), { target: { value } })
  await flush()
}
/** The output header cards, in order. */
const outputs = () => within(screen.getByRole("list", { name: "Outputs" })).getAllByRole("listitem")

// Fails if a stat, an output's header line, or the boot-pin warning reads from the wrong field.
it("shows the stats and outputs", async () => {
  await renderAt(PATH)
  expect(screen.getByRole("heading", { level: 2, name: "LED Hardware" })).toBeTruthy()
  expect(screen.getByText("300")).toBeTruthy()
  expect(screen.getByText("of 16,384 max")).toBeTruthy()
  expect(screen.getByText("2 of 16 digital")).toBeTruthy()
  expect(screen.getByText("1.2 A now")).toBeTruthy()
  expect(screen.getByText("of 5.0 A limit")).toBeTruthy()
  expect(screen.getByText("5%")).toBeTruthy()
  expect(screen.getByRole("img", { name: "LED memory 5% used" })).toBeTruthy()
  const [one, two] = outputs()
  expect(outputs()).toHaveLength(2)
  for (const text of ["WS281x RGB", "GPIO 16", "LEDs 0–149", "GRB"]) expect(within(one!).getByText(text)).toBeTruthy()
  for (const text of ["WS281x RGB", "GPIO 17", "LEDs 150–299", "GRB", "Reversed"]) expect(within(two!).getByText(text)).toBeTruthy()
  expect(within(one!).queryByText("Reversed")).toBeNull()
  expect(within(one!).queryByRole("img")).toBeNull()
  expect(screen.queryByRole("button", { name: "Add output" })).toBeNull()
})

// Fails if a limiter-only change sends `hw.led.ins` (which re-creates the buses), asks to confirm, or skips the high-current warning.
it("saves a new current limit without the outputs", async () => {
  await renderAt(PATH)
  await typeSupply("8")
  expect(screen.getByText("Make sure your wiring and power supply can handle this.")).toBeTruthy()
  fireEvent.click(saveButton())
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(calls.filter((c) => c.method === "PATCH")).toEqual([{ method: "PATCH", path: CONFIG, body: { hw: { led: { maxpwr: 8000 } }, light: { "scale-bri": 100 } } }])
  expect(screen.getByText("LED hardware saved")).toBeTruthy()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
  expect(supplyInput().value).toBe("8")
  expect(screen.getByText("of 8.0 A limit")).toBeTruthy()
})

// Fails if a supply out of range, not a number, or cleared can be saved, or clearing the field turns the limiter off.
it("checks the power supply value", async () => {
  await renderAt(PATH)
  for (const value of ["0.1", "abc", ""]) {
    await typeSupply(value)
    const alert = screen.getByRole("alert")
    expect(alert.textContent).toBe("Enter 0.25 to 65 A.")
    expect(supplyInput().getAttribute("aria-invalid")).toBe("true")
    expect(supplyInput().getAttribute("aria-describedby")).toContain(alert.id)
    expect(supplyInput().value).toBe(value)
    expect(screen.getByText("Fix 1 field to save.")).toBeTruthy()
    expect(saveButton().disabled).toBe(true)
  }
  await typeSupply("2,5")
  expect(screen.queryByRole("alert")).toBeNull()
  expect(saveButton().disabled).toBe(false)
})

// Fails if the switch does not set the limit to 0 and back to the last limit, or the Current stat does not follow it.
it("turns the limiter off and back on", async () => {
  await renderAt(PATH)
  fireEvent.click(limiter())
  await flush()
  expect(screen.queryByLabelText("Power supply")).toBeNull()
  expect(screen.getByText("Not measured")).toBeTruthy()
  expect(screen.getByText("Turn on the limiter to estimate")).toBeTruthy()
  expect(screen.getByText("Unsaved changes")).toBeTruthy()
  fireEvent.click(limiter())
  await flush()
  expect(supplyInput().value).toBe("5")
  expect(screen.queryByText("Unsaved changes")).toBeNull()
})

// Fails if Discard leaves the typed supply in the field instead of the saved limit.
it("discards back to the saved limit", async () => {
  await renderAt(PATH)
  await typeSupply("abc")
  fireEvent.click(screen.getByRole("button", { name: "Discard" }))
  await flush()
  expect(supplyInput().value).toBe("5")
  expect(screen.queryByRole("alert")).toBeNull()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
})

// Fails if the recommended supply is not worked out from the outputs, or "Use" does not fill it in.
it("uses the recommended supply", async () => {
  await renderAt(PATH)
  expect(screen.getByText(/Recommended supply:/).textContent).toBe("Recommended supply: 6 A")
  expect(screen.getByText(/Full white on every LED/).textContent).toBe("Enough for typical effects. Full white on every LED needs about 17 A.")
  fireEvent.click(screen.getByRole("button", { name: "Use 6 A" }))
  await flush()
  expect(supplyInput().value).toBe("6")
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Use 6 A" }).disabled).toBe(true)
})

// Fails if a save that changes the outputs does not ask first with the diff, sends on Keep editing, or leaves out `ins` on Save outputs.
it("confirms a save that changes the outputs", async () => {
  const store = await renderAt(PATH)
  const draft = store.getState().settings.form!.draft
  if (draft.section !== "led-hardware") throw new Error("section")
  const [one, two] = draft.v.outs
  act(() => {
    store.dispatch(draftChanged({ section: "led-hardware", v: { ...draft.v, outs: [{ ...one!, len: 100 }, { ...two!, start: 100 }] } }))
  })
  await flush()
  fireEvent.click(saveButton())
  await flush()
  const dialog = screen.getByRole("dialog", { name: "Save LED hardware?" })
  expect(within(dialog).getByText("Saving re-creates the LED outputs. Segments may be adjusted to fit.")).toBeTruthy()
  expect(within(dialog).getByText("Output 1: 150 → 100 LEDs")).toBeTruthy()
  expect(within(dialog).getByText("Output 2: starts at 150 → 100")).toBeTruthy()
  expect(within(dialog).getByText("No reboot needed. The lights may blink once.")).toBeTruthy()
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }))
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(count("PATCH", CONFIG)).toBe(0)
  fireEvent.click(saveButton())
  await flush()
  fireEvent.click(screen.getByRole("button", { name: "Save outputs" }))
  await flush()
  const patch = calls.find((c) => c.method === "PATCH")!.body as ConfigPatch
  expect(patch.hw?.led?.maxpwr).toBe(5000)
  expect(patch.hw?.led?.ins?.map((o) => [o?.start, o?.len])).toEqual([
    [0, 100],
    [100, 150],
  ])
  expect(patch.light).toEqual({ "scale-bri": 100 })
  expect(screen.getByText("LED hardware saved")).toBeTruthy()
})

// Fails if the brightness factor readout does not follow the slider, or its change is not saved under `light`.
it("saves the brightness factor", async () => {
  await renderAt(PATH)
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
  await flush()
  expect(screen.getByText("100%")).toBeTruthy()
  fireEvent.change(screen.getByLabelText("Brightness factor"), { target: { value: "80" } })
  await flush()
  expect(screen.getByText("80%")).toBeTruthy()
  fireEvent.click(saveButton())
  await flush()
  expect(calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([{ hw: { led: { maxpwr: 5000 } }, light: { "scale-bri": 80 } }])
})

// Fails if outputs that need more LED memory than the chip has can be saved, or the stats do not say why.
it("blocks a save when the outputs need too much memory", async () => {
  const cfg = seeds.backyard.cfg
  const big: WledConfig = { ...cfg, hw: { ...cfg.hw, led: { ...cfg.hw.led, ins: [{ ...cfg.hw.led.ins[0]!, len: 7000 }] } } }
  setRoutes(routes((method, path) => (method === "GET" && path === CONFIG ? { status: 200, body: big } : undefined)))
  await renderAt(PATH)
  expect(screen.getByText("These outputs need more memory than this chip has. Use fewer LEDs or a type with fewer color channels.")).toBeTruthy()
  await typeSupply("6")
  expect(screen.getByText("Too much LED memory: reduce the LED count to save.")).toBeTruthy()
  expect(saveButton().disabled).toBe(true)
})

// Fails if a capabilities read that needs the PIN shows a skeleton or an error instead of the locked card, or the unlock does not read them again.
it("asks for the PIN to read a locked device", async () => {
  setDevices([{ ...backyard, name: "Front Roof", pinLocked: true }])
  let locked = true
  setRoutes(
    routes((method, path) =>
      method === "GET" && path === CAPS && locked ? { status: 401, body: { error: "pin_required", message: "Front Roof's settings are locked." } } : undefined,
    ),
  )
  await renderAt(PATH)
  expect(screen.getByText("LED Hardware is locked")).toBeTruthy()
  expect(screen.getByText("Front Roof asks for its settings PIN before Strand can read its LED hardware.")).toBeTruthy()
  expect(count("GET", CAPS)).toBe(1)
  fireEvent.click(screen.getByRole("button", { name: "Enter PIN" }))
  await flush()
  locked = false
  fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "1234" } })
  await flush()
  expect(count("GET", CAPS)).toBe(2)
  expect(screen.queryByText("LED Hardware is locked")).toBeNull()
  expect(screen.getByText("of 16,384 max")).toBeTruthy()
})

// Fails if a capabilities error other than offline or the PIN leaves a skeleton, or Try again does not read them again.
it("shows an error card with Try again", async () => {
  let failing = true
  setRoutes(
    routes((method, path) =>
      method === "GET" && path === CAPS && failing ? { status: 502, body: { error: "device_error", message: "The device sent a reply Strand can't read." } } : undefined,
    ),
  )
  await renderAt(PATH)
  expect(screen.getByText("Couldn't load the settings")).toBeTruthy()
  expect(screen.getByText("The device sent a reply Strand can't read.")).toBeTruthy()
  expect(count("GET", CAPS)).toBe(1)
  expect(count("GET", PINS)).toBe(1)
  failing = false
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await flush()
  expect(count("GET", CAPS)).toBe(2)
  expect(count("GET", PINS)).toBe(1)
  expect(screen.getByText("of 16,384 max")).toBeTruthy()
})
