import type { Meta, StoryObj } from "@storybook/react"
import type { DiscoveredDevice } from "../../../shared/apiTypes"
import { ResultCard } from "@/components/devices/resultCard"

const found: DiscoveredDevice = {
  mac: "aabbccddeeff",
  name: "Garage",
  ip: "192.168.1.52",
  host: "wled-garage.local",
  ver: "0.15.0",
  ledCount: 150,
  arch: "esp32",
  alreadyAdded: false,
}

const meta = {
  title: "Devices/ResultCard",
  component: ResultCard,
  parameters: { layout: "padded" },
  args: { found, label: "Add", adding: null, onAdd: () => {} },
} satisfies Meta<typeof ResultCard>
export default meta
type Story = StoryObj<typeof meta>

export const New: Story = {}
export const AlreadyAdded: Story = { args: { found: { ...found, name: "Backyard", alreadyAdded: true } } }
export const FactoryName: Story = { args: { found: { ...found, name: "WLED" } } }
export const Adding: Story = { args: { adding: found.mac } }
export const OtherAddInProgress: Story = { args: { adding: "112233445566" } }
