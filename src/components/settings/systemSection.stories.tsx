import type { Meta, StoryObj } from "@storybook/react"
import { seeds } from "../../../test/fixtures/seeds"
import { SystemSection } from "@/components/settings/systemSection"

const noop = () => {}
const device = { id: "d1", name: "Backyard", host: "wled-backyard.local", port: 80, lastIp: "192.168.1.42", mac: "a4cf12345678", online: true, lastSeen: "", pinLocked: false }

const meta = {
  title: "Settings/SystemSection",
  component: SystemSection,
  parameters: { layout: "padded" },
  args: { device, online: true, rebooting: false, info: seeds.backyard.info, infoAt: Date.now(), onRefresh: noop, onAskReboot: noop, onCopy: noop },
  decorators: [(Story) => <div className="max-w-2xl">{Story()}</div>],
} satisfies Meta<typeof SystemSection>
export default meta
type Story = StoryObj<typeof meta>

export const Online: Story = {}

export const Loading: Story = { args: { info: null, infoAt: null } }

export const Offline: Story = { args: { online: false, info: null, infoAt: null } }

export const OfflineWithInfo: Story = { args: { online: false } }

export const Rebooting: Story = { args: { online: false, rebooting: true } }
