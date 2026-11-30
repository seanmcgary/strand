import type { Meta, StoryObj } from "@storybook/react"
import { RebootDialog } from "@/components/device/rebootDialog"

const meta = {
  title: "Device/RebootDialog",
  component: RebootDialog,
  args: { name: "Backyard", open: true, onOpenChange: () => {}, onReboot: () => {}, returnFocus: () => null },
} satisfies Meta<typeof RebootDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
