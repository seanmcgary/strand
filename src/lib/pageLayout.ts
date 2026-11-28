import { GUTTER } from "@/components/appHeader"
import { cn } from "@/lib/utils"

/** The design's page container. Pass the top padding; `extra` adds classes (a narrower `max-w-*` wins). */
export const page = (pt: string, extra = "") => cn("mx-auto w-full max-w-6xl pb-28", pt, GUTTER, extra)
