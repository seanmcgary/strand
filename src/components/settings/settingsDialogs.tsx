import type { WifiNetwork } from "../../../shared/apiTypes"
import { DialogShell, Spinner } from "@/components/dialogShell"
import { SignalBars } from "@/components/settings/formParts"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export interface LeaveDialogProps {
  /** Stays on the section with the draft. Escape does the same. */
  onKeep: () => void
  /** Drops the draft and goes where the user was going. */
  onDiscard: () => void
  /** The link or tab the user tried to leave by. */
  returnFocus: () => HTMLElement | null
}

/** Asks before leaving a section with unsaved changes. */
export function LeaveDialog({ onKeep, onDiscard, returnFocus }: LeaveDialogProps) {
  return (
    <DialogShell
      title="Leave without saving?"
      description="Your changes in this section haven't been saved and will be lost."
      showCloseButton={false}
      returnFocus={returnFocus}
      onClose={onKeep}
    >
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onKeep}>
          Keep editing
        </Button>
        <Button type="button" variant="destructive" onClick={onDiscard}>
          Discard changes
        </Button>
      </DialogFooter>
    </DialogShell>
  )
}

export interface RemoveDialogProps {
  name: string
  /** The remove is in flight. */
  busy: boolean
  /** Closes the dialog. Escape does the same. */
  onCancel: () => void
  onRemove: () => void
  /** The "Remove device" button. */
  returnFocus: () => HTMLElement | null
}

/** Asks before removing a device from Strand. */
export function RemoveDialog({ name, busy, onCancel, onRemove, returnFocus }: RemoveDialogProps) {
  return (
    <DialogShell
      title={`Remove ${name} from Strand?`}
      description="Nothing on the device changes. Its lights, settings and presets stay as they are, and other apps can still control it. You can add it back any time from Add device. Its scenes and looks in Strand are deleted."
      showCloseButton={false}
      returnFocus={returnFocus}
      onClose={onCancel}
    >
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={onRemove}>
          {busy ? <Spinner /> : null}
          Remove
        </Button>
      </DialogFooter>
    </DialogShell>
  )
}

export interface CopyDialogProps {
  /** The text the browser would not copy. */
  text: string
  onClose: () => void
  /** The control that asked for the copy. */
  returnFocus: () => HTMLElement | null
}

/** Shows text in a box to select, for a browser that blocked the clipboard. */
export function CopyDialog({ text, onClose, returnFocus }: CopyDialogProps) {
  return (
    <DialogShell
      title="Copy this text"
      description="Your browser blocked copying. Select the text and copy it with your keyboard, or long-press on a phone."
      returnFocus={returnFocus}
      onClose={onClose}
    >
      <textarea
        readOnly
        rows={Math.min(12, text.split("\n").length + 1)}
        aria-label="Text to copy"
        className="w-full rounded-md border bg-muted/40 p-3 font-mono text-xs"
        value={text}
      />
    </DialogShell>
  )
}

export interface ConfirmLedDialogProps {
  /** One line per change, from `diffLines`. */
  lines: string[]
  /** Closes the dialog and keeps the draft. Escape does the same. */
  onKeep: () => void
  onSave: () => void
  /** The Save button. */
  returnFocus: () => HTMLElement | null
}

/** Asks before a save that re-creates the LED outputs, with what changes. */
export function ConfirmLedDialog({ lines, onKeep, onSave, returnFocus }: ConfirmLedDialogProps) {
  return (
    <DialogShell
      title="Save LED hardware?"
      description="Saving re-creates the LED outputs. Segments may be adjusted to fit."
      showCloseButton={false}
      returnFocus={returnFocus}
      onClose={onKeep}
    >
      <ul className="flex flex-col gap-1.5 rounded-md border bg-muted/40 p-3 text-sm tabular-nums">
        {lines.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden="true" className="text-muted-foreground">
              ·
            </span>
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-muted-foreground">No reboot needed. The lights may blink once.</p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onKeep}>
          Keep editing
        </Button>
        <Button type="button" onClick={onSave}>
          Save outputs
        </Button>
      </DialogFooter>
    </DialogShell>
  )
}

export interface ConfirmReconnectDialogProps {
  /** The access point the device opens when it can't join, as the save leaves it. */
  apName: string
  /** Closes the dialog and keeps the draft. Escape does the same. */
  onCancel: () => void
  onSave: () => void
  /** The Save button. */
  returnFocus: () => HTMLElement | null
}

/** Asks before a Wi-Fi save that drops the device off the network. */
export function ConfirmReconnectDialog({ apName, onCancel, onSave, returnFocus }: ConfirmReconnectDialogProps) {
  return (
    <DialogShell
      title="Save and reconnect?"
      description={`Changing Wi-Fi settings may disconnect this device. If the new settings are wrong, the device opens its own access point (${apName}) so you can fix it.`}
      showCloseButton={false}
      returnFocus={returnFocus}
      onClose={onCancel}
    >
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={onSave}>
          Save &amp; reconnect
        </Button>
      </DialogFooter>
    </DialogShell>
  )
}

export interface ConfirmRebootSaveDialogProps {
  /** Closes the dialog and keeps the draft. Escape does the same. */
  onCancel: () => void
  /** Saves; the changes wait for the next reboot. */
  onSave: () => void
  onSaveAndReboot: () => void
  /** The Save button. */
  returnFocus: () => HTMLElement | null
}

/** Asks whether a save whose changes need a reboot reboots now. */
export function ConfirmRebootSaveDialog({ onCancel, onSave, onSaveAndReboot, returnFocus }: ConfirmRebootSaveDialogProps) {
  return (
    <DialogShell
      title="These changes apply after a reboot"
      description="Save now and reboot later, or reboot right away. Lights turn off for about 10 seconds while it restarts."
      showCloseButton={false}
      returnFocus={returnFocus}
      onClose={onCancel}
    >
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="secondary" onClick={onSave}>
          Save
        </Button>
        <Button type="button" onClick={onSaveAndReboot}>
          Save &amp; reboot
        </Button>
      </DialogFooter>
    </DialogShell>
  )
}

const SCAN_ROW =
  "flex h-auto min-h-12 w-full items-center justify-start gap-3 whitespace-normal rounded-md px-2 py-2 text-left font-normal hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"

export interface ScanDialogProps {
  /** The networks found, strongest first; null while scanning or after an error. */
  nets: WifiNetwork[] | null
  /** The scan's error message. */
  error: string | null
  /** Why open networks can't be picked for this entry, if they can't. */
  openReason?: string
  onRescan: () => void
  onPick: (net: WifiNetwork) => void
  /** Closes the dialog. Escape does the same. */
  onClose: () => void
  /** The Scan button, or the password field after a pick that needs one. */
  returnFocus: () => HTMLElement | null
}

/** The networks a device can hear, to fill in a Wi-Fi entry's name. */
export function ScanDialog({ nets, error, openReason, onRescan, onPick, onClose, returnFocus }: ScanDialogProps) {
  const busy = !nets && !error
  return (
    <DialogShell title="Choose a network" description="Networks this device can hear right now." returnFocus={returnFocus} onClose={onClose}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-muted-foreground" aria-live="polite">
          {nets ? `${nets.length} networks` : busy ? "Scanning… this takes a few seconds." : ""}
        </span>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRescan}>
          <Icon name="rotate-cw" className={cn("size-4", busy && "motion-safe:animate-spin")} />
          Scan again
        </Button>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <ul className="-mx-2 flex flex-col">
        {nets
          ? nets.map((n, i) => {
              const fiveG = n.channel > 14
              return (
                <li key={`${i}:${n.ssid}`}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="inline"
                    className={SCAN_ROW}
                    disabled={fiveG}
                    reason={!fiveG && n.enc === 0 ? openReason : undefined}
                    onClick={() => onPick(n)}
                  >
                    <SignalBars rssi={n.rssi} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{n.ssid}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {fiveG ? "5 GHz · not supported by this chip" : `Channel ${n.channel} · ${n.rssi} dBm`}
                      </span>
                    </span>
                    {n.enc > 0 ? (
                      <span role="img" aria-label="Secured">
                        <Icon name="lock" className="size-4 text-muted-foreground" />
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Open</span>
                    )}
                  </Button>
                </li>
              )
            })
          : busy
            ? [0, 1, 2, 3].map((k) => (
                <li key={k} className="flex items-center gap-3 px-2 py-3">
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-12" />
                </li>
              ))
            : null}
      </ul>
      <p className="text-[13px] text-muted-foreground">Hidden network? Close this and type its name.</p>
    </DialogShell>
  )
}
