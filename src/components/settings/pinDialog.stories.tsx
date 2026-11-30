import type { Meta, StoryObj } from "@storybook/react"
import { PinDialog } from "@/components/settings/pinDialog"

const meta = {
  title: "Settings/PinDialog",
  component: PinDialog,
  args: {
    name: "Front Roof",
    busy: false,
    error: null,
    cooldownUntil: 0,
    onSubmit: () => {},
    onCancel: () => {},
    onType: () => {},
    returnFocus: () => null,
  },
} satisfies Meta<typeof PinDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Busy: Story = { args: { busy: true } }
export const WrongPin: Story = { args: { error: "That PIN didn't work.", cooldownUntil: Date.now() + 3000 } }
export const OtherError: Story = { args: { error: "Front Roof isn't responding. Check that it's powered on and on your network." } }
