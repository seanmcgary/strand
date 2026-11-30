import type { Meta, StoryObj } from "@storybook/react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdownMenu"
import { Icon } from "@/components/ui/icon"

const meta = { title: "UI/DropdownMenu", component: DropdownMenu } satisfies Meta<typeof DropdownMenu>
export default meta
type Story = StoryObj<typeof meta>

/** "Merge with next" has a reason: it stays focusable, shows the reason under its label and does nothing. */
export const Default: Story = {
  render: () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Range options">
          <Icon name="ellipsis" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem><Icon name="pencil" />Rename</DropdownMenuItem>
        <DropdownMenuItem reason="There's no range right after this one."><Icon name="merge" />Merge with next</DropdownMenuItem>
        <DropdownMenuItem className="text-danger"><Icon name="trash-2" />Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
}

/** A labelled radio group, as the theme menu uses it. */
export const RadioGroup: Story = {
  render: () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Theme">
          <Icon name="sun" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value="dark">
          <DropdownMenuRadioItem value="system"><Icon name="monitor" />System</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark"><Icon name="moon" />Dark</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light"><Icon name="sun" />Light</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
}
