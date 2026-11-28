import { Link } from "react-router-dom"
import { briToPct } from "../../../shared/brightness"
import type { Device } from "../../../shared/apiTypes"
import { StatusText } from "@/components/device/deviceHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Skeleton } from "@/components/ui/skeleton"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { CARD } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import type { DevicePower } from "@/store/slices/devicePage"

const DEVICE_CARD = cn(CARD, "relative transition-colors hover:border-foreground/20")
/** The device name link. Its `after:` overlay makes the whole card a link; the controls sit above it with `z-10`. */
const CARD_LINK =
  "truncate text-[15px] font-semibold after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"

/** A small lamp that glows with the device's brightness. */
export function Lamp({ on, bri, online, dim = false }: { on: boolean; bri: number; online: boolean; dim?: boolean }) {
  const lit = online && on
  const strength = lit ? 0.25 + (bri / 255) * 0.75 : 0
  return (
    <span aria-hidden="true" className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-muted", dim && "opacity-60")}>
      <span
        className="absolute inset-0 rounded-full transition-opacity duration-300"
        style={{ opacity: strength.toFixed(2), background: "radial-gradient(circle,hsl(var(--glow)/.95) 0%,hsl(var(--glow)/.35) 45%,transparent 72%)" }}
      />
      <span className={cn("relative h-2.5 w-2.5 rounded-full transition-colors", lit ? "bg-glow" : "bg-muted-foreground/40")} />
    </span>
  )
}

export function LockBadge() {
  return (
    <Badge variant="info">
      <Icon name="lock" />
      Settings locked
    </Badge>
  )
}

function CardHeading({ device, now, muted = false }: { device: Device; now: number; muted?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <Link to={`/devices/${encodeURIComponent(device.id)}`} className={cn(CARD_LINK, muted && "text-muted-foreground")}>
          {device.name}
        </Link>
        {device.pinLocked ? (
          <span className="relative z-10">
            <LockBadge />
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
        <StatusText device={device} now={now} />
        <span className="truncate font-mono text-xs text-muted-foreground">{device.host}</span>
      </div>
    </div>
  )
}

export interface OnlineCardProps {
  device: Device
  /** Null while the device's state loads. */
  power: DevicePower | null
  /** The brightness being dragged, not yet sent; undefined when no drag is in progress. */
  briDrag: number | undefined
  onPower: (id: string, on: boolean) => void
  onBriDrag: (id: string, bri: number) => void
  onBriCommit: (id: string, bri: number) => void
}

/** An online device: lamp, name link, status, power switch and a brightness slider. */
export function OnlineCard({ device, power, briDrag, onPower, onBriDrag, onBriCommit }: OnlineCardProps) {
  const bri = briDrag ?? power?.bri ?? 128
  return (
    <article className={DEVICE_CARD}>
      <div className="flex items-center gap-3 p-4 pb-3">
        <Lamp on={power?.on ?? false} bri={bri} online />
        {/* An online device shows no last-seen time, so `now` is unused. */}
        <CardHeading device={device} now={0} />
        <div className="relative z-10">
          {power ? (
            <Switch checked={power.on} aria-label={`Turn ${device.name} ${power.on ? "off" : "on"}`} onCheckedChange={(on) => onPower(device.id, on)} />
          ) : (
            <Skeleton className="h-6 w-11 rounded-full" />
          )}
        </div>
      </div>
      <div className="relative z-10 mx-4 mb-3 flex items-center gap-3">
        <Icon name="sun" className={cn("size-4", power?.on ? "text-foreground" : "text-muted-foreground")} />
        {power ? (
          <Slider value={bri} aria-label={`${device.name} brightness`} onValueChange={(v) => onBriDrag(device.id, v)} onValueCommit={(v) => onBriCommit(device.id, v)} />
        ) : (
          <Skeleton className="h-1.5 flex-1" />
        )}
        <span className="w-10 shrink-0 text-right text-[13px] tabular-nums text-muted-foreground">{power ? `${briToPct(bri)}%` : ""}</span>
      </div>
    </article>
  )
}

export interface OfflineCardProps {
  device: Device
  now: number
  /** This device's Retry is in flight. */
  retrying: boolean
  onRetry: (id: string) => void
}

/** An offline device: a dim lamp, when it was last seen, and Retry. */
export function OfflineCard({ device, now, retrying, onRetry }: OfflineCardProps) {
  return (
    <article className={cn(DEVICE_CARD, "bg-card/50")}>
      <div className="flex items-center gap-3 p-4">
        <Lamp on={false} bri={0} online={false} dim />
        <CardHeading device={device} now={now} muted />
        <Button type="button" variant="outline" size="sm" className="relative z-10" disabled={retrying} onClick={() => onRetry(device.id)}>
          <Icon name={retrying ? "loader-circle" : "rotate-cw"} className={retrying ? "motion-safe:animate-spin" : undefined} />
          Retry
        </Button>
        <Icon name="chevron-right" className="hidden size-4 text-muted-foreground sm:block" />
      </div>
    </article>
  )
}

/** The card shown when the device list cannot be read. */
export function DevicesLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={`${CARD} flex flex-col items-center gap-3 px-6 py-12 text-center`}>
      <Icon name="triangle-alert" className="size-5 text-danger" />
      <p className="font-medium">Couldn&apos;t load your devices</p>
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      <Button type="button" variant="outline" size="sm" leadingIcon="rotate-cw" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
