import type { Meta, StoryObj } from "@storybook/react"
import type { Device } from "../../../shared/apiTypes"
import { SettingsView } from "@/components/settings/settingsView"
import type { SettingsDevice } from "@/store/slices/settings"
import { seeds } from "../../../test/fixtures/seeds"

const device: Device = {
  id: "d1",
  name: "Backyard",
  host: "wled-backyard.local",
  port: 80,
  lastIp: "192.168.1.42",
  mac: "aabbccddeeff",
  online: true,
  lastSeen: null,
  pinLocked: false,
}
const idle = { status: "idle", data: null, error: null } as const
const loaded: SettingsDevice = { config: { status: "ok", data: seeds.backyard.cfg, error: null }, caps: idle, pins: idle }
const loading: SettingsDevice = { config: { status: "loading", data: null, error: null }, caps: idle, pins: idle }

const meta = {
  title: "Settings/SettingsView",
  component: SettingsView,
  parameters: { layout: "padded" },
  args: {
    device,
    online: true,
    wide: false,
    section: null,
    info: seeds.backyard.info,
    settings: loaded,
    form: null,
    reconnect: null,
    actions: { loadConfig: () => {}, onAskRemove: () => {}, reconnectDone: () => {}, keepWaiting: () => {} },
    sections: {},
  },
} satisfies Meta<typeof SettingsView>
export default meta
type Story = StoryObj<typeof meta>

export const PhoneList: Story = {}
export const PhoneListLoading: Story = { args: { settings: loading, info: null } }
export const PhoneOffline: Story = { args: { device: { ...device, online: false }, online: false } }
export const PhoneAdvanced: Story = { args: { section: "advanced" } }
export const WideSkeleton: Story = { args: { wide: true, settings: loading } }
export const WideAdvanced: Story = { args: { wide: true, section: "advanced" } }
export const WideOfflineSection: Story = { args: { wide: true, device: { ...device, online: false }, online: false, section: "sync" } }
export const WideOfflineDevice: Story = { args: { wide: true, device: { ...device, online: false }, online: false, section: "device" } }
export const LoadError: Story = {
  args: {
    wide: true,
    section: "device",
    settings: {
      ...loaded,
      config: { status: "error", data: null, error: { code: "device_error", message: "Backyard runs a firmware version that this app does not support." } },
    },
  },
}
export const UnknownSection: Story = { args: { section: "wifi" } }
export const WideReconnecting: Story = {
  args: {
    wide: true,
    section: "network",
    reconnect: { deviceId: "d1", phase: "reconnecting", started: Date.now() - 12_000, target: "HomeNet-IoT", oldIp: "192.168.1.42", ip: "", apName: "WLED-AP", seenDown: false },
  },
}
