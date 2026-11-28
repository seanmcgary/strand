import type { Meta, StoryObj } from "@storybook/react"
import { ESP32_CAPS, ESP32_PINS } from "../../../test/fixtures/ledCaps"
import { seeds } from "../../../test/fixtures/seeds"
import { LedHardware } from "@/components/settings/ledSection"
import { toLedDraft } from "@/settings/ledModel"

const noop = () => {}
const device = { id: "d1", name: "Backyard", host: "wled-backyard.local", port: 80, lastIp: "192.168.1.42", mac: "a4cf12345678", online: true, lastSeen: "", pinLocked: false }
const base = toLedDraft(seeds.backyard.cfg)
const ok = <T,>(data: T) => ({ status: "ok" as const, data, error: null })
const loading = { status: "loading" as const, data: null, error: null }

const meta = {
  title: "Settings/LedSection",
  component: LedHardware,
  parameters: { layout: "padded" },
  args: {
    device,
    online: true,
    caps: ok(ESP32_CAPS),
    pins: ok(ESP32_PINS),
    info: seeds.backyard.info,
    draft: base,
    base,
    dirty: false,
    saving: false,
    disabled: false,
    offline: false,
    onChange: noop,
    onSave: noop,
    onDiscard: noop,
    onUnlock: noop,
    onRetry: noop,
  },
  decorators: [(Story) => <div className="max-w-2xl">{Story()}</div>],
} satisfies Meta<typeof LedHardware>
export default meta
type Story = StoryObj<typeof meta>

export const Clean: Story = {}

export const HighCurrent: Story = { args: { draft: { ...base, maxpwr: 8000 }, dirty: true } }

export const LimiterOff: Story = { args: { draft: { ...base, maxpwr: 0 }, dirty: true } }

export const SupplyError: Story = { args: { draft: { ...base, maxpwr: NaN }, dirty: true } }

export const TooMuchMemory: Story = {
  args: { draft: { ...base, outs: [{ ...base.outs[0]!, len: 7000 }] }, dirty: true },
}

export const Saving: Story = { args: { draft: { ...base, maxpwr: 6000 }, dirty: true, saving: true, disabled: true } }

export const Loading: Story = { args: { caps: loading, pins: loading } }

export const Locked: Story = {
  args: {
    device: { ...device, name: "Front Roof", pinLocked: true },
    caps: { status: "error", data: null, error: { code: "pin_required", message: "Front Roof's settings are locked." } },
    pins: loading,
  },
}

export const LoadError: Story = {
  args: { caps: { status: "error", data: null, error: { code: "device_error", message: "The device sent a reply Strand can't read." } }, pins: ok(ESP32_PINS) },
}

export const Offline: Story = { args: { online: false, caps: loading, pins: loading } }

export const FullChip: Story = {
  args: { caps: ok({ ...ESP32_CAPS, limits: { ...ESP32_CAPS.limits, maxLeds: 300 } }) },
}
