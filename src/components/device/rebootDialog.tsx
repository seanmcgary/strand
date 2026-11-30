import { CancelButton, DialogShell } from "@/components/dialogShell"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"

export interface RebootDialogProps {
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Reboots the device now. */
  onReboot: () => void
  /** The control that opened the dialog. */
  returnFocus: () => HTMLElement | null
}

/** Asks before rebooting the device. */
export function RebootDialog({ name, open, onOpenChange, onReboot, returnFocus }: RebootDialogProps) {
  if (!open) return null
  return (
    <DialogShell
      title={`Reboot ${name}?`}
      description="Lights will turn off for about 10 seconds while it restarts."
      showCloseButton={false}
      returnFocus={returnFocus}
      onClose={() => onOpenChange(false)}
    >
      <DialogFooter>
        <CancelButton />
        <Button type="button" onClick={onReboot}>
          Reboot
        </Button>
      </DialogFooter>
    </DialogShell>
  )
}
