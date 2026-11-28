// @vitest-environment jsdom
import "@/lib/reactCompat"
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import type { Capabilities, ConfigPatch, WledConfig } from "../../../shared/apiTypes"
import { ESP32_CAPS } from "../../../test/fixtures/ledCaps"
import { seeds } from "../../../test/fixtures/seeds"
import { LED_CAPS, LED_CONFIG, LED_PATH, ledRoutes } from "../../../test/ledRoutes"
import { stubResizeObserver } from "../../../test/renderTab"
import { calls, count, flush, renderAt, setRoutes, stubServer } from "../../../test/screenHarness"

const wide = () => vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
/** Backyard with other LED limits. */
const withLimits = (limits: Partial<Capabilities["limits"]>) =>
  setRoutes(ledRoutes((method, path) => (method === "GET" && path === LED_CAPS ? { status: 200, body: { ...ESP32_CAPS, limits: { ...ESP32_CAPS.limits, ...limits } } } : undefined)))

beforeAll(stubResizeObserver)
beforeEach(() => {
  stubServer(ledRoutes())
  wide()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The output cards, in order. */
const outputs = () => within(screen.getByRole("list", { name: "Outputs" })).getAllByRole("listitem")
/** Output `n`'s header button. */
const header = (n: number) => within(outputs()[n - 1]!).getAllByRole("button")[0]!
const click = async (el: HTMLElement) => {
  fireEvent.click(el)
  await flush()
}
const type = async (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
  await flush()
}
const patches = () => calls.filter((c) => c.method === "PATCH").map((c) => c.body as ConfigPatch)
const optionsOf = (label: string) =>
  within(screen.getByLabelText(label)).getAllByRole<HTMLOptionElement>("option").map((o) => ({ label: o.textContent, disabled: o.disabled }))

// Fails if the LED count does not move the next output's start, a save of changed outputs does not ask first with the diff, sends on Keep editing, or leaves the editor open after the save.
it("changes the LED count and confirms the diff", async () => {
  await renderAt(LED_PATH)
  expect(header(1).getAttribute("aria-expanded")).toBe("false")
  await click(header(1))
  expect(header(1).getAttribute("aria-expanded")).toBe("true")
  expect(screen.getByText("300 of 16,384 LEDs on this device")).toBeTruthy()
  await type("LED count", "100")
  expect(within(header(2)).getByText("LEDs 100–249")).toBeTruthy()
  await click(screen.getByRole("button", { name: "Save" }))
  const dialog = screen.getByRole("dialog", { name: "Save LED hardware?" })
  expect(within(dialog).getByText("Saving re-creates the LED outputs. Segments may be adjusted to fit.")).toBeTruthy()
  expect(within(dialog).getByText("Output 1: 150 → 100 LEDs")).toBeTruthy()
  expect(within(dialog).getByText("Output 2: starts at 150 → 100")).toBeTruthy()
  await click(within(dialog).getByRole("button", { name: "Keep editing" }))
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(count("PATCH", LED_CONFIG)).toBe(0)
  await click(screen.getByRole("button", { name: "Save" }))
  await click(screen.getByRole("button", { name: "Save outputs" }))
  const [patch] = patches()
  expect(patch!.hw?.led?.maxpwr).toBe(5000)
  expect(patch!.hw?.led?.ins?.map((o) => [o?.start, o?.len])).toEqual([
    [0, 100],
    [100, 150],
  ])
  expect(patch!.light).toEqual({ "scale-bri": 100 })
  expect(screen.getByText("LED hardware saved")).toBeTruthy()
  expect(screen.queryByLabelText("LED count")).toBeNull()
  expect(header(1).getAttribute("aria-expanded")).toBe("false")
})

// Fails if an output field takes a value WLED would reject without its message, or the header does not flag the output.
it("checks the output fields", async () => {
  await renderAt(LED_PATH)
  await click(header(1))
  await type("LED count", "")
  const len = screen.getByLabelText("LED count")
  expect(screen.getByText("Enter how many LEDs are on this output.").id).toBe("out0-len-msg")
  expect(len.getAttribute("aria-invalid")).toBe("true")
  expect(len.getAttribute("aria-describedby")).toContain("out0-len-msg")
  await type("LED count", "2049")
  expect(screen.getByText("One output can drive up to 2,048 LEDs.")).toBeTruthy()
  expect(within(header(1)).getByText("Needs attention")).toBeTruthy()
  await click(within(outputs()[0]!).getByRole("button", { name: "Advanced" }))
  await type("Skip first LEDs", "300")
  expect(screen.getByText("Enter 0 to 255.")).toBeTruthy()
  await click(screen.getByRole("switch", { name: "Custom start" }))
  await type("Start LED", "-1")
  expect(screen.getByText("Enter a whole number, 0 or more.")).toBeTruthy()
  expect(screen.getByText("Fix 3 fields to save.")).toBeTruthy()
})

// Fails if a pin picker offers a pin another feature or output owns, or a strapping pin is chosen without the warning.
it("lists the pins with their owners", async () => {
  await renderAt(LED_PATH)
  await click(header(1))
  const opts = optionsOf("Data pin")
  expect(opts).toContainEqual({ label: "GPIO 0 · in use by Button", disabled: true })
  expect(opts).toContainEqual({ label: "GPIO 17 · used by Output 2", disabled: true })
  expect(opts).toContainEqual({ label: "GPIO 2 · strapping pin ⚠", disabled: false })
  expect(screen.queryByText("Strapping pin")).toBeNull()
  await type("Data pin", "2")
  const chip = screen.getByText("Strapping pin").closest<HTMLElement>("[tabindex]")!
  expect(document.getElementById(chip.getAttribute("aria-describedby")!)?.textContent).toBe("May stop the board from booting if the strip pulls this pin.")
  expect(within(header(1)).getByText("GPIO 2")).toBeTruthy()
})

// Fails if a type change keeps the old pickers, leaves a new picker empty when free pins exist, or keeps the LED count for a PWM type.
it("switches to a PWM type with free pins", async () => {
  await renderAt(LED_PATH)
  await click(header(1))
  await type("LED type", "43")
  const pins = ["Red", "Green", "Blue"].map((l) => screen.getByLabelText<HTMLSelectElement>(l).value)
  expect(pins.every((p) => p !== "")).toBe(true)
  expect(new Set(pins).size).toBe(3)
  expect(screen.queryByLabelText("Data pin")).toBeNull()
  expect(screen.queryByLabelText("LED count")).toBeNull()
  expect(within(header(1)).getByText("PWM RGB")).toBeTruthy()
})

// Fails if an LED type the output cannot take is offered without its reason, or one it can take is disabled.
it("explains the LED types an output can't switch to", async () => {
  withLimits({ maxDigitalOutputs: 2, maxPwmPins: 2 })
  await renderAt(LED_PATH)
  await click(screen.getByRole("button", { name: "Add output" }))
  expect(within(header(3)).getByText("PWM White")).toBeTruthy()
  const opts = optionsOf("LED type")
  expect(opts).toContainEqual({ label: "WS281x RGB (chip has 2 digital outputs)", disabled: true })
  expect(opts).toContainEqual({ label: "PWM RGB (not enough PWM channels left)", disabled: true })
  expect(opts).toContainEqual({ label: "PWM CCT", disabled: false })
  expect(opts).toContainEqual({ label: "On/Off", disabled: false })
  expect(opts).toContainEqual({ label: "DDP RGB network (set up in WLED Advanced UI)", disabled: true })
})

// Fails if Add output does not append a ready-to-use output and open it, or Remove output is offered for the last output.
it("adds and removes an output", async () => {
  await renderAt(LED_PATH)
  await click(screen.getByRole("button", { name: "Add output" }))
  expect(outputs()).toHaveLength(3)
  expect(within(header(3)).getByText("WS281x RGB")).toBeTruthy()
  expect(within(header(3)).getByText("GPIO 1")).toBeTruthy()
  expect(header(3).getAttribute("aria-expanded")).toBe("true")
  await click(screen.getByRole("button", { name: "Remove output" }))
  expect(outputs()).toHaveLength(2)
  await click(header(2))
  await click(screen.getByRole("button", { name: "Remove output" }))
  expect(outputs()).toHaveLength(1)
  await click(header(1))
  expect(screen.getByText("A device needs at least one output.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Remove output" })).toBeNull()
})

// Fails if Add output can push the LED total past what the chip handles, or does not say why it is unavailable.
it("says why Add output is unavailable on a full chip", async () => {
  withLimits({ maxLeds: 300 })
  await renderAt(LED_PATH)
  const add = screen.getByRole("button", { name: "Add output" })
  expect(add.getAttribute("aria-disabled")).toBe("true")
  expect(document.getElementById(add.getAttribute("aria-describedby")!)?.textContent).toBe("This chip handles up to 300 LEDs in total.")
  await click(add)
  expect(outputs()).toHaveLength(2)
})

// Fails if a color order change drops the white-channel bits WLED keeps in `order`.
it("keeps the white-channel bits when the color order changes", async () => {
  const cfg = seeds.backyard.cfg
  const [one, two] = cfg.hw.led.ins
  const swapped: WledConfig = { ...cfg, hw: { ...cfg.hw, led: { ...cfg.hw.led, ins: [{ ...one!, order: 0x20 }, two!] } } }
  setRoutes(ledRoutes((method, path) => (method === "GET" && path === LED_CONFIG ? { status: 200, body: swapped } : undefined)))
  await renderAt(LED_PATH)
  await click(header(1))
  await type("Color order", "1")
  expect(within(header(1)).getByText("RGB")).toBeTruthy()
  await click(screen.getByRole("button", { name: "Save" }))
  await click(screen.getByRole("button", { name: "Save outputs" }))
  expect(patches()[0]!.hw?.led?.ins?.[0]?.order).toBe(0x21)
})

// Fails if Custom power per LED does not start from the chosen preset's milliamps (12 for WS2815's stored 255), or its value is not checked.
it("sets a custom power per LED", async () => {
  await renderAt(LED_PATH)
  await click(header(1))
  await type("Power per LED", "255")
  await type("Power per LED", "custom")
  expect(screen.getByLabelText<HTMLInputElement>("Custom milliamps per LED").value).toBe("12")
  await type("Custom milliamps per LED", "300")
  expect(screen.getByText("Enter 1 to 254 mA.")).toBeTruthy()
  await type("Custom milliamps per LED", "20")
  await click(screen.getByRole("button", { name: "Save" }))
  await click(screen.getByRole("button", { name: "Save outputs" }))
  expect(patches()[0]!.hw?.led?.ins?.[0]?.ledma).toBe(20)
})

// Fails if Discard leaves an output editor open.
it("closes the open outputs on Discard", async () => {
  await renderAt(LED_PATH)
  await click(header(1))
  await type("LED count", "100")
  await click(screen.getByRole("button", { name: "Discard" }))
  expect(screen.queryByLabelText("LED count")).toBeNull()
  expect(header(1).getAttribute("aria-expanded")).toBe("false")
  expect(within(header(1)).getByText("LEDs 0–149")).toBeTruthy()
})

// Fails if a phone opens the editor inline instead of in a sheet, or Done loses the change.
it("edits an output in a sheet on a phone", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  await renderAt(LED_PATH)
  await click(header(1))
  const sheet = screen.getByRole("dialog", { name: "Output 1" })
  expect(within(sheet).getByText("Changes apply when you save the section.")).toBeTruthy()
  fireEvent.change(within(sheet).getByLabelText("LED count"), { target: { value: "100" } })
  await flush()
  await click(within(sheet).getByRole("button", { name: "Done" }))
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(screen.getByText("Unsaved changes")).toBeTruthy()
  expect(within(header(1)).getByText("LEDs 0–99")).toBeTruthy()
})

// Fails if removing the output a phone sheet edits leaves the sheet open.
it("closes the sheet when its output is removed", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  await renderAt(LED_PATH)
  await click(header(2))
  await click(within(screen.getByRole("dialog", { name: "Output 2" })).getByRole("button", { name: "Remove output" }))
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(outputs()).toHaveLength(1)
})

// Fails if Remove output drops focus to the page instead of the next output's header, or the previous one when the last output goes.
it("moves focus to a neighbouring output after Remove output", async () => {
  await renderAt(LED_PATH)
  await click(screen.getByRole("button", { name: "Add output" }))
  await click(header(1))
  await click(within(outputs()[0]!).getByRole("button", { name: "Remove output" }))
  expect(within(header(1)).getByText("GPIO 17")).toBeTruthy()
  expect(document.activeElement).toBe(header(1))
  await click(within(outputs()[1]!).getByRole("button", { name: "Remove output" }))
  expect(outputs()).toHaveLength(1)
  expect(document.activeElement).toBe(header(1))
})

// Fails if the phone sheet, closed by Remove output, returns focus to the removed header instead of a neighbouring one.
it("returns focus to a neighbouring header when the sheet's output is removed", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  await renderAt(LED_PATH)
  header(2).focus()
  await click(header(2))
  await click(within(screen.getByRole("dialog", { name: "Output 2" })).getByRole("button", { name: "Remove output" }))
  await waitFor(() => expect(document.activeElement).toBe(header(1)))
})
