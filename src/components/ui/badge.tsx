import type { ComponentProps } from "react"
import { badgeClass, type BadgeVariant } from "@/components/ui/badgeClass"

export interface BadgeProps extends ComponentProps<"span"> {
  variant?: BadgeVariant
}

export function Badge({ variant = "default", className, ...props }: BadgeProps) {
  return <span data-slot="badge" className={badgeClass(variant, className)} {...props} />
}
