// @vitest-environment jsdom
import "@/lib/reactCompat"
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ConfigPatch } from "../../../shared/apiTypes"
import { seeds } from "../../../test/fixtures/seeds"
import { calls, flush, hold, renderAt, setDevices, setRoutes, stubServer, type Reply } from "../../../test/screenHarness"

const CONFIG = "/api/devices/d1/config"
const DEVICE = "/api/devices/d1"
const PATH = "/devices/d1/settings/device"
const REMOVE_TEXT =
  "Nothing on the device changes. Its lights, settings and presets stay as they are, and other apps can still control it. You can add it back any time from Add device. Its scenes and looks in Strand are deleted."

/** The device's reply to a PATCH config: its config with the patch applied. */
const saved = (patch: ConfigPatch): Reply => {
  const cfg = seeds.backyard.cfg
  return { status: 200, body: { ...cfg, id: { ...cfg.id, ...patch.id }, def: { ...cfg.def, ...patch.def } } }
}

beforeEach(() => {
  stubServer((method, path, body) => (method === "PATCH" && path === CONFIG ? saved(body as ConfigPatch) : undefined))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const nameInput = () => screen.getByLabelText<HTMLInputElement>("Device name")
const saveButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save" })
const typeName = async (value: string) => {
  fireEvent.change(nameInput(), { target: { value } })
  await flush()
}

// Fails if the Device section sends anything but the trimmed name and the boot defaults, or the form does not start over from the reply.
it("saves a new name and boot settings", async () => {
  await renderAt(PATH)
  expect(screen.getByRole("heading", { level: 2, name: "Device" })).toBeTruthy()
  await typeName("Patio")
  expect(document.getElementById("device-name-desc")!.textContent).toMatch(/5\/32$/)
  expect(screen.getByText("Unsaved changes")).toBeTruthy()
  fireEvent.click(saveButton())
  await flush()
  expect(calls.filter((c) => c.method === "PATCH")).toEqual([{ method: "PATCH", path: CONFIG, body: { id: { name: "Patio" }, def: { on: true, bri: 128 } } }])
  expect(screen.getByText("Device settings saved")).toBeTruthy()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
  expect(nameInput().value).toBe("Patio")
})

// Fails if a name that is empty or longer than 32 characters can be saved, or its error is not tied to the input.
it("blocks a save with a bad name", async () => {
  await renderAt(PATH)
  await typeName("")
  const alert = screen.getByRole("alert")
  expect(alert.textContent).toBe("Give the device a name.")
  expect(nameInput().getAttribute("aria-invalid")).toBe("true")
  expect(nameInput().getAttribute("aria-describedby")).toContain(alert.id)
  expect(screen.getByText("Fix 1 field to save.")).toBeTruthy()
  expect(saveButton().disabled).toBe(true)
  await typeName("x".repeat(33))
  expect(screen.getByRole("alert").textContent).toBe("Keep it to 32 characters (33 now).")
})

// Fails if the boot brightness readout does not follow the slider, or the boot power switch does not change the draft.
it("shows the boot brightness", async () => {
  await renderAt(PATH)
  expect(screen.getByText("50%")).toBeTruthy()
  expect(screen.getByText("· 128 of 255")).toBeTruthy()
  fireEvent.change(screen.getByLabelText("Boot brightness"), { target: { value: "255" } })
  await flush()
  expect(screen.getByText("100%")).toBeTruthy()
  expect(screen.getByText("· 255 of 255")).toBeTruthy()
  fireEvent.change(screen.getByLabelText("Boot brightness"), { target: { value: "128" } })
  await flush()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
  fireEvent.click(screen.getByRole("switch", { name: "Turn lights on at boot" }))
  await flush()
  expect(screen.getByRole("switch", { name: "Turn lights on at boot" }).getAttribute("aria-checked")).toBe("false")
  expect(screen.getByText("Unsaved changes")).toBeTruthy()
})

// Fails if a failed save drops the draft or does not say why it failed.
it("keeps the draft when the save fails", async () => {
  setRoutes((method, path) =>
    method === "PATCH" && path === CONFIG ? { status: 504, body: { error: "device_offline", message: "Backyard isn't responding." } } : undefined,
  )
  await renderAt(PATH)
  await typeName("Patio")
  fireEvent.click(saveButton())
  await flush()
  expect(screen.getByText("Couldn't save Device settings")).toBeTruthy()
  expect(screen.getByText("Backyard isn't responding. Your changes are still here.")).toBeTruthy()
  expect(nameInput().value).toBe("Patio")
  expect(saveButton().disabled).toBe(false)
})

// Fails if Discard does not put back what the device has.
it("discards the draft", async () => {
  await renderAt(PATH)
  await typeName("Patio")
  fireEvent.click(screen.getByRole("button", { name: "Discard" }))
  await flush()
  expect(nameInput().value).toBe("Backyard")
  expect(screen.queryByText("Unsaved changes")).toBeNull()
})

// Fails if Cancel sends anything or loses focus, or Remove does not delete the device, go home without the leave guard, toast, or drop it from the home page.
it("removes the device and goes home", async () => {
  setRoutes((method, path) => (method === "DELETE" && path === DEVICE ? { status: 204 } : undefined))
  await renderAt(PATH)
  await typeName("Patio")
  const removeButton = screen.getByRole("button", { name: "Remove device" })
  removeButton.focus()
  fireEvent.click(removeButton)
  await flush()
  const dialog = screen.getByRole("dialog", { name: "Remove Backyard from Strand?" })
  expect(within(dialog).getByText(REMOVE_TEXT)).toBeTruthy()
  expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull()
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(calls.filter((c) => c.method === "DELETE")).toEqual([])
  // The dialog gives focus back on a timer.
  await waitFor(() => expect(document.activeElement).toBe(removeButton))
  fireEvent.click(screen.getByRole("button", { name: "Remove device" }))
  await flush()
  // The device list read after the remove is held: the home page must not show the removed device meanwhile.
  setDevices([])
  hold("GET /api/devices")
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }))
  await flush()
  expect(calls.filter((c) => c.method === "DELETE")).toEqual([{ method: "DELETE", path: DEVICE, body: undefined }])
  expect(screen.queryByRole("dialog", { name: "Leave without saving?" })).toBeNull()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(screen.getByRole("heading", { level: 1, name: "Devices" })).toBeTruthy()
  expect(screen.getByText("Removed Backyard from Strand")).toBeTruthy()
  expect(screen.queryByText("Backyard")).toBeNull()
})

// Fails if a failed remove closes the dialog, leaves Remove disabled, or does not say why.
it("keeps the dialog when the remove fails", async () => {
  setRoutes((method, path) =>
    method === "DELETE" && path === DEVICE ? { status: 500, body: { error: "internal", message: "Something went wrong." } } : undefined,
  )
  await renderAt(PATH)
  fireEvent.click(screen.getByRole("button", { name: "Remove device" }))
  await flush()
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }))
  await flush()
  expect(screen.getByText("Couldn't remove Backyard")).toBeTruthy()
  expect(screen.getByText("Something went wrong.")).toBeTruthy()
  const dialog = screen.getByRole("dialog", { name: "Remove Backyard from Strand?" })
  expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Remove" }).disabled).toBe(false)
})
