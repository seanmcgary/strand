// @vitest-environment jsdom
import "@/lib/reactCompat"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, screen } from "@testing-library/react"
import { stubResizeObserver } from "../../../test/renderTab"
import { backyard, calls, count, flush, hold, renderAt, setDevices, setRoutes, stubServer } from "../../../test/screenHarness"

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
  await renderAt("/devices/d2")
  fireEvent.click(screen.getByRole("button", { name: "Settings locked" }))
  await flush()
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
