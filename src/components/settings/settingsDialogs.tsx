import { DialogShell, Spinner } from "@/components/dialogShell"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"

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
