import type { Meta, StoryObj } from "@storybook/react"
import { CopyDialog, LeaveDialog, RemoveDialog } from "@/components/settings/settingsDialogs"

const meta = { title: "Settings/Dialogs" } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const noop = () => {}

export const Leave: Story = {
  render: () => <LeaveDialog onKeep={noop} onDiscard={noop} returnFocus={() => null} />,
}

export const Remove: Story = {
  render: () => <RemoveDialog name="Backyard" busy={false} onCancel={noop} onRemove={noop} returnFocus={() => null} />,
}

export const Removing: Story = {
  render: () => <RemoveDialog name="Backyard" busy onCancel={noop} onRemove={noop} returnFocus={() => null} />,
}

export const Copy: Story = {
  render: () => <CopyDialog text={"Backyard (Strand diagnostics, 2026-11-28T10:00:00.000Z)\nIP address: 192.168.1.42"} onClose={noop} returnFocus={() => null} />,
}
