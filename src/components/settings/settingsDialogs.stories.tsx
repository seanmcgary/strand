import type { Meta, StoryObj } from "@storybook/react"
import { seeds } from "../../../test/fixtures/seeds"
import { ConfirmLedDialog, ConfirmRebootSaveDialog, ConfirmReconnectDialog, CopyDialog, LeaveDialog, RemoveDialog, ScanDialog } from "@/components/settings/settingsDialogs"

const meta = { title: "Settings/Dialogs" } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const noop = () => {}

export const Leave: Story = {
  render: () => <LeaveDialog onKeep={noop} onDiscard={noop} returnFocus={() => null} />,
}

export const Remove: Story = {
  render: () => <RemoveDialog name="Backyard" busy={false} onCancel={noop} onRemove={noop} returnFocus={() => null} />,
}

export const Removing: Story = {
  render: () => <RemoveDialog name="Backyard" busy onCancel={noop} onRemove={noop} returnFocus={() => null} />,
}

export const Copy: Story = {
  render: () => <CopyDialog text={"Backyard (Strand diagnostics, 2026-11-28T10:00:00.000Z)\nIP address: 192.168.1.42"} onClose={noop} returnFocus={() => null} />,
}

export const ConfirmLed: Story = {
  render: () => (
    <ConfirmLedDialog
      lines={["Output 1: 150 → 100 LEDs", "Output 2: starts at 150 → 100", "Current limit: 5.0 A → 6.0 A"]}
      onKeep={noop}
      onSave={noop}
      returnFocus={() => null}
    />
  ),
}

const airwaves = [...seeds.backyard.networks].sort((a, b) => b.rssi - a.rssi)

export const Scanning: Story = {
  render: () => <ScanDialog nets={null} error={null} onRescan={noop} onPick={noop} onClose={noop} returnFocus={() => null} />,
}

export const Scanned: Story = {
  render: () => <ScanDialog nets={airwaves} error={null} onRescan={noop} onPick={noop} onClose={noop} returnFocus={() => null} />,
}

export const ScannedForSavedPassword: Story = {
  render: () => (
    <ScanDialog
      nets={airwaves}
      error={null}
      openReason="To join an open network, add it as a new network."
      onRescan={noop}
      onPick={noop}
      onClose={noop}
      returnFocus={() => null}
    />
  ),
}

export const ScanFailed: Story = {
  render: () => <ScanDialog nets={null} error="Backyard isn't responding." onRescan={noop} onPick={noop} onClose={noop} returnFocus={() => null} />,
}

export const ConfirmReconnect: Story = {
  render: () => <ConfirmReconnectDialog apName="WLED-AP" onCancel={noop} onSave={noop} returnFocus={() => null} />,
}

export const ConfirmRebootSave: Story = {
  render: () => <ConfirmRebootSaveDialog onCancel={noop} onSave={noop} onSaveAndReboot={noop} returnFocus={() => null} />,
}
