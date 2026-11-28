import "@/lib/reactCompat"
import { compose, withHandlers, withState } from "recompose"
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

interface Props {
  theme: Theme
  setTheme: (t: Theme) => void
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
  withHandlers<Props, Pick<Props, "onPick">>({
    onPick: (p) => (value: string) => {
      const next = value as Theme
      saveTheme(next)
      applyTheme(next)
      p.setTheme(next)
    },
  }),
)(ThemeMenuView)
