// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { SECTIONS } from "@/settings/sections"
import { backyard, count, flush, hold, renderAt, setDevices, setRoutes, stubServer } from "../../../test/screenHarness"

beforeEach(() => stubServer())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const wide = () => vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
const sections = () => within(screen.getByRole("navigation", { name: "Settings sections" }))
const CONFIG = "/api/devices/d1/config"

// Fails if the phone layout shows a section next to the list, drops a row or its summary, or the section route has no back link.
it("shows the list alone on a phone, and a section with a back link", async () => {
  await renderAt("/devices/d1/settings")
  const rows = sections().getAllByRole("listitem")
  const summaries = [
    "Backyard · turns on at boot to 50%",
    "2 outputs · 300 LEDs · 5.0 A limit",
    "HomeNet · 192.168.1.42 · wled-backyard.local",
    "Sending to group 1 · receiving from group 1",
    "WLED 0.16.0 · ESP32 · up 4 d 12 h",
    "Open the WLED settings for everything else",
  ]
  expect(rows).toHaveLength(SECTIONS.length)
  SECTIONS.forEach((s, i) => {
    expect(within(rows[i]!).getByText(s.title)).toBeTruthy()
    expect(within(rows[i]!).getByText(summaries[i]!)).toBeTruthy()
  })
  expect(screen.queryByRole("heading", { level: 2 })).toBeNull()
  expect(screen.queryByLabelText("Loading")).toBeNull()
  cleanup()
  await renderAt("/devices/d1/settings/system")
  expect(screen.queryByRole("navigation", { name: "Settings sections" })).toBeNull()
  expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/devices/d1/settings")
  expect(screen.getByRole("heading", { level: 2, name: "System" })).toBeTruthy()
})

// Fails if the wide layout drops the list or does not open the Device section when no section is in the path.
it("shows the list and the Device section side by side when wide", async () => {
  wide()
  await renderAt("/devices/d1/settings")
  expect(sections().getByRole("link", { name: /^Device/ }).getAttribute("aria-current")).toBe("page")
  expect(sections().getByRole("link", { name: /^Sync/ }).getAttribute("aria-current")).toBeNull()
  expect(screen.getByRole("heading", { level: 2, name: "Device" })).toBeTruthy()
})

// Fails if the screen does not follow a change of the 900 px media query from phone to wide.
it("switches to the split view when the window widens", async () => {
  let onChange: ((e: { matches: boolean }) => void) | undefined
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => (onChange = fn),
    removeEventListener: () => {},
  }))
  await renderAt("/devices/d1/settings/advanced")
  expect(screen.queryByRole("navigation", { name: "Settings sections" })).toBeNull()
  act(() => onChange!({ matches: true }))
  await flush()
  expect(sections().getByRole("link", { name: /^Advanced/ }).getAttribute("aria-current")).toBe("page")
  expect(screen.getByRole("heading", { level: 2, name: "Advanced" })).toBeTruthy()
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull()
})

// Fails if a section id that is not in SECTIONS renders anything but the not-found card.
it("names an unknown section", async () => {
  await renderAt("/devices/d1/settings/wifi")
  expect(screen.getByText('There\'s no settings section called "wifi".')).toBeTruthy()
  expect(screen.getByRole("link", { name: "Back to settings" }).getAttribute("href")).toBe("/devices/d1/settings")
})

// Fails if an offline device's rows stay links, or Device (which keeps Remove) or Advanced is disabled with them.
it("disables every section but Device and Advanced while offline", async () => {
  setDevices([{ ...backyard, online: false }])
  await renderAt("/devices/d1/settings")
  expect(sections().getAllByText("Unavailable while offline")).toHaveLength(4)
  expect(sections().getAllByRole("link").map((a) => a.textContent)).toEqual([
    "DeviceOffline. You can still remove it from Strand.",
    "AdvancedOpen the WLED settings for everything else",
  ])
  expect(count("GET", CONFIG)).toBe(0)
})

// Fails if opening or changing a section does not read the config again.
it("loads the config when a section opens", async () => {
  wide()
  await renderAt("/devices/d1/settings/device")
  expect(count("GET", CONFIG)).toBe(1)
  fireEvent.click(sections().getByRole("link", { name: /^Sync/ }))
  await flush()
  expect(count("GET", CONFIG)).toBe(2)
})

// Fails if a config load error other than device_offline leaves the skeleton, or Try again does not load it again.
it("shows a skeleton, then an error card with Try again", async () => {
  const release = hold(`GET ${CONFIG}`)
  setRoutes((method, path) =>
    method === "GET" && path === CONFIG
      ? { status: 502, body: { error: "device_error", message: "Backyard runs a firmware version that this app does not support." } }
      : undefined,
  )
  await renderAt("/devices/d1/settings/device")
  expect(screen.getByLabelText("Loading")).toBeTruthy()
  release()
  await flush()
  expect(screen.getByText("Couldn't load the settings")).toBeTruthy()
  expect(screen.getByText("Backyard runs a firmware version that this app does not support.")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await flush()
  expect(count("GET", CONFIG)).toBe(2)
})

// Fails if the device list is not read again every 15 s on a settings path, or the config is not read when the device comes back.
it("reads the config again when the device comes back online", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  setDevices([{ ...backyard, online: false }])
  await renderAt("/devices/d1/settings/device")
  expect(screen.getByText("Settings are unavailable while the device is offline")).toBeTruthy()
  expect(count("GET", CONFIG)).toBe(0)
  setDevices([backyard])
  await act(async () => {
    vi.advanceTimersByTime(15_000)
  })
  await flush()
  expect(count("GET", "/api/devices")).toBe(2)
  expect(count("GET", CONFIG)).toBe(1)
})

// Fails if the Advanced section loses its link to the device's own settings page.
it("opens the Advanced link", async () => {
  await renderAt("/devices/d1/settings/advanced")
  const link = screen.getByRole("link", { name: "Open WLED Advanced UI" })
  expect(link.getAttribute("href")).toBe("http://wled-backyard.local/settings")
  expect(link.getAttribute("target")).toBe("_blank")
})

const nameInput = () => screen.getByLabelText<HTMLInputElement>("Device name")
const leaveDialog = () => screen.queryByRole("dialog", { name: "Leave without saving?" })
async function editName(path: string) {
  await renderAt(path)
  fireEvent.change(nameInput(), { target: { value: "Edited" } })
  await flush()
}

// Fails if an in-app link leaves a section with unsaved changes without asking, or Keep editing does not keep the path and the draft.
it("asks before a link leaves unsaved changes", async () => {
  wide()
  await editName("/devices/d1/settings/device")
  fireEvent.click(screen.getByRole("link", { name: "Devices" }))
  await flush()
  expect(leaveDialog()).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Keep editing" }))
  await flush()
  expect(leaveDialog()).toBeNull()
  expect(screen.getByRole("heading", { level: 2, name: "Device" })).toBeTruthy()
  expect(nameInput().value).toBe("Edited")
  fireEvent.click(screen.getByRole("link", { name: "Devices" }))
  await flush()
  fireEvent.click(screen.getByRole("button", { name: "Discard changes" }))
  await flush()
  expect(screen.getByRole("heading", { level: 1, name: "Devices" })).toBeTruthy()
})

// Fails if the guard asks before a link to a path that shows the same form, whose draft survives the move.
it("does not ask before a link that keeps the form", async () => {
  wide()
  await editName("/devices/d1/settings")
  fireEvent.click(sections().getByRole("link", { name: /^Device/ }))
  await flush()
  expect(leaveDialog()).toBeNull()
  expect(sections().getByRole("link", { name: /^Device/ }).getAttribute("aria-current")).toBe("page")
  expect(nameInput().value).toBe("Edited")
})

// Fails if a tab key or tab click leaves unsaved changes without asking, focus is lost, or Discard does not go where the user was going.
it("asks before a tab leaves unsaved changes", async () => {
  wide()
  await editName("/devices/d1/settings/device")
  const settingsTab = screen.getByRole("tab", { name: "Settings" })
  settingsTab.focus()
  fireEvent.keyDown(settingsTab, { key: "ArrowLeft" })
  await flush()
  expect(leaveDialog()).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Keep editing" }))
  await flush()
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Settings" })))
  fireEvent.click(screen.getByRole("tab", { name: "Presets" }))
  await flush()
  fireEvent.click(screen.getByRole("button", { name: "Discard changes" }))
  await flush()
  expect(screen.getByRole("tab", { name: "Presets" }).getAttribute("aria-selected")).toBe("true")
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Presets" })))
  fireEvent.click(screen.getByRole("tab", { name: "Settings" }))
  await flush()
  expect(leaveDialog()).toBeNull()
  expect(nameInput().value).toBe("Backyard")
})

// Fails if a dirty section's Save bar says the device is offline while it is rebooting.
it("blocks a save while the device reboots, saying why", async () => {
  setRoutes((method, path) => (method === "GET" && path === "/api/devices/d1/pending-reboot" ? { status: 200, body: ["hostname"] } : undefined))
  await editName("/devices/d1/settings/device")
  vi.useFakeTimers({ toFake: ["setTimeout"] })
  fireEvent.click(screen.getByRole("button", { name: "Reboot now" }))
  fireEvent.click(screen.getByRole("button", { name: "Reboot" }))
  await flush()
  expect(nameInput().value).toBe("Edited")
  expect(screen.getByText("Wait for the device to finish restarting.")).toBeTruthy()
  expect(screen.queryByText("The device is offline.")).toBeNull()
})

// Fails if the device dropping offline mid-edit hides or resets the draft, or its coming back resets it.
it("keeps the draft while the device is offline", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  await editName("/devices/d1/settings/device")
  setDevices([{ ...backyard, online: false }])
  await act(async () => {
    vi.advanceTimersByTime(15_000)
  })
  await flush()
  expect(screen.getByRole("group").hasAttribute("disabled")).toBe(true)
  expect(nameInput().value).toBe("Edited")
  expect(screen.getByText("The device is offline.")).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Remove device" }).disabled).toBe(false)
  setDevices([backyard])
  await act(async () => {
    vi.advanceTimersByTime(15_000)
  })
  await flush()
  expect(count("GET", CONFIG)).toBe(2)
  expect(screen.getByRole("group").hasAttribute("disabled")).toBe(false)
  expect(nameInput().value).toBe("Edited")
})

// Fails if narrowing the window on /settings hides the Device draft behind the section list.
it("keeps unsaved changes on screen when the window narrows", async () => {
  let onChange: ((e: { matches: boolean }) => void) | undefined
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => (onChange = fn),
    removeEventListener: () => {},
  }))
  await editName("/devices/d1/settings")
  act(() => onChange!({ matches: false }))
  await flush()
  expect(screen.queryByRole("navigation", { name: "Settings sections" })).toBeNull()
  expect(nameInput().value).toBe("Edited")
  expect(screen.getByText("Unsaved changes")).toBeTruthy()
  expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/devices/d1/settings")
})

// Fails if narrowing the window on /settings keeps a clean Device form open behind the section list.
it("closes a clean form when the window narrows", async () => {
  let onChange: ((e: { matches: boolean }) => void) | undefined
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => (onChange = fn),
    removeEventListener: () => {},
  }))
  const store = await renderAt("/devices/d1/settings")
  expect(store.getState().settings.form).not.toBeNull()
  act(() => onChange!({ matches: false }))
  await flush()
  expect(sections().getAllByRole("listitem")).toHaveLength(SECTIONS.length)
  expect(store.getState().settings.form).toBeNull()
})
