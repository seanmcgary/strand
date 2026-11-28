// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ConfigPatch, Device, WledConfig } from "../../../shared/apiTypes"
import { seeds } from "../../../test/fixtures/seeds"
import { backyard, calls, count, flush, renderAt, setDevices, stubServer, type Reply } from "../../../test/screenHarness"

const PATH = "/devices/d1/settings/sync"
const CONFIG = "/api/devices/d1/config"
const frontRoof: Device = { ...backyard, id: "d2", name: "Front Roof", host: "wled-front-roof.local", mac: "aabbccddee02" }
const deskLamp: Device = { ...backyard, id: "d3", name: "Desk Lamp", host: "wled-desk-lamp.local", mac: "aabbccddee03", online: false }

/** The device's reply to a PATCH config: Backyard's config with the sync patch applied. */
const saved = (patch: ConfigPatch): Reply => {
  const cfg = seeds.backyard.cfg
  const sync = patch.if!.sync!
  return { status: 200, body: { ...cfg, if: { sync: { send: { ...cfg.if.sync.send, ...sync.send }, recv: { ...cfg.if.sync.recv, ...sync.recv } } } } as WledConfig }
}

/** Front Roof's config read fails while this is set. */
let frontRoofFails = false

beforeEach(() => {
  frontRoofFails = false
  stubServer((method, path, body) => {
    if (method === "PATCH" && path === CONFIG) return saved(body as ConfigPatch)
    if (method === "GET" && path === "/api/devices/d2/config") {
      return frontRoofFails ? { status: 502, body: { error: "bad_response", message: "Front Roof sent a reply Strand can't read." } } : { status: 200, body: seeds.frontRoof.cfg }
    }
    if (method === "GET" && path === "/api/devices/d3/config") return { status: 200, body: seeds.deskLamp.cfg }
    if (method === "GET" && path === "/api/devices/d4/config") return { status: 200, body: seeds.frontRoof.cfg }
    return undefined
  })
  setDevices([backyard, frontRoof, deskLamp])
})
afterEach(() => {
  vi.useRealTimers()
  cleanup()
  vi.unstubAllGlobals()
})

const click = async (el: HTMLElement) => {
  fireEvent.click(el)
  await flush()
}
const chips = (label: string) => screen.getByRole("group", { name: label })
const preview = () => screen.getByRole("heading", { level: 3, name: "Devices in sync" }).closest("section")!
const saveButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save" })
const rows = () => within(preview()).getAllByRole("listitem").map((li) => li.textContent)
const refreshList = async () => {
  await act(async () => {
    vi.advanceTimersByTime(15_000)
  })
  await flush()
}
const patches = () => calls.filter((c) => c.method === "PATCH" && c.path === CONFIG)

// Fails if the preview reads the wrong side of another device's groups, reads an offline device's config, or reads a loaded one again when Sync opens again.
it("shows who follows whom", async () => {
  await renderAt(PATH)
  expect(screen.getByRole("heading", { level: 2, name: "Sync" })).toBeTruthy()
  const items = within(preview()).getAllByRole("listitem").map((li) => li.textContent)
  expect(items).toEqual(["Front Roof · follows Backyard (group 1)", "Desk Lamp · offline, can't check"])
  await click(screen.getByRole("link", { name: "Settings" }))
  await click(screen.getByRole("link", { name: /^Sync/ }))
  expect(within(preview()).getAllByRole("listitem")).toHaveLength(2)
  expect(count("GET", "/api/devices/d2/config")).toBe(1)
  expect(count("GET", "/api/devices/d3/config")).toBe(0)
})

// Fails if a device that comes online while Sync is open is not read, or is read again on each list refresh.
it("reads a device that comes online while Sync is open", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  setDevices([backyard, frontRoof, deskLamp, { ...frontRoof, id: "d4", name: "Garage", online: false }])
  await renderAt(PATH)
  expect(rows()).toContain("Garage · offline, can't check")
  setDevices([backyard, frontRoof, deskLamp, { ...frontRoof, id: "d4", name: "Garage" }])
  await refreshList()
  await refreshList()
  expect(count("GET", "/api/devices")).toBe(3)
  expect(count("GET", "/api/devices/d4/config")).toBe(1)
  expect(rows()).toContain("Garage · follows Backyard (group 1)")
  expect(count("GET", "/api/devices/d2/config")).toBe(1)
})

// Fails if a failed read leaves the row on "checking…" or calls an online device offline, is retried while Sync stays open, or is not retried when Sync opens again.
it("shows a failed read as can't check, and reads it again on reopen", async () => {
  frontRoofFails = true
  await renderAt(PATH)
  expect(rows()).toEqual(["Front Roof · can't check", "Desk Lamp · offline, can't check"])
  await click(within(chips("Listen to groups")).getByRole("button", { name: "Group 3" }))
  expect(count("GET", "/api/devices/d2/config")).toBe(1)
  frontRoofFails = false
  await click(screen.getByRole("button", { name: "Discard" }))
  await click(screen.getByRole("link", { name: "Settings" }))
  await click(screen.getByRole("link", { name: /^Sync/ }))
  expect(count("GET", "/api/devices/d2/config")).toBe(2)
  expect(rows()[0]).toBe("Front Roof · follows Backyard (group 1)")
})

// Fails if the preview reads this device's saved groups rather than the draft, or shows the empty text beside an offline row.
it("updates the preview from the unsaved draft", async () => {
  await renderAt(PATH)
  const send = chips("Send to groups")
  await click(within(send).getByRole("button", { name: "Group 1" }))
  await click(within(send).getByRole("button", { name: "Group 2" }))
  expect(within(send).getByRole("button", { name: "Group 1" }).getAttribute("aria-pressed")).toBe("false")
  expect(within(send).getByRole("button", { name: "Group 2" }).getAttribute("aria-pressed")).toBe("true")
  expect(within(preview()).queryByText(/Front Roof/)).toBeNull()
  expect(within(preview()).getByText(/Desk Lamp/)).toBeTruthy()
  expect(within(preview()).queryByText(/No other devices in Strand/)).toBeNull()
})

// Fails if a save with no send group or no receive group is allowed, or the error is not tied to its group.
it("requires a group", async () => {
  await renderAt(PATH)
  await click(within(chips("Send to groups")).getByRole("button", { name: "Group 1" }))
  const sendMsg = screen.getByRole("alert")
  expect(sendMsg.textContent).toBe("Pick at least one group to send to.")
  expect(chips("Send to groups").getAttribute("aria-describedby")).toBe(sendMsg.id)
  expect(screen.getByText("Fix 1 field to save.")).toBeTruthy()
  expect(saveButton().disabled).toBe(true)
  await click(within(chips("Send to groups")).getByRole("button", { name: "Group 1" }))
  await click(within(chips("Listen to groups")).getByRole("button", { name: "Group 1" }))
  expect(screen.getByRole("alert").textContent).toBe("Pick at least one group, or turn receiving off.")
  expect(saveButton().disabled).toBe(true)
})

// Fails if turning receiving off does not send group 0, touches the send settings, or forgets the groups it listened to.
it("saves receive off as group 0", async () => {
  await renderAt(PATH)
  await click(screen.getByRole("switch", { name: "Receive changes from other devices" }))
  expect(screen.queryByRole("group", { name: "Listen to groups" })).toBeNull()
  await click(saveButton())
  expect(patches()).toHaveLength(1)
  const sync = (patches()[0]!.body as ConfigPatch).if!.sync!
  expect(sync.recv!.grp).toBe(0)
  expect(sync.send).toEqual(seeds.backyard.cfg.if.sync.send)
  expect(screen.getByText("Sync settings saved")).toBeTruthy()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
  await click(screen.getByRole("switch", { name: "Receive changes from other devices" }))
  expect(within(chips("Listen to groups")).getByRole("button", { name: "Group 1" }).getAttribute("aria-pressed")).toBe("true")
})

// Fails if an Apply checkbox does not change the draft or its field in the saved patch.
it("toggles what it applies", async () => {
  await renderAt(PATH)
  const effects = screen.getByRole("checkbox", { name: "Effects" })
  expect(effects.getAttribute("aria-checked")).toBe("false")
  await click(effects)
  expect(screen.getByRole("checkbox", { name: "Effects" }).getAttribute("aria-checked")).toBe("true")
  await click(saveButton())
  expect((patches()[0]!.body as ConfigPatch).if!.sync!.recv!.fx).toBe(true)
})
