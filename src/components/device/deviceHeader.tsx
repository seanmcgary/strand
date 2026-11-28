import { Link } from "react-router-dom"
import type { Device } from "../../../shared/apiTypes"
import { badgeClass } from "@/components/ui/badgeClass"
import { Icon } from "@/components/ui/icon"
import { BACK_LINK } from "@/components/ui/buttonClass"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn, relativeTime } from "@/lib/utils"
import type { DevicePower } from "@/store/slices/devicePage"

/** "Online", or "Offline · last seen …", with a status dot. */
export function StatusText({ device, now }: { device: Device; now: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
      <span
        aria-hidden="true"
        className={
          device.online
            ? "inline-block h-2 w-2 shrink-0 rounded-full bg-success shadow-[0_0_0_3px_hsl(var(--success)/0.18)]"
            : "inline-block h-2 w-2 shrink-0 rounded-full bg-muted-foreground/60"
        }
      />
      {device.online ? "Online" : `Offline · last seen ${device.lastSeen ? relativeTime(device.lastSeen, now) : "never"}`}
    </span>
  )
}

export interface DeviceHeaderProps {
  device: Device
  /** Null while the state loads. */
  power: DevicePower | null
  rebooting: boolean
  now: number
  onPower: (on: boolean) => void
  /** Opens the PIN dialog; the "Settings locked" badge shows while the device asks for its PIN. */
  onUnlock: () => void
}

export const UNLOCK_BADGE_ID = "settings-locked"
const UNLOCK_TIP = "Enter the PIN to unlock settings for 15 minutes"

function UnlockBadge({ onUnlock }: { onUnlock: () => void }) {
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            id={UNLOCK_BADGE_ID}
            className={badgeClass("info", "cursor-pointer hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}
            aria-describedby={`${UNLOCK_BADGE_ID}-tip`}
            onClick={onUnlock}
          >
            <Icon name="lock" />
            Settings locked
          </button>
        </TooltipTrigger>
        <TooltipContent>{UNLOCK_TIP}</TooltipContent>
      </Tooltip>
      <span id={`${UNLOCK_BADGE_ID}-tip`} className="sr-only">
        {UNLOCK_TIP}
      </span>
    </>
  )
}

/** The back link, the device's name (with "Settings locked" while it asks for its PIN), status and host, and its power switch while it is online. */
export function DeviceHeader({ device, power, rebooting, now, onPower, onUnlock }: DeviceHeaderProps) {
  const online = device.online && !rebooting
  return (
    <>
      <Link to="/" className={cn(BACK_LINK, "mb-2")}>
        <Icon name="arrow-left" />
        Devices
      </Link>
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight">{device.name}</h1>
            {device.pinLocked ? <UnlockBadge onUnlock={onUnlock} /> : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {rebooting ? (
              <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
                <Icon name="loader-circle" className="size-3.5 motion-safe:animate-spin" />
                Rebooting…
              </span>
            ) : (
              <StatusText device={device} now={now} />
            )}
            <span className="font-mono text-xs text-muted-foreground">{device.host}</span>
          </div>
        </div>
        {online ? (
          power ? (
            <div className="mt-1 flex items-center gap-2">
              <span className="hidden text-[13px] text-muted-foreground sm:inline">{power.on ? "On" : "Off"}</span>
              <Switch
                checked={power.on}
                aria-label={`Turn ${device.name} ${power.on ? "off" : "on"}`}
                onCheckedChange={onPower}
              />
            </div>
          ) : (
            <Skeleton className="mt-1 h-6 w-11 rounded-full" />
          )
        ) : null}
      </div>
    </>
  )
}
