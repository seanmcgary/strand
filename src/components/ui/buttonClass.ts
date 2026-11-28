import { cn } from "@/lib/utils"

export const BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"

export const VARIANTS = {
  default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
  destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
  outline: "border border-input bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground",
  secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
  ghost: "hover:bg-accent hover:text-accent-foreground",
  link: "text-foreground underline-offset-4 hover:underline",
  "destructive-outline": "border border-danger/50 text-danger shadow-sm hover:bg-danger/10",
  "destructive-ghost": "text-danger hover:bg-danger/10",
}

export const SIZES = {
  default: "h-10 px-4 py-2",
  sm: "h-9 rounded-md px-3",
  lg: "h-11 rounded-md px-6",
  icon: "h-10 w-10",
  "icon-sm": "h-8 w-8",
  inline: "h-auto p-0",
}

/** The button's classes, for a link that looks like a button. */
export function buttonClass({ variant = "default", size = "default", className }: { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES; className?: string } = {}) {
  return cn(BASE, VARIANTS[variant], SIZES[size], className)
}

/** The "back" link at the top of a page: a small ghost button pulled left into the gutter. */
export const BACK_LINK = buttonClass({ variant: "ghost", size: "sm", className: "-ml-3 text-muted-foreground" })
