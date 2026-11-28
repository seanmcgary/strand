import type { Meta, StoryObj } from "@storybook/react"
import { LeaveDialog } from "@/components/settings/settingsDialogs"

const meta = {
  title: "Settings/Dialogs",
  component: LeaveDialog,
  args: { onKeep: () => {}, onDiscard: () => {}, returnFocus: () => null },
} satisfies Meta<typeof LeaveDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Leave: Story = {}
