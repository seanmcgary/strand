import { briToPct } from "../../../shared/brightness"
import { Field, SaveBar, SectionHead, SettingsCard, SwitchRow } from "@/components/settings/formParts"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { INPUT } from "@/lib/dialogStyles"
import { deviceErrors, type DeviceDraft } from "@/settings/sections"

export interface DeviceSectionProps {
  draft: DeviceDraft
  /** The draft differs from what the device has. */
  dirty: boolean
  saving: boolean
  /** Saving, or the device is offline: the fields are disabled. */
  disabled: boolean
  /** The device is offline: Save waits for it. Remove still works. */
  offline: boolean
  onChange: (draft: DeviceDraft) => void
  onSave: () => void
  onDiscard: () => void
  /** Asks whether to remove the device from Strand. */
  onRemove: () => void
}

/** Settings › Device: the name, what the lights do at boot, and Remove device. */
export function DeviceSection({ draft, dirty, saving, disabled, offline, onChange, onSave, onDiscard, onRemove }: DeviceSectionProps) {
  const name = draft.name.trim()
  const errors = deviceErrors(draft)
  return (
    <div>
      <SectionHead title="Device" description="What this controller is called and how it starts up." />
      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0 disabled:opacity-70">
        <SettingsCard>
          <Field
            id="device-name"
            label="Device name"
            help={
              <>
                Also the name other WLED devices, Home Assistant and other integrations see. <span className="tabular-nums">{name.length}/32</span>
              </>
            }
            error={errors.name}
          >
            <input
              id="device-name"
              className={INPUT}
              value={draft.name}
              maxLength={40}
              autoComplete="off"
              disabled={disabled}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "device-name-desc device-name-msg" : "device-name-desc"}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
            />
          </Field>
        </SettingsCard>
        <SettingsCard title="When powered on" description="What the lights do when the controller gets power or restarts.">
          <SwitchRow
            id="def-on"
            label="Turn lights on at boot"
            control={<Switch id="def-on" checked={draft.def.on} disabled={disabled} onCheckedChange={(on) => onChange({ ...draft, def: { ...draft.def, on } })} />}
          />
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="def-bri" className="text-sm font-medium">
                Boot brightness
              </label>
              <span className="text-sm tabular-nums">
                {briToPct(draft.def.bri)}% <span className="text-[13px] text-muted-foreground">· {draft.def.bri} of 255</span>
              </span>
            </div>
            <Slider
              id="def-bri"
              value={draft.def.bri}
              aria-label="Boot brightness"
              disabled={disabled}
              onValueChange={(bri) => onChange({ ...draft, def: { ...draft.def, bri } })}
            />
          </div>
        </SettingsCard>
      </fieldset>
      <SaveBar
        dirty={dirty}
        saving={saving}
        errorCount={errors.name ? 1 : 0}
        blocked={offline ? "The device is offline." : undefined}
        onSave={onSave}
        onDiscard={onDiscard}
      />
      <RemoveBlock onRemove={onRemove} />
    </div>
  )
}

/** "Remove from this app" under the Device section. It works while the device is offline, so a dead controller can go. */
export function RemoveBlock({ onRemove }: { onRemove: () => void }) {
  return (
    <>
      <div className="my-8 h-px w-full shrink-0 bg-border" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">Remove from this app</p>
          <p className="text-[13px] text-muted-foreground">Strand stops showing this device. Nothing on the device changes.</p>
        </div>
        <Button type="button" variant="destructive-outline" leadingIcon="trash-2" onClick={onRemove}>
          Remove device
        </Button>
      </div>
    </>
  )
}
