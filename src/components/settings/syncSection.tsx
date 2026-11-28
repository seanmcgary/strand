import { compose, withState } from "recompose"
import type { Device } from "../../../shared/apiTypes"
import { CheckRow, Disclosure, SaveBar, SectionHead, SettingsCard, SwitchRow, ToggleChip } from "@/components/settings/formParts"
import { Icon } from "@/components/ui/icon"
import type { IconName } from "@/components/ui/iconPaths"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { FORM_MESSAGE } from "@/lib/dialogStyles"
import { GROUPS, syncErrors, syncRows, type SyncDraft, type SyncOther, type SyncRow } from "@/settings/syncModel"

/** Another device in Strand and its config, once read (null while it loads, when it is offline, or when the read `failed`). */
export type SyncPeer = SyncOther

export interface SyncSectionProps {
  device: Device
  draft: SyncDraft
  /** The other devices in Strand, for the "Devices in sync" preview. */
  others: SyncPeer[]
  /** The draft differs from what the device has. */
  dirty: boolean
  saving: boolean
  /** Saving, or the device is offline: the fields are disabled. */
  disabled: boolean
  /** Why Save waits, while the device is offline or rebooting. */
  blockedReason?: string
  onChange: (draft: SyncDraft) => void
  onSave: () => void
  onDiscard: () => void
}

interface Local {
  /** The Advanced disclosure under Receive is open. */
  adv: boolean
  setAdv: (v: boolean) => void
}

const APPLIES = [
  ["bri", "Brightness"],
  ["col", "Colors"],
  ["fx", "Effects"],
  ["pal", "Palette"],
] as const

/** Eight toggle chips for a sync group mask: bit n-1 is group n. */
function GroupChips({ which, mask, label, error, onToggle }: { which: "send" | "recv"; mask: number; label: string; error: string; onToggle: (g: number) => void }) {
  const labelId = `${which}-grp-label`
  const msgId = `${which}-grp-msg`
  return (
    <div className="flex flex-col gap-2.5">
      <span id={labelId} className="text-sm font-medium">
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} aria-describedby={error ? msgId : undefined} className="grid grid-cols-8 gap-1.5 sm:flex sm:flex-wrap">
        {GROUPS.map((g) => (
          <ToggleChip key={g} pressed={!!(mask & (1 << (g - 1)))} label={`Group ${g}`} onClick={() => onToggle(g)} className="h-11 min-w-0 px-0 tabular-nums sm:w-11">
            {g}
          </ToggleChip>
        ))}
      </div>
      {error ? (
        <p id={msgId} role="alert" className={FORM_MESSAGE}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

function SyncSectionView({ device, draft, others, dirty, saving, disabled, blockedReason, onChange, onSave, onDiscard, adv, setAdv }: SyncSectionProps & Local) {
  const errors = syncErrors(draft)
  const errorCount = Object.values(errors).filter(Boolean).length
  const send = (v: Partial<SyncDraft["send"]>) => onChange({ ...draft, send: { ...draft.send, ...v } })
  const recv = (v: Partial<SyncDraft["recv"]>) => onChange({ ...draft, recv: { ...draft.recv, ...v } })
  return (
    <div>
      <SectionHead
        title="Sync"
        description="WLED devices on the same network can mirror each other's changes using sync groups. Changes here apply right away, with no reboot."
      />
      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0 disabled:opacity-70">
        <SettingsCard title="Send">
          <SwitchRow
            id="send-en"
            label="Send changes to other devices"
            description="This is the setting at boot. The quick sync toggle on the control screen only changes it until the next reboot."
            control={<Switch id="send-en" checked={draft.send.en} disabled={disabled} onCheckedChange={(en) => send({ en })} />}
          />
          {draft.send.en ? (
            <>
              <SwitchRow
                id="send-dir"
                label="When changed from the app or API"
                control={<Switch id="send-dir" checked={draft.send.dir} disabled={disabled} onCheckedChange={(dir) => send({ dir })} />}
              />
              <SwitchRow
                id="send-btn"
                label="When a button or IR remote is used"
                control={<Switch id="send-btn" checked={draft.send.btn} disabled={disabled} onCheckedChange={(btn) => send({ btn })} />}
              />
              <GroupChips which="send" mask={draft.send.grp} label="Send to groups" error={errors.sendGrp} onToggle={(g) => send({ grp: draft.send.grp ^ (1 << (g - 1)) })} />
            </>
          ) : null}
        </SettingsCard>
        <SettingsCard title="Receive">
          <SwitchRow
            id="recv-on"
            label="Receive changes from other devices"
            control={<Switch id="recv-on" checked={draft.recvOn} disabled={disabled} onCheckedChange={(recvOn) => onChange({ ...draft, recvOn })} />}
          />
          {draft.recvOn ? (
            <>
              <GroupChips which="recv" mask={draft.recv.grp} label="Listen to groups" error={errors.recvGrp} onToggle={(g) => recv({ grp: draft.recv.grp ^ (1 << (g - 1)) })} />
              <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
                <legend className="mb-3 text-sm font-medium">Apply</legend>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {APPLIES.map(([k, label]) => (
                    <CheckRow key={k} id={`recv-${k}`} label={label} checked={draft.recv[k]} onChange={(on) => recv({ [k]: on })} />
                  ))}
                </div>
              </fieldset>
              <Disclosure open={adv} onToggle={() => setAdv(!adv)} label="Advanced">
                <SwitchRow
                  id="recv-seg"
                  label="Apply segment options"
                  description="Mirror per-segment settings like effect speed and mirroring."
                  control={<Switch id="recv-seg" checked={draft.recv.seg} disabled={disabled} onCheckedChange={(seg) => recv({ seg })} />}
                />
                <SwitchRow
                  id="recv-sb"
                  label="Apply segment bounds"
                  description="Copy where each segment starts and stops. Only useful when the strips match."
                  control={<Switch id="recv-sb" checked={draft.recv.sb} disabled={disabled} onCheckedChange={(sb) => recv({ sb })} />}
                />
              </Disclosure>
            </>
          ) : null}
        </SettingsCard>
        <SyncPreview name={device.name} draft={draft} others={others} />
      </fieldset>
      <SaveBar
        dirty={dirty}
        saving={saving}
        errorCount={errorCount}
        blocked={blockedReason}
        onSave={onSave}
        onDiscard={onDiscard}
      />
    </div>
  )
}

/** Settings › Sync: the groups this device sends to and listens to, what it applies, and who shares a group with it. */
export const SyncSection = compose<SyncSectionProps & Local, SyncSectionProps>(withState("adv", "setAdv", false))(SyncSectionView)

const ROW_ICONS: Record<Exclude<SyncRow["kind"], "checking">, IconName> = {
  both: "arrow-left-right",
  out: "arrow-right",
  in: "arrow-left",
  offline: "wifi-off",
  unknown: "wifi-off",
}

/** Who mirrors whom, from every other device's groups and this one's draft (so it shows unsaved changes). */
export function SyncPreview({ name, draft, others }: { name: string; draft: SyncDraft; others: SyncPeer[] }) {
  const rows = syncRows(name, draft, others)
  return (
    <SettingsCard title="Devices in sync" description="Other devices in Strand that share a group with this one, including unsaved changes.">
      {rows.length ? (
        <ul className="-my-1 flex flex-col divide-y">
          {rows.map((r, i) => (
            <li key={`${i}:${r.name}`} className="flex items-center gap-3 py-2.5">
              {r.kind === "checking" ? (
                <Skeleton className="h-4 w-4 shrink-0" />
              ) : (
                <Icon name={ROW_ICONS[r.kind]} className={r.kind === "offline" || r.kind === "unknown" ? "size-4 shrink-0 text-muted-foreground" : "size-4 shrink-0 text-primary"} />
              )}
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{r.name}</span>
                <span className="text-muted-foreground"> · {r.text}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No other devices in Strand share a sync group with {name}.</p>
      )}
    </SettingsCard>
  )
}
