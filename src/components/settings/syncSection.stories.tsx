import type { Meta, StoryObj } from "@storybook/react"
import type { Device } from "../../../shared/apiTypes"
import { SyncSection } from "@/components/settings/syncSection"
import { syncToDraft } from "@/settings/syncModel"
import { seeds } from "../../../test/fixtures/seeds"
import { OFFLINE_REASON } from "@/components/settings/formParts"

const noop = () => {}
const device = (id: string, name: string, online = true): Device => ({
  id,
  name,
  host: `${id}.local`,
  port: 80,
  lastIp: "192.168.1.40",
  mac: "aabbccddeeff",
  online,
  lastSeen: "2026-11-24T10:00:00.000Z",
  pinLocked: false,
})
const draft = syncToDraft(seeds.backyard.cfg)

const meta = {
  title: "Settings/SyncSection",
  component: SyncSection,
  parameters: { layout: "padded" },
  args: {
    device: device("d1", "Backyard"),
    draft,
    others: [
      { device: device("d2", "Front Roof"), config: seeds.frontRoof.cfg },
      { device: device("d4", "Garage"), config: null },
      { device: device("d3", "Desk Lamp", false), config: null },
      { device: device("d5", "Porch"), config: null, failed: true },
    ],
    dirty: false,
    saving: false,
    disabled: false,
    onChange: noop,
    onSave: noop,
    onDiscard: noop,
  },
  decorators: [(Story) => <div className="max-w-2xl">{Story()}</div>],
} satisfies Meta<typeof SyncSection>
export default meta
type Story = StoryObj<typeof meta>

export const Clean: Story = {}

export const Mirroring: Story = {
  args: { others: [{ device: device("d2", "Front Roof"), config: { ...seeds.frontRoof.cfg, if: { sync: seeds.backyard.cfg.if.sync } } }] },
}

export const NoneInSync: Story = { args: { others: [] } }

export const GroupErrors: Story = { args: { draft: { ...draft, send: { ...draft.send, grp: 0 }, recv: { ...draft.recv, grp: 0 } }, dirty: true } }

export const ReceiveOff: Story = { args: { draft: { ...draft, recvOn: false }, dirty: true } }

export const Offline: Story = { args: { dirty: true, disabled: true, blockedReason: OFFLINE_REASON, draft: { ...draft, recv: { ...draft.recv, fx: true } } } }
