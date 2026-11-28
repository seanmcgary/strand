import type { Meta, StoryObj } from "@storybook/react"
import { ReconnectView } from "@/components/settings/reconnectView"
import type { Reconnect } from "@/store/slices/settings"

const noop = () => {}
const device = { id: "d1", name: "Backyard", host: "wled-backyard.local", port: 80, lastIp: "192.168.1.42", mac: "a4cf12345678", online: true, lastSeen: "", pinLocked: false }
const reconnect: Reconnect = {
  deviceId: "d1",
  phase: "reconnecting",
  started: Date.now() - 12_000,
  target: "HomeNet-IoT",
  oldIp: "192.168.1.42",
  ip: "",
  apName: "WLED-AP",
  seenDown: true,
}

const meta = {
  title: "Settings/ReconnectView",
  component: ReconnectView,
  parameters: { layout: "padded" },
  args: { device, reconnect, onDone: noop, onKeepWaiting: noop },
  decorators: [(Story) => <div className="max-w-2xl">{Story()}</div>],
} satisfies Meta<typeof ReconnectView>
export default meta
type Story = StoryObj<typeof meta>

export const Reconnecting: Story = {}

export const Back: Story = { args: { reconnect: { ...reconnect, phase: "back", ip: "192.168.1.42" } } }

export const BackAtNewAddress: Story = { args: { reconnect: { ...reconnect, phase: "back", ip: "192.168.1.61" } } }

export const Lost: Story = { args: { reconnect: { ...reconnect, phase: "lost" } } }
