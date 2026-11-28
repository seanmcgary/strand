import { cn } from "@/lib/utils"

const PROGRESS = "relative h-2 w-full overflow-hidden rounded-full bg-secondary"
const PROGRESS_INDICATOR = "h-full bg-foreground/70 transition-all"

export interface ProgressBarProps {
  /** 0 to 100; values outside are clamped. */
  pct: number
  /** The filled part's classes, in place of the default. */
  indicator?: string
  className?: string
  /** With a label the bar is an image with that name; without one it is decoration. */
  label?: string
}

export function ProgressBar({ pct, indicator = PROGRESS_INDICATOR, className, label }: ProgressBarProps) {
  const width = Math.max(0, Math.min(100, pct))
  return (
    <div className={cn(PROGRESS, className)} {...(label ? { role: "img", "aria-label": label } : {})}>
      <div className={indicator} style={{ width: `${width}%` }} />
    </div>
  )
}
