import type { Meta, StoryObj } from "@storybook/react"
import { DeviceSection } from "@/components/settings/deviceSection"
import { OFFLINE_REASON } from "@/components/settings/formParts"

const noop = () => {}

const meta = {
  title: "Settings/DeviceSection",
  component: DeviceSection,
  parameters: { layout: "padded" },
  args: {
    draft: { name: "Backyard", def: { on: true, bri: 128 } },
    dirty: false,
    saving: false,
    disabled: false,
    onChange: noop,
    onSave: noop,
    onDiscard: noop,
    onRemove: noop,
  },
  decorators: [(Story) => <div className="max-w-2xl">{Story()}</div>],
} satisfies Meta<typeof DeviceSection>
export default meta
type Story = StoryObj<typeof meta>

export const Clean: Story = {}

export const Unsaved: Story = { args: { draft: { name: "Patio", def: { on: false, bri: 200 } }, dirty: true } }

export const NameError: Story = { args: { draft: { name: "", def: { on: true, bri: 128 } }, dirty: true } }

export const Saving: Story = { args: { draft: { name: "Patio", def: { on: true, bri: 128 } }, dirty: true, saving: true, disabled: true } }

export const Offline: Story = { args: { draft: { name: "Patio", def: { on: true, bri: 128 } }, dirty: true, disabled: true, blockedReason: OFFLINE_REASON } }
