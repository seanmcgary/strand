import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import type { IconName } from "@/components/ui/iconPaths"
import { cn } from "@/lib/utils"

export interface DialogShellProps {
  onClose: () => void
  title: string
  /** An icon in a circle above the title. */
  icon?: IconName
  /** The dialog's max width; `max-w-md` when absent. */
  width?: string
  description?: string
  /** The control that opened the dialog, which gets focus back when it closes. */
  returnFocus: () => HTMLElement | null
  /** The control that takes focus when the dialog opens; the first focusable control when it is absent or finds none. */
  initialFocus?: () => HTMLElement | null
  /** A confirm dialog has no close button; Cancel is its first control. */
  showCloseButton?: boolean
  children?: React.ReactNode
}

/** An open dialog that returns focus to the control `returnFocus` finds. */
export function DialogShell({ onClose, title, icon, width, description, returnFocus, initialFocus, showCloseButton = true, children }: DialogShellProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn("max-w-md", width)}
        showCloseButton={showCloseButton}
        {...(description ? {} : { "aria-describedby": undefined })}
        onOpenAutoFocus={(e) => {
          const el = initialFocus?.()
          if (!el) return
          e.preventDefault()
          el.focus()
        }}
        onCloseAutoFocus={(e) => {
          const el = returnFocus()
          if (!el) return
          e.preventDefault()
          el.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {icon ? (
              <span className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                <Icon name={icon} className="size-5" />
              </span>
            ) : null}
            {title}
          </DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

export function Spinner() {
  return <Icon name="loader-circle" className="motion-safe:animate-spin" />
}

/** Closes the dialog through its `onClose`. */
export const CancelButton = ({ label = "Cancel" }: { label?: string }) => (
  <DialogClose asChild>
    <Button type="button" variant="outline">
      {label}
    </Button>
  </DialogClose>
)
