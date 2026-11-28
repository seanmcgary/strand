// @vitest-environment jsdom
import "@/lib/reactCompat"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { seeds, type Seed } from "../test/fixtures/seeds"
import { flush } from "../test/screenHarness"
import { bootSeam, seamPath, startSeamFake } from "../test/seamApp"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("seam", () => {
  const click = async (el: HTMLElement) => {
    fireEvent.click(el)
    await flush()
  }
  const type = async (el: HTMLElement, value: string) => {
    fireEvent.change(el, { target: { value } })
    await flush()
  }
  /** Waits up to `ms` for `fn` to pass: each step crosses the server and the fake over HTTP. */
  const settle = (fn: () => void, ms = 3000) => waitFor(fn, { timeout: ms })
  const field = (id: string) => document.getElementById(id) as HTMLInputElement
  const card = (name: string) => screen.getByRole("link", { name }).closest("article") as HTMLElement
  const save = () => screen.getByRole("button", { name: "Save" })
  const section = async (name: string, heading: string) => {
    await click(within(screen.getByRole("navigation", { name: "Settings sections" })).getByRole("link", { name: new RegExp(`^${name}`) }))
    await screen.findByRole("heading", { level: 2, name: heading }, { timeout: 3000 })
  }

  /** Adds the device at `127.0.0.1:<port>` from the Add page, and waits for its card on the Devices page. */
  async function addByAddress(port: number, seed: Seed) {
    const name = seed.info.name
    fireEvent.change(screen.getByLabelText("Hostname or IP"), { target: { value: `127.0.0.1:${port}` } })
    await click(screen.getByRole("button", { name: "Check" }))
    const add = await screen.findByRole("button", { name: `Add this device ${name}` }, { timeout: 3000 })
    expect(add.closest("div")!.textContent).toContain(`WLED ${seed.info.ver}`)
    await click(add)
    await settle(() => expect(seamPath()).toBe("/"))
    await screen.findByText(`Added ${name}`)
    await settle(() => expect(within(card(name)).getByText("Online")).toBeTruthy())
  }

  /** Opens the device's page from its card, then its Settings tab. */
  async function openSettings(name: string) {
    await click(within(card(name)).getByRole("link", { name }))
    await screen.findByRole("heading", { level: 1, name })
    await click(screen.getByRole("tab", { name: "Settings" }))
    expect(screen.getByRole("navigation", { name: "Settings sections" })).toBeTruthy()
    await screen.findByRole("heading", { level: 2, name: "Device" }, { timeout: 3000 })
  }

  // Fails if a seam between the Add page, the Devices page, the settings sections, the reboot and reconnect watches, the PIN retry, the server's routes and the device's config breaks.
  it("adds a device, opens it, and saves each settings section against the server and a fake", async () => {
    const { fake, renderAt } = await bootSeam({ save: false })
    const roof = await startSeamFake(seeds.frontRoof, { pin: "1234" })
    renderAt("/add")

    await addByAddress(fake.port, seeds.backyard)
    await openSettings("Backyard")

    // Device
    await type(screen.getByLabelText("Device name"), "Patio")
    await click(save())
    await screen.findByText("Device settings saved")
    expect((fake.cfg.id as { name: string }).name).toBe("Patio")

    // LED Hardware
    type Out = { start: number; len: number }
    const outs = () => (fake.cfg.hw as { led: { ins: Out[] } }).led.ins
    await section("LED Hardware", "LED Hardware")
    const outputs = await screen.findByRole("list", { name: "Outputs" }, { timeout: 3000 })
    await click(within(within(outputs).getAllByRole("listitem")[0]!).getAllByRole("button")[0]!)
    await type(screen.getByLabelText("LED count"), "100")
    await click(save())
    await click(screen.getByRole("button", { name: "Save outputs" }))
    await screen.findByText("LED hardware saved")
    expect(outs()[0]!.len).toBe(100)
    expect(outs()[1]!.start).toBe(100)

    // Sync
    await section("Sync", "Sync")
    await click(screen.getByRole("switch", { name: "Receive changes from other devices" }))
    await click(save())
    await screen.findByText("Sync settings saved")
    expect((fake.cfg.if as { sync: { recv: { grp: number } } }).sync.recv.grp).toBe(0)

    // Network, with a reboot
    await section("Network", "Network")
    await type(field("mdns"), "patio")
    await click(save())
    await click(within(screen.getByRole("dialog", { name: "These changes apply after a reboot" })).getByRole("button", { name: "Save & reboot" }))
    await settle(() => expect(fake.requests.some((r) => r.method === "POST" && r.path === "/json/state" && (r.body as { rb?: boolean })?.rb === true)).toBe(true))
    await screen.findByText("Rebooting…")
    await screen.findByText("Patio is back online", {}, { timeout: 10_000 })

    // Network, with a reconnect
    await click(screen.getByRole("button", { name: "Add" }))
    await type(field("net1-ssid"), "HomeNet-IoT")
    await type(field("net1-psk"), "secret-pass")
    await click(screen.getByRole("button", { name: "Save & reconnect…" }))
    await click(within(screen.getByRole("dialog", { name: "Save and reconnect?" })).getByRole("button", { name: "Save & reconnect" }))
    await screen.findByText("Reconnecting to HomeNet-IoT…", {}, { timeout: 3000 })
    // The fake restarts without going down, so the device counts as back by its uptime.
    await screen.findByText((_, el) => el?.tagName === "P" && el.textContent === "Back online at 192.168.1.42", {}, { timeout: 10_000 })
    expect(screen.getByText("Patio is connected with the new settings.")).toBeTruthy()
    expect((fake.cfg.nw as { ins: unknown[] }).ins).toHaveLength(2)
    await click(screen.getByRole("button", { name: "Done" }))

    // PIN
    await click(screen.getByRole("link", { name: "Strand" }))
    await click(await screen.findByRole("link", { name: "Add device" }))
    await screen.findByRole("heading", { name: "Add a device" })
    await addByAddress(roof.port, seeds.frontRoof)
    await openSettings("Front Roof")
    await type(screen.getByLabelText("Device name"), "Roof")
    await click(save())
    const pin = await screen.findByRole("dialog", { name: "Enter the settings PIN" }, { timeout: 3000 })
    await type(within(pin).getByLabelText("PIN"), "1234")
    await screen.findByText("Device settings saved", {}, { timeout: 3000 })
    expect((roof.cfg.id as { name: string }).name).toBe("Roof")
  }, 30_000)
})
