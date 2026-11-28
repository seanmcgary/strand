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
