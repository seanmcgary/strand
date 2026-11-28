import type { Meta, StoryObj } from "@storybook/react"
import {
  CheckRow,
  Consequence,
  Disclosure,
  Field,
  NativeSelect,
  SaveBar,
  SectionHead,
  SettingsCard,
  SignalBars,
  SwitchRow,
  ToggleChip,
} from "@/components/settings/formParts"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { INPUT } from "@/lib/dialogStyles"

const noop = () => {}

const meta = { title: "Settings/FormParts", parameters: { layout: "padded" } } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Card: Story = {
  render: () => (
    <div className="max-w-2xl">
      <SectionHead title="Device" description="The name Strand and WLED show, and what the lights do when the device powers on." />
      <SettingsCard
        title="Name"
        description="Shown in Strand and in the WLED app."
        action={
          <Button type="button" variant="outline" size="sm">
            Action
          </Button>
        }
      >
        <Field id="story-name" label="Device name" help="Up to 32 characters.">
          <input id="story-name" className={INPUT} defaultValue="Backyard" aria-describedby="story-name-desc" />
        </Field>
        <Field id="story-host" label="Hostname" trailing={<Consequence kind="reboot" />} error="Use letters, numbers and hyphens.">
          <input id="story-host" className={INPUT} defaultValue="wled_backyard" aria-invalid="true" aria-describedby="story-host-msg" />
        </Field>
        <SwitchRow
          id="story-on"
          label="Turn on at boot"
          description="The lights come on when the device powers up."
          trailing={<Consequence kind="reconnects" />}
          control={<Switch id="story-on" defaultChecked />}
        />
      </SettingsCard>
    </div>
  ),
}

export const Selects: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-4">
      <NativeSelect
        id="story-type"
        value={22}
        onChange={noop}
        options={[
          { group: "Single wire", options: [{ v: 22, label: "WS281x" }, { v: 30, label: "SK6812 RGBW" }] },
          { group: "Two wire", options: [{ v: 50, label: "APA102 (needs two free pins)", disabled: true }] },
        ]}
      />
      <NativeSelect id="story-pin" value={null} placeholder="Pick a pin" mono invalid onChange={noop} options={[{ v: 2, label: "GPIO 2" }, { v: 16, label: "GPIO 16" }]} />
      <NativeSelect id="story-off" value={1} disabled onChange={noop} options={[{ v: 1, label: "Disabled" }]} />
    </div>
  ),
}

export const Toggles: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <ToggleChip pressed onClick={noop} className="h-10 px-3">
          Automatic (DHCP)
        </ToggleChip>
        <ToggleChip pressed={false} onClick={noop} className="h-10 px-3">
          Static
        </ToggleChip>
      </div>
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((g) => (
          <ToggleChip key={g} pressed={g === 1} onClick={noop} label={`Group ${g}`} className="h-11 w-11 tabular-nums">
            {g}
          </ToggleChip>
        ))}
      </div>
      <CheckRow id="story-bri" label="Brightness" checked onChange={noop} />
      <CheckRow id="story-col" label="Color" checked={false} onChange={noop} />
    </div>
  ),
}

export const DisclosureOpen: Story = {
  render: () => (
    <Disclosure open onToggle={noop} label="Advanced">
      <p className="text-sm text-muted-foreground">More fields.</p>
    </Disclosure>
  ),
}

export const DisclosureClosed: Story = {
  render: () => (
    <Disclosure open={false} onToggle={noop} label="Advanced">
      <p>Hidden</p>
    </Disclosure>
  ),
}

export const Signal: Story = {
  render: () => (
    <div className="flex gap-4">
      {[-45, -60, -70, -85].map((r) => (
        <SignalBars key={r} rssi={r} />
      ))}
    </div>
  ),
}

const bar = (props: Partial<Parameters<typeof SaveBar>[0]>) => (
  <div className="max-w-2xl">
    <SaveBar dirty saving={false} onSave={noop} onDiscard={noop} {...props} />
  </div>
)

export const SaveBarDirty: Story = { render: () => bar({}) }
export const SaveBarSaving: Story = { render: () => bar({ saving: true }) }
export const SaveBarErrors: Story = { render: () => bar({ errorCount: 2 }) }
export const SaveBarBlocked: Story = { render: () => bar({ blocked: "Enter a new password, or keep the saved one.", saveLabel: "Save and reconnect" }) }
