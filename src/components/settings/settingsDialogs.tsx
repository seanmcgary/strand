import { DialogShell } from "@/components/dialogShell"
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
