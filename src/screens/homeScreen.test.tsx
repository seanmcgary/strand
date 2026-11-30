// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { Device } from "../../shared/apiTypes"
import { backyard, calls, count, flush, hold, renderAt, setDevices, setRoutes, stubServer } from "../../test/screenHarness"

const deskLamp: Device = { ...backyard, id: "d2", name: "Desk Lamp", host: "wled-desk.local", mac: "112233445566", online: false, lastSeen: "2026-11-24T09:00:00.000Z" }
const offlineRoute = { status: 504, body: { error: "device_offline", message: "Backyard didn't answer." } }
const patchFails = (method: string, path: string) => (method === "PATCH" && path === "/api/devices/d1/state" ? offlineRoute : undefined)

beforeEach(() => stubServer())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

// Fails if a card drops its state, the online count, or the offline card's last seen and Retry, or an offline device's state is read.
it("lists the devices with their state and the online count", async () => {
  setDevices([backyard, deskLamp])
  await renderAt("/")
  expect(screen.getByText("1 of 2 online")).toBeTruthy()
  expect(screen.getByRole("switch", { name: "Turn Backyard off" }).getAttribute("aria-checked")).toBe("true")
  expect(screen.getByText("50%")).toBeTruthy()
  expect(screen.getByText(/Offline · last seen/)).toBeTruthy()
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy()
  expect(count("GET", "/api/devices/d1/state")).toBe(1)
  expect(count("GET", "/api/devices/d2/state")).toBe(0)
})

// Fails if the empty state, its Find devices link, or the hidden Add device link changes.
it("shows the empty state", async () => {
  setDevices([])
  await renderAt("/")
  expect(screen.getByText("No devices yet")).toBeTruthy()
  expect(screen.getByRole("link", { name: "Find devices" }).getAttribute("href")).toBe("/add")
  expect(screen.queryByRole("link", { name: "Add device" })).toBeNull()
})

// Fails if the Add device header link is missing while there are devices.
it("links to the add page from the header when there are devices", async () => {
  await renderAt("/")
  expect(screen.getByRole("link", { name: "Add device" }).getAttribute("href")).toBe("/add")
})

// Fails if a failed list does not show the error card, or Try again does not read the list again.
it("shows a load error with Try again", async () => {
  setRoutes((method, path) => (method === "GET" && path === "/api/devices" ? { status: 500, body: { error: "internal", message: "Boom." } } : undefined))
  await renderAt("/")
  expect(screen.getByText("Couldn't load your devices")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await flush()
  expect(count("GET", "/api/devices")).toBe(2)
})

// Fails if the switch waits for the device to answer, or a failed write leaves it off or skips the toast.
it("turns a device off at once and rolls back on an error", async () => {
  await renderAt("/")
  const release = hold("PATCH /api/devices/d1/state")
  setRoutes(patchFails)
  fireEvent.click(screen.getByRole("switch", { name: "Turn Backyard off" }))
  await flush()
  expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false")
  release()
  await flush()
  expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true")
  expect(screen.getByText("Couldn't change the lights")).toBeTruthy()
})

// Fails if dragging sends a request, release sends no brightness, or the write does not also turn the lights on.
it("sends brightness on release and turns the lights on", async () => {
  await renderAt("/")
  const slider = screen.getByRole("slider", { name: "Backyard brightness" })
  fireEvent.input(slider, { target: { value: "200" } })
  await flush()
  expect(screen.getByText("78%")).toBeTruthy()
  expect(calls.some((c) => c.method === "PATCH")).toBe(false)
  fireEvent.change(slider)
  await flush()
  expect(calls.filter((c) => c.method === "PATCH").map((c) => [c.path, c.body])).toEqual([["/api/devices/d1/state", { bri: 200, on: true }]])
})

// Fails if a failed brightness write leaves the new value on the card or skips the toast.
it("puts the brightness back and toasts when the write fails", async () => {
  await renderAt("/")
  setRoutes(patchFails)
  const slider = screen.getByRole("slider", { name: "Backyard brightness" })
  fireEvent.input(slider, { target: { value: "200" } })
  fireEvent.change(slider)
  await flush()
  expect(screen.getByText("Couldn't change the lights")).toBeTruthy()
  expect(screen.getByText("50%")).toBeTruthy()
})

// Fails if Retry does not toast, re-read the list, or load the state of a device that came back.
it("retries an offline device", async () => {
  setDevices([deskLamp])
  setRoutes((method, path) => (method === "GET" && path === "/api/devices/d2/info" ? { status: 200, body: { name: "Desk Lamp", ip: "192.168.1.50", live: false } } : undefined))
  await renderAt("/")
  setDevices([{ ...deskLamp, online: true }])
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  await flush()
  expect(screen.getByText("Desk Lamp is back online")).toBeTruthy()
  expect(count("GET", "/api/devices")).toBe(2)
  expect(count("GET", "/api/devices/d2/state")).toBe(1)
})

// Fails if the list is not re-read every 15 seconds, or the timer outlives the page.
it("re-reads the list every 15 seconds", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  await renderAt("/")
  expect(count("GET", "/api/devices")).toBe(1)
  await act(async () => {
    vi.advanceTimersByTime(15_000)
  })
  await flush()
  expect(count("GET", "/api/devices")).toBe(2)
  cleanup()
  await act(async () => {
    vi.advanceTimersByTime(30_000)
  })
  expect(count("GET", "/api/devices")).toBe(2)
})

// Fails if a card's name does not link to the device page.
it("opens a device from its card", async () => {
  await renderAt("/")
  fireEvent.click(within(screen.getByRole("article")).getByRole("link", { name: "Backyard" }))
  await flush()
  expect(screen.getByRole("heading", { level: 1, name: "Backyard" })).toBeTruthy()
  expect(screen.getByRole("tab", { name: "Lights" })).toBeTruthy()
})
