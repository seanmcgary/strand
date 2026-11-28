// @vitest-environment jsdom
import "@/lib/reactCompat"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import type { ConfigPatch } from "../../../shared/apiTypes"
import { submitPin } from "@/store/slices/settings"
import { seeds } from "../../../test/fixtures/seeds"
import { stubResizeObserver } from "../../../test/renderTab"
import { backyard, calls, count, flush, hold, renderAt, setDevices, setRoutes, stubServer, type Reply } from "../../../test/screenHarness"

const frontRoof = { ...backyard, id: "d2", name: "Front Roof", host: "wled-front-roof.local", pinLocked: true }
const UNLOCK = "/api/devices/d2/unlock"

beforeAll(stubResizeObserver)
beforeEach(() => {
  stubServer()
  setDevices([frontRoof])
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const pinInput = () => screen.getByLabelText<HTMLInputElement>("PIN")
const unlockButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Unlock" })

async function openFromBadge() {
  const store = await renderAt("/devices/d2")
  fireEvent.click(screen.getByRole("button", { name: "Settings locked" }))
  await flush()
  return store
}

// Fails if the badge does not open the dialog, or a good unlock does not close it, toast and re-read the device list.
it("unlocks from the badge", async () => {
  await openFromBadge()
  const dialog = screen.getByRole("dialog", { name: "Enter the settings PIN" })
  expect(dialog.textContent).toContain("Front Roof asks for its 4-digit PIN before settings can change.")
  const listsBefore = count("GET", "/api/devices")
  fireEvent.change(pinInput(), { target: { value: "1234" } })
  await flush()
  expect(calls.filter((c) => c.path === UNLOCK)).toEqual([{ method: "POST", path: UNLOCK, body: { pin: "1234" } }])
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(screen.getByText("Front Roof unlocked for 15 minutes")).toBeTruthy()
  expect(count("GET", "/api/devices")).toBe(listsBefore + 1)
})

// Fails if a submit while the unlock is in flight sends a second unlock request.
it("submits once when the fourth digit and Enter come together", async () => {
  await openFromBadge()
  const release = hold(`POST ${UNLOCK}`)
  fireEvent.change(pinInput(), { target: { value: "1234" } })
  fireEvent.submit(pinInput().closest("form")!)
  await flush()
  release()
  await flush()
  expect(count("POST", UNLOCK)).toBe(1)
})

// Fails if a wrong PIN does not clear the input and hold the input and Unlock for 3 s, or the input does not get focus back.
it("waits 3 seconds after a wrong PIN", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] })
  setRoutes((method, path) =>
    method === "POST" && path === UNLOCK ? { status: 401, body: { error: "wrong_pin", message: "Wrong PIN." } } : undefined,
  )
  await openFromBadge()
  fireEvent.change(pinInput(), { target: { value: "1234" } })
  await flush()
  expect(screen.getByRole("alert").textContent).toBe("That PIN didn't work. Try again in 3 s.")
  expect(pinInput().value).toBe("")
  expect(pinInput().disabled).toBe(true)
  expect(unlockButton().disabled).toBe(true)
  await act(async () => {
    vi.advanceTimersByTime(1000)
  })
  expect(screen.getByRole("alert").textContent).toBe("That PIN didn't work. Try again in 2 s.")
  await act(async () => {
    vi.advanceTimersByTime(2000)
  })
  expect(pinInput().disabled).toBe(false)
  expect(document.activeElement).toBe(pinInput())
  fireEvent.change(pinInput(), { target: { value: "5" } })
  expect(count("POST", UNLOCK)).toBe(1)
})

// Fails if submitPin itself does not ignore a second submit while the first unlock is in flight.
it("sends one unlock when the PIN is submitted twice", async () => {
  const store = await openFromBadge()
  const release = hold(`POST ${UNLOCK}`)
  act(() => {
    void store.dispatch(submitPin({ deviceId: "d2", pin: "1234" }))
    void store.dispatch(submitPin({ deviceId: "d2", pin: "1234" }))
  })
  await flush()
  release()
  await flush()
  expect(count("POST", UNLOCK)).toBe(1)
})

const CONFIG = "/api/devices/d2/config"
const LOCKED: Reply = { status: 401, body: { error: "pin_required", message: "Front Roof's settings are locked." } }

/** Opens Front Roof's Device section, types a new name and presses Save, with focus on Save as a click gives it. */
async function saveLocked() {
  await renderAt("/devices/d2/settings/device")
  fireEvent.change(screen.getByLabelText("Device name"), { target: { value: "Eaves" } })
  await flush()
  const save = screen.getByRole("button", { name: "Save" })
  save.focus()
  fireEvent.click(save)
  await flush()
  return save
}

// Fails if Cancel on a save's PIN dialog drops the draft, sends the save, says nothing, or does not give focus back to Save.
it("keeps the draft when a save's PIN dialog is cancelled", async () => {
  setRoutes((method, path) => (method === "PATCH" && path === CONFIG ? LOCKED : undefined))
  const save = await saveLocked()
  expect(screen.getByRole("dialog", { name: "Enter the settings PIN" })).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(screen.getByText("Not saved. The device's settings are still locked.")).toBeTruthy()
  expect(screen.getByText("Your changes are still here.")).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>("Device name").value).toBe("Eaves")
  expect(count("PATCH", CONFIG)).toBe(1)
  // The dialog gives focus back on a timer.
  await waitFor(() => expect(document.activeElement).toBe(save))
  expect(save.textContent).toBe("Save")
})

// Fails if a good unlock does not send the waiting save, or sends it more than once.
it("sends the save once after a good unlock", async () => {
  let unlocked = false
  setRoutes((method, path, body) => {
    if (method === "POST" && path === UNLOCK) unlocked = true
    if (method !== "PATCH" || path !== CONFIG) return undefined
    return unlocked ? { status: 200, body: { ...seeds.frontRoof.cfg, id: { ...seeds.frontRoof.cfg.id, ...(body as ConfigPatch).id } } } : LOCKED
  })
  await saveLocked()
  fireEvent.change(pinInput(), { target: { value: "1234" } })
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(calls.filter((c) => c.path === CONFIG && c.method === "PATCH").map((c) => c.body)).toEqual([
    { id: { name: "Eaves" }, def: { on: true, bri: 128 } },
    { id: { name: "Eaves" }, def: { on: true, bri: 128 } },
  ])
  expect(screen.getByText("Device settings saved")).toBeTruthy()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
})

// Fails if a save that asks for the PIN again after an unlock opens the dialog again instead of ending in the error toast.
it("ends in the error toast when the save asks for the PIN again", async () => {
  setRoutes((method, path) => (method === "PATCH" && path === CONFIG ? LOCKED : undefined))
  await saveLocked()
  fireEvent.change(pinInput(), { target: { value: "1234" } })
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(count("PATCH", CONFIG)).toBe(2)
  expect(screen.getByText("Couldn't save Device settings")).toBeTruthy()
  expect(screen.getByText("Front Roof's settings are locked. Your changes are still here.")).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>("Device name").value).toBe("Eaves")
})

// Fails if a save's pin_required that arrives after the user discarded its draft and left the section still opens the PIN dialog.
it("drops a save's PIN prompt when the draft was discarded while the save was in flight", async () => {
  setRoutes((method, path) => (method === "PATCH" && path === CONFIG ? LOCKED : undefined))
  const release = hold(`PATCH ${CONFIG}`)
  await saveLocked()
  fireEvent.click(screen.getByRole("tab", { name: "Lights" }))
  await flush()
  fireEvent.click(screen.getByRole("button", { name: "Discard changes" }))
  await flush()
  release()
  await flush()
  expect(screen.queryByRole("dialog", { name: "Enter the settings PIN" })).toBeNull()
  expect(count("PATCH", CONFIG)).toBe(1)
})
