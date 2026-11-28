import type { Meta, StoryObj } from "@storybook/react"
import { AdvancedSection } from "@/components/settings/advancedSection"

const meta = { title: "Settings/AdvancedSection", component: AdvancedSection, parameters: { layout: "padded" } } satisfies Meta<typeof AdvancedSection>
export default meta
type Story = StoryObj<typeof meta>

const device = {
  id: "d1",
  name: "Backyard",
  host: "wled-backyard.local",
  port: 80,
  lastIp: "192.168.1.40",
  mac: "aabbccddeeff",
  online: true,
  lastSeen: null,
  pinLocked: false,
}

export const Default: Story = { args: { device } }
export const OtherPort: Story = { args: { device: { ...device, port: 8080 } } }
