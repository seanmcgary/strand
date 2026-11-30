import type { DiscoveredDevice } from "../../../shared/apiTypes"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { CARD } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { archLabel } from "@/settings/format"

export interface ResultCardProps {
  found: DiscoveredDevice
  /** The visible button text: "Add", or "Add this device". */
  label: string
  /** The MAC of the device being added, or null when no add is running. */
  adding: string | null
  onAdd: (found: DiscoveredDevice) => void
}

const SEP = (
  <span aria-hidden="true">·</span>
)

/** A device that discovery or a probe found, with the button that adds it. */
export function ResultCard({ found, label, adding, onAdd }: ResultCardProps) {
  const busy = adding === found.mac
  return (
    <div className={cn(CARD, found.alreadyAdded && "bg-card/50")}>
      <div className="flex items-center gap-3 p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("font-semibold", found.alreadyAdded && "text-muted-foreground")}>{found.name}</span>
            {found.alreadyAdded ? (
              <Badge variant="outline">
                <Icon name="check" />
                Added
              </Badge>
            ) : null}
          </div>
          <p className="flex flex-wrap gap-x-2 text-[13px] tabular-nums text-muted-foreground">
            <span className="font-mono">{found.ip}</span>
            {SEP}
            <span>WLED {found.ver}</span>
            {SEP}
            <span>{found.ledCount} LEDs</span>
            {SEP}
            <span>{archLabel(found.arch)}</span>
          </p>
          {found.name === "WLED" && !found.alreadyAdded ? (
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Icon name="info" size={14} />
              Still has its factory name. You can rename it after adding.
            </p>
          ) : null}
        </div>
        {found.alreadyAdded ? null : (
          <Button size="sm" aria-label={`${label} ${found.name}`} disabled={adding !== null} onClick={() => onAdd(found)}>
            {busy ? <Icon name="loader-circle" className="motion-safe:animate-spin" /> : <Icon name="plus" />}
            {label}
          </Button>
        )}
      </div>
    </div>
  )
}
