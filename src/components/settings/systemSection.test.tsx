// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { calls, count, flush, info, renderAt, setRoutes, stubServer } from "../../../test/screenHarness"

const PATH = "/devices/d1/settings/system"
const INFO = "/api/devices/d1/info"

beforeEach(() => {
  stubServer()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const clipboard = (writeText: (text: string) => Promise<void>) => vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })

// Fails if the section drops a fact from the device's info, or formats one differently from the design.
it("shows the device's system facts", async () => {
  await renderAt(PATH)
  expect(screen.getByRole("heading", { level: 2, name: "System" })).toBeTruthy()
  expect(screen.getByText("0.16.0 (build 2510180)")).toBeTruthy()
  expect(screen.getByText("a4:cf:12:34:56:78")).toBeTruthy()
  expect(screen.getByText("4 days, 12 hours")).toBeTruthy()
  expect(screen.getByText("-52 dBm · Good")).toBeTruthy()
  expect(screen.getByRole("img", { name: "Storage used" })).toBeTruthy()
})

// Fails if the uptime stops counting between reads, or the info is not read every 10 seconds while the section is open.
it("ticks the uptime and refreshes every 10 seconds", async () => {
  vi.useFakeTimers()
  setRoutes((method, path) => (method === "GET" && path === INFO ? { status: 200, body: info({ uptime: 59 }) } : undefined))
  await renderAt(PATH)
  expect(screen.getByText("59 seconds")).toBeTruthy()
  const before = count("GET", INFO)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
  expect(screen.getByText("1 minute, 0 seconds")).toBeTruthy()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(9000)
  })
  expect(count("GET", INFO)).toBe(before + 1)
  fireEvent.click(screen.getByRole("tab", { name: "Lights" }))
  await flush()
  const after = count("GET", INFO)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30000)
  })
  expect(count("GET", INFO)).toBe(after)
})

// Fails if the copy button does not put the IP address on the clipboard or does not say so.
it("copies the IP address", async () => {
  const writeText = vi.fn(async () => {})
  clipboard(writeText)
  await renderAt(PATH)
  fireEvent.click(screen.getByRole("button", { name: "Copy IP address" }))
  await flush()
  expect(writeText).toHaveBeenCalledWith("192.168.1.42")
  expect(screen.getByText("IP address copied")).toBeTruthy()
})

// Fails if a blocked clipboard shows no way to copy the text by hand, or the dialog does not give focus back.
it("falls back to a text box when copying is blocked", async () => {
  clipboard(async () => {
    throw new Error("blocked")
  })
  await renderAt(PATH)
  const button = screen.getByRole("button", { name: "Copy diagnostics" })
  button.focus()
  fireEvent.click(button)
  await flush()
  expect(screen.getByRole("dialog", { name: "Copy this text" })).toBeTruthy()
  const box = screen.getByLabelText<HTMLTextAreaElement>("Text to copy")
  expect(box.readOnly).toBe(true)
  expect(box.value.startsWith("Backyard (Strand diagnostics, ")).toBe(true)
  expect(box.value).toContain("IP address: 192.168.1.42")
  expect(screen.queryByText("Diagnostics copied")).toBeNull()
  fireEvent.keyDown(box, { key: "Escape" })
  await flush()
  expect(screen.queryByRole("dialog")).toBeNull()
  // The dialog gives focus back on a timer.
  await waitFor(() => expect(document.activeElement).toBe(button))
})

// Fails if Reboot device skips the confirmation, sends no reboot, or the section does not show the wait.
it("reboots from System", async () => {
  await renderAt(PATH)
  fireEvent.click(screen.getByRole("button", { name: "Reboot device" }))
  await flush()
  expect(screen.getByRole("dialog", { name: "Reboot Backyard?" })).toBeTruthy()
  expect(count("POST", "/api/devices/d1/reboot")).toBe(0)
  fireEvent.click(screen.getByRole("button", { name: "Reboot" }))
  await flush()
  expect(calls.filter((c) => c.method === "POST").map((c) => c.path)).toEqual(["/api/devices/d1/reboot"])
  const status = screen.getAllByRole("status").find((el) => el.textContent?.includes("Rebooting…"))!
  expect(within(status).getByText("Rebooting…")).toBeTruthy()
  expect(screen.getByText("Waiting for Backyard to answer again. This takes about 10 seconds.")).toBeTruthy()
})
