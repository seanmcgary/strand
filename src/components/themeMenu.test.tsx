// @vitest-environment jsdom
import "@/lib/reactCompat"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { ThemeMenu } from "@/components/themeMenu"
import { stubResizeObserver } from "../../test/renderTab"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute("data-theme")
})

const pick = (label: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: "Theme" }), { key: "Enter" })
  fireEvent.click(screen.getByRole("menuitemradio", { name: label }))
}

// Fails if picking a theme does not save it under strand.theme, set data-theme, or clear it for System.
it("saves and applies the theme", () => {
  stubResizeObserver()
  render(<ThemeMenu />)
  pick("Light")
  expect(localStorage.getItem("strand.theme")).toBe("light")
  expect(document.documentElement.getAttribute("data-theme")).toBe("light")
  pick("System")
  expect(localStorage.getItem("strand.theme")).toBe("system")
  expect(document.documentElement.hasAttribute("data-theme")).toBe(false)
})

// Fails if the header icon in System mode does not follow a change of the browser's colour scheme.
it("follows the browser's colour scheme in System mode", () => {
  let light = false
  const listeners = new Set<() => void>()
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return light
    },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }))
  render(<ThemeMenu />)
  const isSun = () => !!screen.getByRole("button", { name: "Theme" }).querySelector("circle")
  expect(isSun()).toBe(false)
  act(() => {
    light = true
    listeners.forEach((l) => l())
  })
  expect(isSun()).toBe(true)
})
