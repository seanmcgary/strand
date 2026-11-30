export type Theme = "system" | "dark" | "light"

const KEY = "strand.theme"

/** The saved theme, or "system" when none is saved or storage is unavailable. */
export function readTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === "dark" || v === "light" ? v : "system"
  } catch {
    return "system"
  }
}

export function saveTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t)
  } catch {
    // Storage is blocked: the theme applies for this visit only.
  }
}

/** Sets `data-theme` on the root element, or removes it for "system". */
export function applyTheme(t: Theme): void {
  const root = document.documentElement
  if (t === "system") root.removeAttribute("data-theme")
  else root.setAttribute("data-theme", t)
}

/** The theme in effect: the chosen one, or the browser's colour scheme for "system". */
export function resolvedTheme(t: Theme): "dark" | "light" {
  if (t !== "system") return t
  return globalThis.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark"
}
