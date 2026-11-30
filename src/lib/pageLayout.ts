import { cn } from "@/lib/utils"

/** The design's horizontal gutter: 16 px, or the safe area when it is wider. */
export const GUTTER = "pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))]"

/** The design's page container. Pass the top padding; `extra` adds classes (a narrower `max-w-*` wins). */
export const page = (pt: string, extra = "") => cn("mx-auto w-full max-w-6xl pb-28", pt, GUTTER, extra)
