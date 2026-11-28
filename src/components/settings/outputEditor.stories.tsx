import type { Meta, StoryObj } from "@storybook/react"
import { ESP32_CAPS, ESP32_PINS } from "../../../test/fixtures/ledCaps"
import { seeds } from "../../../test/fixtures/seeds"
import { OutputEditor } from "@/components/settings/outputEditor"
import { ledErrors, ledTotals, toLedDraft, type LedDraft } from "@/settings/ledModel"

const noop = () => {}
const base = toLedDraft(seeds.backyard.cfg)
const [one, two] = base.outs
/** The args for output `i` of `draft`, with its errors and totals worked out. */
const forDraft = (draft: LedDraft, i = 0) => ({ i, draft, errors: ledErrors(draft, ESP32_CAPS), totals: ledTotals(draft, ESP32_CAPS) })

const meta = {
  title: "Settings/OutputEditor",
  component: OutputEditor,
  parameters: { layout: "padded" },
  args: {
    ...forDraft(base),
    caps: ESP32_CAPS,
    pins: ESP32_PINS,
    disabled: false,
    onChange: noop,
    skipOpen: false,
    onSkipToggle: noop,
  },
  decorators: [(Story) => <div className="flex max-w-2xl flex-col gap-5 rounded-lg border p-4 sm:p-5">{Story()}</div>],
} satisfies Meta<typeof OutputEditor>
export default meta
type Story = StoryObj<typeof meta>

export const Digital: Story = {}

export const SecondOutput: Story = { args: forDraft(base, 1) }

export const StrappingPin: Story = { args: forDraft({ ...base, outs: [{ ...one!, pin: [2] }, two!] }) }

export const PwmRgb: Story = { args: forDraft({ ...base, outs: [{ ...one!, type: 43, pin: [1, 3, 4], len: 1 }, two!] }) }

export const Relay: Story = { args: forDraft({ ...base, outs: [{ ...one!, type: 40, pin: [1], len: 1 }, two!] }) }

export const CustomStart: Story = { args: forDraft({ ...base, outs: [one!, { ...two!, customStart: true, start: 200 }] }, 1) }

export const CustomPower: Story = { args: forDraft({ ...base, outs: [{ ...one!, ledmaCustom: true, ledma: 20 }, two!] }) }

export const LimiterOff: Story = { args: forDraft({ ...base, maxpwr: 0 }) }

export const Errors: Story = {
  args: { ...forDraft({ ...base, outs: [{ ...one!, len: NaN, skip: 300, pin: [-1] }, two!] }), skipOpen: true },
}

export const OnlyOutput: Story = { args: forDraft({ ...base, outs: [one!] }) }

export const Disabled: Story = { args: { disabled: true } }
