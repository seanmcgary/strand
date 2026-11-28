// @vitest-environment jsdom
import "@/lib/reactCompat"
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { seeds } from "../../../test/fixtures/seeds"
import { stubResizeObserver } from "../../../test/renderTab"
import { flush, hold, renderAt, setRoutes, stubServer, type Route } from "../../../test/screenHarness"

const PATH = "/devices/d1/settings/network"
const SCAN = "/api/devices/d1/networks/scan"

const scanReplies: Route = (method, path) => (method === "POST" && path === SCAN ? { status: 200, body: { networks: seeds.backyard.networks } } : undefined)

beforeAll(stubResizeObserver)
beforeEach(() => {
  stubServer(scanReplies)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The bordered box of one Wi-Fi entry, by its label ("Network" or "Network <n>"). */
const entry = (label: string) => screen.getByRole("group", { name: label })
const type = async (el: HTMLElement, value: string) => {
  fireEvent.change(el, { target: { value } })
  await flush()
}
const click = async (el: HTMLElement) => {
  fireEvent.click(el)
  await flush()
}
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const alertFor = (id: string) => document.getElementById(`${id}-msg`)?.textContent ?? null

// Fails if a value of the Current connection card reads from the wrong field of the info.
it("shows the current connection", async () => {
  await renderAt(PATH)
  expect(screen.getByRole("heading", { level: 2, name: "Network" })).toBeTruthy()
  const card = screen.getByRole("heading", { level: 3, name: "Current connection" }).closest("section")!
  for (const text of ["192.168.1.42", "HomeNet", "-52 dBm · Good", "2.4 GHz · channel 6"]) expect(within(card).getByText(text)).toBeTruthy()
  expect(within(card).getByRole("img", { name: "Signal strength 96%" })).toBeTruthy()
  expect(within(card).queryByText("Access point active")).toBeNull()
})

// Fails if a saved network gets a Remove button (the device can't drop it), a new one lacks one, or adding a network is not a reconnect save.
it("adds a network that can be removed, and keeps a saved one", async () => {
  await renderAt(PATH)
  expect(within(entry("Network")).queryByRole("button", { name: "Remove" })).toBeNull()
  await click(screen.getByRole("button", { name: "Add" }))
  expect(within(entry("Network 1")).queryByRole("button", { name: "Remove" })).toBeNull()
  expect(within(entry("Network 2")).getByRole("button", { name: "Remove" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Save & reconnect…" })).toBeTruthy()
  await click(screen.getByRole("button", { name: "Add" }))
  const add = screen.getByRole("button", { name: "Add" })
  expect(add.getAttribute("aria-disabled")).toBe("true")
  expect(add.getAttribute("aria-describedby")).toBeTruthy()
  expect(document.getElementById(add.getAttribute("aria-describedby")!)!.textContent).toBe("This device keeps up to three Wi-Fi networks.")
  await click(add)
  expect(screen.queryByText("Network 4")).toBeNull()
  await click(within(entry("Network 3")).getByRole("button", { name: "Remove" }))
  expect(screen.queryByText("Network 3")).toBeNull()
})

// Fails if removing a network passes its shown password on to the network that moves up into its place.
it("keeps another network's password hidden after a remove", async () => {
  await renderAt(PATH)
  await click(screen.getByRole("button", { name: "Add" }))
  await click(screen.getByRole("button", { name: "Add" }))
  await type(field("net2-psk"), "third-password")
  await click(within(entry("Network 2")).getByRole("button", { name: "Show password" }))
  expect(field("net1-psk").type).toBe("text")
  await click(within(entry("Network 2")).getByRole("button", { name: "Remove" }))
  expect(field("net1-psk").value).toBe("third-password")
  expect(field("net1-psk").type).toBe("password")
})

// Fails if a saved password can be cleared, which the device can't do, or Keep saved password does not undo Change.
it("blocks clearing a saved password", async () => {
  await renderAt(PATH)
  await click(within(entry("Network")).getByRole("button", { name: "Change" }))
  expect(document.activeElement).toBe(field("net0-psk"))
  expect(alertFor("net0-psk")).toBe("Enter a new password, or keep the saved one.")
  expect(field("net0-psk").getAttribute("aria-invalid")).toBe("true")
  expect(screen.getByText("Fix 1 field to save.")).toBeTruthy()
  await click(screen.getByRole("button", { name: "Keep saved password" }))
  expect(within(entry("Network")).getByText("Password saved")).toBeTruthy()
  expect(screen.queryByRole("alert")).toBeNull()
  expect(screen.queryByText("Unsaved changes")).toBeNull()
})

// Fails if a network name, a password length or a static address is not checked, or Static does not start from the device's address.
it("checks names, passwords and static addresses", async () => {
  await renderAt(PATH)
  await type(screen.getByLabelText("Network name"), "")
  expect(alertFor("net0-ssid")).toBe("Enter the network name.")
  await type(screen.getByLabelText("Network name"), "HomeNet")
  await click(within(entry("Network")).getByRole("button", { name: "Change" }))
  await type(field("net0-psk"), "abc")
  expect(alertFor("net0-psk")).toBe("Wi-Fi passwords are 8 to 63 characters.")
  await click(screen.getByRole("button", { name: "Show password" }))
  expect(field("net0-psk").type).toBe("text")
  await click(screen.getByRole("button", { name: "Keep saved password" }))
  const mode = within(entry("Network")).getByRole("group", { name: "IP address" })
  expect(within(mode).getByRole("button", { name: "Automatic (DHCP)" }).getAttribute("aria-pressed")).toBe("true")
  await click(within(mode).getByRole("button", { name: "Static" }))
  expect(within(mode).getByRole("button", { name: "Static" }).getAttribute("aria-pressed")).toBe("true")
  expect(screen.getByLabelText<HTMLInputElement>("Address").value).toBe("192.168.1.42")
  expect(screen.getByLabelText<HTMLInputElement>("Gateway").value).toBe("192.168.1.1")
  expect(screen.getByLabelText<HTMLInputElement>("Subnet mask").value).toBe("255.255.255.0")
  expect(screen.queryByRole("alert")).toBeNull()
  await type(screen.getByLabelText("Gateway"), "10.0.0.1")
  expect(alertFor("net0-gw")).toBe("The gateway must be on the same subnet as the address.")
  expect(screen.getByLabelText("Gateway").getAttribute("aria-describedby")).toContain("net0-gw-msg")
})

// Fails if the hostname or the access point name is not checked, the empty-hostname warning is missing, or Never does not lock the AP select.
it("checks the hostname and the access point", async () => {
  await renderAt(PATH)
  const host = screen.getByLabelText<HTMLInputElement>("Hostname")
  expect(document.getElementById("mdns-desc")!.textContent).toBe("Reachable at http://wled-backyard.local")
  await type(host, "wled_x")
  expect(alertFor("mdns")).toBe("Use letters, digits and hyphens only.")
  await type(host, "")
  expect(alertFor("mdns")).toBeNull()
  expect(screen.getByText("Empty turns off mDNS. Strand may take longer to find this device after its IP address changes.")).toBeTruthy()
  await type(screen.getByLabelText("Name"), "")
  expect(alertFor("ap-ssid")).toBe("The access point needs a name.")
  await click(screen.getByRole("button", { name: "Advanced" }))
  await click(screen.getByRole("switch", { name: "Never open the access point" }))
  const behav = screen.getByLabelText<HTMLSelectElement>("Open access point")
  expect(behav.disabled).toBe(true)
  expect(behav.selectedOptions[0]!.textContent).toBe("Never")
  await click(screen.getByRole("switch", { name: "Never open the access point" }))
  expect(behav.disabled).toBe(false)
  expect(behav.selectedOptions[0]!.textContent).toBe("When not connected after boot")
})

// Fails if the scan dialog skips its scanning state, lists networks unsorted or lets a 5 GHz network be picked, or a pick does not fill the entry and focus its password.
it("scans and picks a network", async () => {
  await renderAt(PATH)
  await click(screen.getByRole("button", { name: "Add" }))
  const release = hold(`POST ${SCAN}`)
  await click(within(entry("Network 2")).getByRole("button", { name: "Scan for networks" }))
  const dialog = screen.getByRole("dialog", { name: "Choose a network" })
  expect(within(dialog).getByText("Scanning… this takes a few seconds.")).toBeTruthy()
  expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Scan again" }).disabled).toBe(true)
  release()
  await flush()
  expect(within(dialog).getByText("5 networks")).toBeTruthy()
  const rows = within(dialog).getAllByRole("listitem").map((li) => within(li).getByRole<HTMLButtonElement>("button"))
  const order = ["HomeNet", "HomeNet-IoT", "xfinitywifi", "Neighbor5G", "Cafe"]
  order.forEach((ssid, i) => expect(within(rows[i]!).getByText(ssid)).toBeTruthy())
  const fiveG = rows[3]!
  expect(fiveG.disabled).toBe(true)
  expect(within(fiveG).getByText("5 GHz · not supported by this chip")).toBeTruthy()
  expect(within(rows[1]!).getByText("Channel 11 · -55 dBm")).toBeTruthy()
  expect(within(rows[1]!).getByLabelText("Secured")).toBeTruthy()
  expect(within(rows[4]!).getByText("Open")).toBeTruthy()
  await click(rows[1]!)
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(within(entry("Network 2")).getByLabelText<HTMLInputElement>("Network name").value).toBe("HomeNet-IoT")
  await waitFor(() => expect(document.activeElement).toBe(field("net1-psk")))
  expect(alertFor("net1-psk")).toBe("Enter the password for HomeNet-IoT.")
})

// Fails if an open network can be picked for a network with a saved password (the device can't clear it), without saying why.
it("keeps open networks out of reach for a saved password", async () => {
  await renderAt(PATH)
  await click(within(entry("Network")).getByRole("button", { name: "Scan for networks" }))
  const dialog = screen.getByRole("dialog", { name: "Choose a network" })
  const cafe = within(dialog).getByText("Cafe").closest("button")!
  expect(cafe.getAttribute("aria-disabled")).toBe("true")
  expect(document.getElementById(cafe.getAttribute("aria-describedby")!)!.textContent).toBe("To join an open network, add it as a new network.")
  await click(cafe)
  expect(screen.getByRole("dialog", { name: "Choose a network" })).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>("Network name").value).toBe("HomeNet")
})

// Fails if a saved network moved to another secured network by a scan pick gets the generic saved-password message instead of one naming the new network.
it("asks for the password of a network picked for a saved entry", async () => {
  await renderAt(PATH)
  await click(within(entry("Network")).getByRole("button", { name: "Scan for networks" }))
  await click(within(screen.getByRole("dialog", { name: "Choose a network" })).getByText("HomeNet-IoT").closest("button")!)
  await waitFor(() => expect(document.activeElement).toBe(field("net0-psk")))
  expect(alertFor("net0-psk")).toBe("Enter the password for HomeNet-IoT.")
  await type(screen.getByLabelText("Network name"), "HomeNet")
  expect(alertFor("net0-psk")).toBe("Enter a new password, or keep the saved one.")
})

// Fails if a scan answered after its dialog closed reopens the dialog, or fills a newer scan's dialog with the old result.
it("drops a scan result that arrives after its dialog closed", async () => {
  await renderAt(PATH)
  const scanButton = () => screen.getByRole("button", { name: "Scan for networks" })
  const releaseFirst = hold(`POST ${SCAN}`)
  await click(scanButton())
  await click(screen.getByRole("button", { name: "Close" }))
  expect(screen.queryByRole("dialog")).toBeNull()
  const releaseSecond = hold(`POST ${SCAN}`)
  await click(scanButton())
  releaseFirst()
  await flush()
  const dialog = screen.getByRole("dialog", { name: "Choose a network" })
  expect(within(dialog).getByText("Scanning… this takes a few seconds.")).toBeTruthy()
  releaseSecond()
  await flush()
  expect(within(dialog).getByText("5 networks")).toBeTruthy()
  await click(within(dialog).getByRole("button", { name: "Close" }))
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
})

// Fails if a failed scan hides its message, or Scan again does not scan once more.
it("shows a scan error and scans again", async () => {
  setRoutes((method, path) => (method === "POST" && path === SCAN ? { status: 504, body: { error: "device_offline", message: "Backyard isn't responding." } } : undefined))
  await renderAt(PATH)
  await click(screen.getByRole("button", { name: "Scan for networks" }))
  const dialog = screen.getByRole("dialog", { name: "Choose a network" })
  expect(within(dialog).getByText("Backyard isn't responding.")).toBeTruthy()
  setRoutes(scanReplies)
  await click(within(dialog).getByRole("button", { name: "Scan again" }))
  expect(within(dialog).queryByText("Backyard isn't responding.")).toBeNull()
  expect(within(dialog).getByText("5 networks")).toBeTruthy()
})

// Tests `Consequence` (formParts.tsx) through the badges of this section.
// Fails if a Consequence badge's tip closes when the page scrolls to the focused badge, or stays open after Escape or blur.
it("keeps a badge's tip open while the page scrolls to it", async () => {
  await renderAt(PATH)
  const badge = screen.getAllByText("After reboot", { selector: "span[tabindex='0']" })[0]!
  badge.focus()
  await waitFor(() => expect(badge.getAttribute("data-state")).toMatch(/open/))
  fireEvent.scroll(document)
  await flush()
  expect(badge.getAttribute("data-state")).toMatch(/open/)
  fireEvent.keyDown(badge, { key: "Escape" })
  await flush()
  expect(badge.getAttribute("data-state")).toBe("closed")
  badge.blur()
  badge.focus()
  await waitFor(() => expect(badge.getAttribute("data-state")).toMatch(/open/))
  badge.blur()
  await flush()
  expect(badge.getAttribute("data-state")).toBe("closed")
})

// Tests `Consequence` (formParts.tsx) through the badges of this section.
// Fails if a focused badge's tip stays open when another badge's tip opens, so two tips show at once.
it("shows one badge tip at a time", async () => {
  await renderAt(PATH)
  const [focused, hovered] = screen.getAllByText("After reboot", { selector: "span[tabindex='0']" })
  focused!.focus()
  await waitFor(() => expect(focused!.getAttribute("data-state")).toMatch(/open/))
  fireEvent.pointerMove(hovered!, { pointerType: "mouse" })
  await waitFor(() => expect(hovered!.getAttribute("data-state")).toMatch(/open/))
  expect(focused!.getAttribute("data-state")).toBe("closed")
})

// Tests `SaveBar` (formParts.tsx) through this section's bar.
// Fails if the page keeps no room above the sticky save bar while it shows (a focused field just above it would be covered, WCAG 2.4.11), or keeps that room after it goes.
it("keeps focused fields clear of the save bar", async () => {
  await renderAt(PATH)
  const room = () => document.documentElement.style.getPropertyValue("--save-bar-room")
  expect(room()).toBe("")
  await type(field("mdns"), "porch")
  expect(room()).toMatch(/^calc\(env\(safe-area-inset-bottom, 0px\) \+ \d+px\)$/)
  await click(screen.getByRole("button", { name: "Discard" }))
  expect(room()).toBe("")
})
