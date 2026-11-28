// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import type { ConfigPatch, WledConfig } from "../../../shared/apiTypes"
import { seeds } from "../../../test/fixtures/seeds"
import { stubResizeObserver } from "../../../test/renderTab"
import { calls, count, flush, hold, info, renderAt, stubServer, type Reply } from "../../../test/screenHarness"
import { startReconnect } from "@/store/slices/settings"

const PATH = "/devices/d1/settings/network"
const CONFIG = "/api/devices/d1/config"
const INFO = "/api/devices/d1/info"
const REBOOT = "/api/devices/d1/reboot"
const PENDING = "/api/devices/d1/pending-reboot"

/** The device's reply to a PATCH config: its config with the network patch applied. A new password becomes its length. */
const saved = (patch: ConfigPatch): Reply => {
  const cfg = seeds.backyard.cfg as WledConfig
  const ins = (patch.nw?.ins ?? cfg.nw.ins).map(({ psk, ...e }) => ({ ...e, pskl: psk === undefined ? e.pskl : psk.length }))
  return { status: 200, body: { ...cfg, id: { ...cfg.id, ...patch.id }, nw: { ins }, ap: { ...cfg.ap, ...patch.ap } } }
}

/** What `GET info` answers once the PATCH is in: each call takes the next reply, and the last one repeats. */
let afterSave: Reply[] = []
let patched = false
const DOWN: Reply = { status: 504, body: { error: "device_offline", message: "Backyard isn't responding." } }

beforeAll(stubResizeObserver)
beforeEach(() => {
  patched = false
  afterSave = [{ status: 200, body: info() }]
  stubServer((method, path, body) => {
    if (method === "PATCH" && path === CONFIG) {
      patched = true
      return saved(body as ConfigPatch)
    }
    if (method === "GET" && path === INFO && patched) return afterSave.length > 1 ? afterSave.shift() : afterSave[0]
    return undefined
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const field = (id: string) => document.getElementById(id) as HTMLInputElement
const type = async (el: HTMLElement, value: string) => {
  fireEvent.change(el, { target: { value } })
  await flush()
}
const click = async (el: HTMLElement) => {
  fireEvent.click(el)
  await flush()
}
const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
/** Flushes until the reconnect view shows: under load, the save's reply can take more than one flush. */
const reconnecting = async () => {
  for (let i = 0; i < 50 && !screen.queryByText(/^Reconnecting to /); i++) await flush()
}
/** The paragraph whose whole text is `text`, across its spans. */
const para = (text: string) => screen.getByText((_, el) => el?.tagName === "P" && el.textContent === text)
const patches = () => calls.filter((c) => c.method === "PATCH").map((c) => c.body as ConfigPatch)

/** Adds HomeNet-IoT as a second network and confirms the reconnect save. Returns the store. */
async function saveNewNetwork() {
  const store = await renderAt(PATH)
  await click(screen.getByRole("button", { name: "Add" }))
  await type(field("net1-ssid"), "HomeNet-IoT")
  await type(field("net1-psk"), "secret-pass")
  await click(screen.getByRole("button", { name: "Save & reconnect…" }))
  const dialog = screen.getByRole("dialog", { name: "Save and reconnect?" })
  await click(within(dialog).getByRole("button", { name: "Save & reconnect" }))
  await reconnecting()
  return store
}

// Fails if a hostname change saves without asking about the reboot, or Save & reboot does not reboot after the save.
it("saves a hostname change and reboots", async () => {
  // The reboot's poll runs on fake timers, so it ends with this test instead of reading the device during the next ones.
  vi.useFakeTimers()
  await renderAt(PATH)
  await type(field("mdns"), "porch")
  await click(screen.getByRole("button", { name: "Save" }))
  const dialog = screen.getByRole("dialog", { name: "These changes apply after a reboot" })
  expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull()
  await click(within(dialog).getByRole("button", { name: "Save & reboot" }))
  expect(patches()).toHaveLength(1)
  expect(patches()[0]!.id).toEqual({ mdns: "porch" })
  const order = calls.map((c) => `${c.method} ${c.path}`)
  expect(order.indexOf(`POST ${REBOOT}`)).toBeGreaterThan(order.indexOf(`PATCH ${CONFIG}`))
  expect(screen.queryByText("Network settings saved")).toBeNull()
})

// Fails if Save in the reboot dialog reboots, or does not say the settings were saved.
it("saves a hostname change for later", async () => {
  stubServer((method, path, body) => {
    if (method === "PATCH" && path === CONFIG) {
      patched = true
      return saved(body as ConfigPatch)
    }
    if (method === "GET" && path === PENDING && patched) return { status: 200, body: ["hostname"] }
    return undefined
  })
  await renderAt(PATH)
  await type(field("mdns"), "porch")
  await click(screen.getByRole("button", { name: "Save" }))
  const dialog = screen.getByRole("dialog", { name: "These changes apply after a reboot" })
  await click(within(dialog).getByRole("button", { name: "Save" }))
  expect(patches()).toHaveLength(1)
  expect(screen.getByText("Network settings saved")).toBeTruthy()
  expect(count("POST", REBOOT)).toBe(0)
  expect(screen.getByText("The new hostname takes effect after a reboot.")).toBeTruthy()
})

// Fails if a new network saves without the reconnect dialog, the dialog names the wrong access point or keeps the reboot line, the view does not follow the device to its new address, or the live region reads out the ticking timer or is replaced between phases.
it("saves a new network and reconnects", async () => {
  vi.useFakeTimers()
  afterSave = [DOWN, DOWN, { status: 200, body: info({ ip: "192.168.1.61" }) }]
  await renderAt(PATH)
  await click(screen.getByRole("button", { name: "Add" }))
  await type(field("net1-ssid"), "HomeNet-IoT")
  await type(field("net1-psk"), "secret-pass")
  await click(screen.getByRole("button", { name: "Save & reconnect…" }))
  const dialog = screen.getByRole("dialog", { name: "Save and reconnect?" })
  expect(within(dialog).getByText(/its own access point \(WLED-AP\) so you can fix it\.$/)).toBeTruthy()
  expect(within(dialog).queryByText(/takes effect after the next reboot/)).toBeNull()
  expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull()
  await click(within(dialog).getByRole("button", { name: "Save & reconnect" }))
  await reconnecting()
  expect(patches()).toHaveLength(1)
  expect(screen.getByText("0:00")).toBeTruthy()
  // The live region holds the phase's heading and sentence, not the timer that ticks every second.
  const live = screen.getByText("Reconnecting to HomeNet-IoT…").closest("[aria-live]")!
  expect(live.textContent).not.toContain("0:00")
  await wait(6000)
  expect(live.isConnected && live.textContent).toMatch(/^Back online at 192\.168\.1\.61/)
  expect(para("Back online at 192.168.1.61")).toBeTruthy()
  expect(screen.getByText("Its IP address changed from 192.168.1.42. Strand found it again by its MAC address, so nothing else needs updating.")).toBeTruthy()
  await click(screen.getByRole("button", { name: "Done" }))
  expect(screen.getByRole("heading", { level: 2, name: "Network" })).toBeTruthy()
  expect(screen.getByRole("group", { name: "Network 2" })).toBeTruthy()
})

// Fails if a device that restarts between two polls is not counted as back at the first answer after the restart (Review Focus 1).
it("counts a fast reboot as back", async () => {
  vi.useFakeTimers()
  afterSave = [{ status: 200, body: info({ uptime: 1 }) }]
  await saveNewNetwork()
  await wait(2000)
  expect(para("Back online at 192.168.1.42")).toBeTruthy()
  expect(screen.getByText("Backyard is connected with the new settings.")).toBeTruthy()
})

// Fails if an answer from before the restart (uptime from before the save, inside 6 s, the device never seen down) counts as back.
it("waits while the device still runs from before the save", async () => {
  vi.useFakeTimers()
  afterSave = [{ status: 200, body: info() }]
  await saveNewNetwork()
  await wait(4000)
  expect(count("GET", INFO)).toBeGreaterThanOrEqual(2)
  expect(screen.getByText("Reconnecting to HomeNet-IoT…")).toBeTruthy()
})

// Fails if the view does not give up after 45 seconds, does not name the access point, or Keep waiting does not start over.
it("gives up after 45 seconds and can keep waiting", async () => {
  vi.useFakeTimers()
  afterSave = [DOWN]
  await saveNewNetwork()
  await wait(44_000)
  expect(screen.getByText("Reconnecting to HomeNet-IoT…")).toBeTruthy()
  await wait(2000)
  expect(screen.getByText("Backyard hasn't come back.")).toBeTruthy()
  const steps = within(screen.getByText(/^Wait a minute\./).closest("ol")!).getAllByRole("listitem").map((li) => li.textContent)
  expect(steps[2]).toContain('"WLED-AP"')
  expect(steps[2]).toContain("http://4.3.2.1")
  await click(screen.getByRole("button", { name: "Keep waiting" }))
  expect(screen.getByText("Reconnecting to HomeNet-IoT…")).toBeTruthy()
  expect(screen.getByText("0:00")).toBeTruthy()
})

// Fails if the confirm dialog or the steps name the access point from before the save, which the device no longer opens once it restarts with the new config.
it("names the renamed access point when the device hasn't come back", async () => {
  vi.useFakeTimers()
  afterSave = [DOWN]
  await renderAt(PATH)
  await type(field("ap-ssid"), "Backyard-AP")
  await click(screen.getByRole("button", { name: "Save & reconnect…" }))
  const dialog = screen.getByRole("dialog", { name: "Save and reconnect?" })
  expect(within(dialog).getByText(/its own access point \(Backyard-AP\) so you can fix it\.$/)).toBeTruthy()
  await click(within(dialog).getByRole("button", { name: "Save & reconnect" }))
  await reconnecting()
  await wait(46_000)
  const steps = within(screen.getByText(/^Wait a minute\./).closest("ol")!).getAllByRole("listitem").map((li) => li.textContent)
  expect(steps[2]).toContain('"Backyard-AP"')
})

// Fails if a poll keeps reading a device after its reconnect was replaced (here by another device's), so two polls run at once.
it("stops polling a reconnect that another one replaced", async () => {
  vi.useFakeTimers()
  afterSave = [DOWN]
  const store = await saveNewNetwork()
  // Between two polls, so no request of this reconnect is in flight.
  await wait(5000)
  store.dispatch(startReconnect({ deviceId: "d2", target: "HomeNet", oldIp: "", apName: "WLED-AP" }))
  await flush()
  const before = count("GET", INFO)
  await wait(10_000)
  expect(count("GET", INFO)).toBe(before)
})

// Fails if the 45 s limit is checked only before a request, so an answer that fails after it adds another 2 s wait.
it("gives up as soon as a late answer fails after 45 seconds", async () => {
  vi.useFakeTimers()
  afterSave = [DOWN]
  await saveNewNetwork()
  await wait(43_000)
  const release = hold(`GET ${INFO}`)
  await wait(3000)
  expect(screen.getByText("Reconnecting to HomeNet-IoT…")).toBeTruthy()
  release()
  await flush()
  expect(screen.getByText("Backyard hasn't come back.")).toBeTruthy()
})
