import type { Meta, StoryObj } from "@storybook/react"
import type { Device } from "../../../shared/apiTypes"
import { DevicesLoadError, Lamp, LockBadge, OfflineCard, OnlineCard } from "@/components/devices/deviceCard"

const now = Date.parse("2026-11-24T12:00:00Z")
const device: Device = {
  id: "d1",
  name: "Backyard",
  host: "wled-backyard.local",
  port: 80,
  lastIp: "192.168.1.40",
  mac: "aabbccddeeff",
  online: true,
  lastSeen: "2026-11-24T12:00:00Z",
  pinLocked: false,
}

const meta = {
  title: "Devices/DeviceCard",
  component: OnlineCard,
  parameters: { layout: "padded" },
  args: { device, power: { on: true, bri: 128 }, briDrag: undefined, onPower: () => {}, onBriDrag: () => {}, onBriCommit: () => {} },
} satisfies Meta<typeof OnlineCard>
export default meta
type Story = StoryObj<typeof meta>

export const Online: Story = {}
export const Off: Story = { args: { power: { on: false, bri: 128 } } }
export const Dragging: Story = { args: { briDrag: 200 } }
export const Loading: Story = { args: { power: null } }
export const Locked: Story = { args: { device: { ...device, pinLocked: true } } }

export const Offline: Story = {
  render: () => <OfflineCard device={{ ...device, online: false, lastSeen: "2026-11-24T09:00:00Z" }} now={now} retrying={false} onRetry={() => {}} />,
}
export const OfflineNeverSeen: Story = {
  render: () => <OfflineCard device={{ ...device, online: false, lastSeen: null, pinLocked: true }} now={now} retrying onRetry={() => {}} />,
}
export const Lamps: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Lamp on bri={255} online />
      <Lamp on bri={40} online />
      <Lamp on={false} bri={0} online={false} dim />
    </div>
  ),
}
export const Badge: Story = { render: () => <LockBadge /> }
export const LoadError: Story = { render: () => <DevicesLoadError message="The server didn't answer." onRetry={() => {}} /> }
