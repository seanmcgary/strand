import type { Meta, StoryObj } from "@storybook/react"
import { ProgressBar } from "@/components/ui/progressBar"

const meta = {
  title: "UI/ProgressBar",
  component: ProgressBar,
  render: (a) => (
    <div className="w-64">
      <ProgressBar {...a} />
    </div>
  ),
} satisfies Meta<typeof ProgressBar>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { pct: 70 } }
export const Labelled: Story = { args: { pct: 42, label: "Storage 42% used" } }
export const Over: Story = { args: { pct: 107, indicator: "h-full bg-warning transition-all" } }
