import type { Meta, StoryObj } from "@storybook/react"
import { seeds } from "../../../test/fixtures/seeds"
import { NetworkSection } from "@/components/settings/networkSection"
import { netToDraft, newNetEntry } from "@/settings/netModel"
import { OFFLINE_REASON } from "@/components/settings/formParts"

const noop = () => {}
const device = { id: "d1", name: "Backyard", host: "wled-backyard.local", port: 80, lastIp: "192.168.1.42", mac: "a4cf12345678", online: true, lastSeen: "", pinLocked: false }
const base = netToDraft(seeds.backyard.cfg)
const second = { ...newNetEntry("n1"), ssid: "HomeNet-IoT", secured: true, psk: "", mode: "static" as const, ip: "192.168.1.60", gw: "192.168.1.1" }

const meta = {
  title: "Settings/NetworkSection",
  component: NetworkSection,
  parameters: { layout: "padded" },
  args: {
    device,
    draft: base,
    base,
    info: seeds.backyard.info,
    dirty: false,
    saving: false,
    disabled: false,
    onChange: noop,
    onSave: (after) => console.info(`onSave(${after})`),
    onDiscard: noop,
    onScan: () => Promise.resolve(seeds.backyard.networks),
  },
  decorators: [(Story) => <div className="max-w-2xl">{Story()}</div>],
} satisfies Meta<typeof NetworkSection>
export default meta
type Story = StoryObj<typeof meta>

export const Clean: Story = {}

export const Loading: Story = { args: { info: null } }

export const AccessPointActive: Story = { args: { info: { ...seeds.backyard.info, wifi: { ...seeds.backyard.info.wifi, ap: true, ssid: undefined } } } }

export const TwoNetworks: Story = { args: { draft: { ...base, nets: [...base.nets, second] }, dirty: true } }

export const Full: Story = {
  args: { draft: { ...base, nets: [...base.nets, { ...newNetEntry("n1"), ssid: "Garage" }, { ...newNetEntry("n2"), ssid: "Shed" }] }, dirty: true },
}

export const Errors: Story = {
  args: {
    draft: { ...base, nets: [{ ...base.nets[0]!, psk: "" }, { ...second, psk: "abc", gw: "10.0.0.1" }], mdns: "wled_x", ap: { ...base.ap, ssid: "" } },
    dirty: true,
  },
}

export const NoHostname: Story = { args: { draft: { ...base, mdns: "" }, dirty: true } }

export const NeverOpenAccessPoint: Story = { args: { draft: { ...base, ap: { ...base.ap, behav: 3 } }, dirty: true } }

export const Offline: Story = { args: { draft: { ...base, mdns: "patio" }, dirty: true, disabled: true, blockedReason: OFFLINE_REASON } }

export const Saving: Story = { args: { draft: { ...base, mdns: "patio" }, dirty: true, saving: true, disabled: true } }

/** Save opens "These changes apply after a reboot": a new hostname needs a restart. */
export const RebootSave: Story = { args: { draft: { ...base, mdns: "porch" }, dirty: true } }

/** Save & reconnect… opens "Save and reconnect?", which names the access point the device restarts with (Backyard-AP). */
export const ReconnectSave: Story = { args: { draft: { ...base, ap: { ...base.ap, ssid: "Backyard-AP" } }, dirty: true } }
