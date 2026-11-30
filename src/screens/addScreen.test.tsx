// @vitest-environment jsdom
import "@/lib/reactCompat"
import { cleanup, fireEvent, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { DiscoveredDevice } from "../../shared/apiTypes"
import { calls, count, flush, hold, renderAt, setRoutes, stubServer } from "../../test/screenHarness"

const garage: DiscoveredDevice = {
  mac: "aabbccddee01",
  name: "Garage",
  ip: "192.168.1.52",
  host: "wled-garage.local:18083",
  ver: "0.15.0",
  ledCount: 150,
  arch: "esp32",
  alreadyAdded: false,
}
const backyardFound: DiscoveredDevice = { ...garage, mac: "aabbccddeeff", name: "Backyard", ip: "192.168.1.40", host: "wled-backyard.local", alreadyAdded: true }
const factory: DiscoveredDevice = { ...garage, mac: "778899aabbcc", name: "WLED", ip: "192.168.1.77", host: "wled-778899.local:18085" }

const route = (found: DiscoveredDevice[]) => (method: string, path: string) =>
  method === "GET" && path === "/api/discovery" ? { status: 200, body: found } : undefined
const posts = (path: string) => calls.filter((c) => c.method === "POST" && c.path === path)
// Each skeleton card has one 9-high button block; this counts the cards.
const skeletonCards = () => document.querySelectorAll('[aria-busy="true"] > div').length
const host = () => screen.getByLabelText("Hostname or IP") as HTMLInputElement

beforeEach(() => stubServer(route([garage, backyardFound])))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Fails if the page does not scan on open, drops the skeletons or the count, or a listed device loses its Added badge or Add button.
it("scans when the page opens", async () => {
  const release = hold("GET /api/discovery")
  await renderAt("/add")
  expect(screen.getByText("Looking for WLED controllers…")).toBeTruthy()
  expect(skeletonCards()).toBe(3)
  release()
  await flush()
  expect(screen.getByText("2 found")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Add Garage" })).toBeTruthy()
  expect(screen.getByText("Added")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Add Backyard" })).toBeNull()
})

// Fails if Scan again does not scan again, keeps the old results on screen, or stays enabled while a scan runs.
it("scans again", async () => {
  await renderAt("/add")
  const release = hold("GET /api/discovery")
  fireEvent.click(screen.getByRole("button", { name: "Scan again" }))
  await flush()
  expect(count("GET", "/api/discovery")).toBe(2)
  expect((screen.getByRole("button", { name: "Scan again" }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.queryByRole("button", { name: "Add Garage" })).toBeNull()
  expect(skeletonCards()).toBe(3)
  release()
  await flush()
  expect((screen.getByRole("button", { name: "Scan again" }) as HTMLButtonElement).disabled).toBe(false)
})

// Fails if an empty scan does not show the empty state and its VLAN advice.
it("shows the empty state", async () => {
  setRoutes(route([]))
  await renderAt("/add")
  expect(screen.getByText("No devices found")).toBeTruthy()
  expect(screen.getByText(/on another network or VLAN/)).toBeTruthy()
})

// Fails if a failed scan does not show the empty state.
it("shows the empty state when the scan fails", async () => {
  setRoutes((method, path) => (method === "GET" && path === "/api/discovery" ? { status: 500, body: { error: "internal", message: "Boom." } } : undefined))
  await renderAt("/add")
  expect(screen.getByText("No devices found")).toBeTruthy()
  expect((screen.getByRole("button", { name: "Scan again" }) as HTMLButtonElement).disabled).toBe(false)
})

// Fails if an empty address sends a request, the message is not an alert on the field, or typing keeps the message.
it("checks an empty address without a request", async () => {
  await renderAt("/add")
  fireEvent.submit(host().form!)
  await flush()
  expect(screen.getByRole("alert").textContent).toBe("Enter a hostname or IP address.")
  expect(host().getAttribute("aria-invalid")).toBe("true")
  expect(posts("/api/devices/probe")).toHaveLength(0)
  fireEvent.change(host(), { target: { value: "1" } })
  expect(screen.getByRole("alert").textContent).toBe("")
  expect(host().getAttribute("aria-invalid")).toBeNull()
})

// Fails if the server's message for an address with no device is not shown under the field.
it("shows the server's message for an address with no device", async () => {
  setRoutes((method, path) => {
    if (method === "POST" && path === "/api/devices/probe") return { status: 404, body: { error: "no_device", message: "No WLED device answered at 10.0.0.9." } }
    return route([])(method, path)
  })
  await renderAt("/add")
  fireEvent.change(host(), { target: { value: "10.0.0.9" } })
  fireEvent.submit(host().form!)
  await flush()
  expect(screen.getByRole("alert").textContent).toBe("No WLED device answered at 10.0.0.9.")
})

// Fails if the probe result is not shown, the add posts something other than the typed string, the page does not go home, or the toast is missing.
it("adds a probed device and goes home", async () => {
  setRoutes((method, path) => {
    if (method === "POST" && path === "/api/devices/probe") return { status: 200, body: { ...factory, host: "wled-778899.local" } }
    if (method === "POST" && path === "/api/devices") return { status: 201, body: { id: "d9", name: "WLED", host: "wled-778899.local", port: 18085, lastIp: null, mac: factory.mac, online: true, lastSeen: null, pinLocked: false } }
    return route([])(method, path)
  })
  await renderAt("/add")
  fireEvent.change(host(), { target: { value: "  wled-778899.local:18085 " } })
  fireEvent.submit(host().form!)
  await flush()
  expect(posts("/api/devices/probe")[0]!.body).toEqual({ host: "wled-778899.local:18085" })
  expect(screen.getByText("Still has its factory name. You can rename it after adding.")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Add this device WLED" }))
  await flush()
  expect(posts("/api/devices")[0]!.body).toEqual({ host: "wled-778899.local:18085" })
  expect(screen.getByRole("heading", { name: "Devices" })).toBeTruthy()
  expect(screen.getByText("Added WLED")).toBeTruthy()
  expect(screen.getByText("Give it a name in Settings › Device.")).toBeTruthy()
})

// Fails if a listed device is added by something other than its host with the port.
it("adds a listed device at its port", async () => {
  await renderAt("/add")
  fireEvent.click(screen.getByRole("button", { name: "Add Garage" }))
  await flush()
  expect(posts("/api/devices")[0]!.body).toEqual({ host: "wled-garage.local:18083" })
})

// Fails if any Add button, in the list or on the probed card, is enabled while an add runs.
it("allows one add at a time", async () => {
  setRoutes((method, path) => (method === "POST" && path === "/api/devices/probe" ? { status: 200, body: factory } : route([garage])(method, path)))
  await renderAt("/add")
  fireEvent.change(host(), { target: { value: "wled-778899.local:18085" } })
  fireEvent.submit(host().form!)
  await flush()
  hold("POST /api/devices")
  fireEvent.click(screen.getByRole("button", { name: "Add Garage" }))
  await flush()
  expect((screen.getByRole("button", { name: "Add Garage" }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole("button", { name: "Add this device WLED" }) as HTMLButtonElement).disabled).toBe(true)
})

// Fails if a failed add leaves the page, or the toast drops the server's message.
it("keeps the page when the add fails", async () => {
  setRoutes((method, path) => {
    if (method === "POST" && path === "/api/devices") return { status: 409, body: { error: "already_added", message: "Garage is already in your devices." } }
    return route([garage])(method, path)
  })
  await renderAt("/add")
  fireEvent.click(screen.getByRole("button", { name: "Add Garage" }))
  await flush()
  expect(screen.getByText("Couldn't add that device")).toBeTruthy()
  expect(screen.getByText("Garage is already in your devices.")).toBeTruthy()
  expect(screen.getByRole("heading", { name: "Add a device" })).toBeTruthy()
})
