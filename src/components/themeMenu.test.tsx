// @vitest-environment jsdom
import "@/lib/reactCompat"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import { ThemeMenu } from "@/components/themeMenu"
import { stubResizeObserver } from "../../test/renderTab"

afterEach(() => {
  cleanup()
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
