import "@/lib/reactCompat"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdownMenu"
import { Icon } from "@/components/ui/icon"
import type { IconName } from "@/components/ui/iconPaths"
import { applyTheme, readTheme, resolvedTheme, saveTheme, type Theme } from "@/lib/theme"

const OPTIONS: { value: Theme; icon: IconName; label: string }[] = [
  { value: "system", icon: "monitor", label: "System" },
  { value: "dark", icon: "moon", label: "Dark" },
  { value: "light", icon: "sun", label: "Light" },
]

const LIGHT_QUERY = "(prefers-color-scheme: light)"

interface Props {
  theme: Theme
  setTheme: (t: Theme) => void
  /** Counts the browser's colour scheme changes, so System re-reads it. */
  schemeChanges: number
  setSchemeChanges: (n: number) => void
  onPick: (value: string) => void
}

function ThemeMenuView({ theme, onPick }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Theme">
          <Icon name={resolvedTheme(theme) === "dark" ? "moon" : "sun"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={onPick}>
          {OPTIONS.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              <Icon name={o.icon} />
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The header's theme button and its System, Dark and Light choices. The choice is saved in the browser. */
export const ThemeMenu = compose<Props, Record<string, never>>(
  withState("theme", "setTheme", readTheme),
  withState("schemeChanges", "setSchemeChanges", 0),
  withHandlers<Props, Pick<Props, "onPick">>({
    onPick: (p) => (value: string) => {
      const next = value as Theme
      saveTheme(next)
      applyTheme(next)
      p.setTheme(next)
    },
  }),
  lifecycle<Props, Record<string, never>, { query?: MediaQueryList; listener?: () => void }>({
    componentDidMount() {
      this.query = globalThis.matchMedia?.(LIGHT_QUERY)
      this.listener = () => this.props.setSchemeChanges(this.props.schemeChanges + 1)
      this.query?.addEventListener("change", this.listener)
    },
    componentWillUnmount() {
      if (this.listener) this.query?.removeEventListener("change", this.listener)
    },
  }),
)(ThemeMenuView)
