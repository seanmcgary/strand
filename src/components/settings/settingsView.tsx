import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import type { Device, WledInfo } from "../../../shared/apiTypes"
import { AdvancedSection } from "@/components/settings/advancedSection"
import { RemoveBlock } from "@/components/settings/deviceSection"
import { ReconnectView } from "@/components/settings/reconnectView"
import { Button } from "@/components/ui/button"
import { BACK_LINK, buttonClass } from "@/components/ui/buttonClass"
import { Icon } from "@/components/ui/icon"
import { Skeleton } from "@/components/ui/skeleton"
import { CARD } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { SECTIONS, sectionSummary, type FormSection, type SectionId } from "@/settings/sections"
import { formKey, type Reconnect, type SettingsDevice, type SettingsForm } from "@/store/slices/settings"

export const PANEL_CENTER = "flex flex-col items-center gap-3 px-6 py-14 text-center"
const OFFLINE_DEVICE_ROW = "Offline. You can still remove it from Strand."

export interface SettingsActions {
  loadConfig: (id: string) => unknown
  /** Opens the Remove dialog. */
  onAskRemove: () => void
  /** Ends the reconnect view: back to the Network form. */
  reconnectDone: () => unknown
  /** After the reconnect gave up: waits another 45 seconds. */
  keepWaiting: () => unknown
}

export interface SettingsViewProps {
  device: Device
  /** Online and not rebooting. */
  online: boolean
  /** At least 900 px wide: the list and the section side by side. */
  wide: boolean
  /** The section in the path, or null on `/settings`. */
  section: string | null
  info: WledInfo | null
  settings: SettingsDevice
  form: SettingsForm | null
  /** A Wi-Fi save's reconnect, any device's. This device's takes the place of the Network section. */
  reconnect: Reconnect | null
  actions: SettingsActions
  /** Each section's content. A section that is missing renders nothing. */
  sections: Partial<Record<SectionId, ReactNode>>
}

const settingsPath = (id: string) => `/devices/${encodeURIComponent(id)}/settings`

/** The Settings tab: the section list, and the open section (beside the list when wide). */
export function SettingsView(props: SettingsViewProps) {
  const { device, wide, section } = props
  const base = settingsPath(device.id)
  const known = SECTIONS.find((s) => s.id === section)
  if (section && !known) {
    return (
      <div className={cn(CARD, "p-6")}>
        <p className="font-medium">There&apos;s no settings section called &quot;{section}&quot;.</p>
        <Link to={base} className={buttonClass({ variant: "link", size: "inline" })}>
          Back to settings
        </Link>
      </div>
    )
  }
  if (!wide) {
    if (!known) return <SectionList {...props} active={null} />
    return (
      <div>
        <Link to={base} className={cn(BACK_LINK, "mb-2")}>
          <Icon name="arrow-left" />
          Settings
        </Link>
        <SectionView {...props} id={known.id} />
      </div>
    )
  }
  const active = known?.id ?? "device"
  return (
    <div className="grid grid-cols-[280px_minmax(0,1fr)] items-start gap-8">
      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+72px)]">
        <SectionList {...props} active={active} />
      </div>
      <div className="min-w-0">
        <SectionView {...props} id={active} />
      </div>
    </div>
  )
}

function SectionList({ device, online, info, settings, active }: SettingsViewProps & { active: SectionId | null }) {
  const cfg = settings.config.data
  return (
    <nav aria-label="Settings sections">
      <ul className="flex flex-col overflow-hidden rounded-lg border bg-card">
        {SECTIONS.map((s, i) => {
          // Advanced links to the device itself; Device keeps Remove, so a dead controller can go.
          const disabled = !online && s.id !== "advanced" && s.id !== "device"
          const isActive = active === s.id
          const text = disabled ? "Unavailable while offline" : !online && s.id === "device" ? OFFLINE_DEVICE_ROW : sectionSummary(s.id, cfg, info)
          const row = cn("flex min-h-[60px] items-center gap-3 px-3 py-2.5 transition-colors", i > 0 && "border-t", isActive ? "bg-accent" : "hover:bg-accent/60")
          const inner = (
            <>
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border [&_svg]:size-4",
                  isActive ? "border-primary/50 bg-primary/10 text-primary" : "bg-muted",
                )}
              >
                <Icon name={s.icon} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-medium">{s.title}</span>
                <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">
                  {text === null ? <Skeleton className="mt-1 h-3 w-40 max-w-full" /> : text}
                </span>
              </span>
              <Icon name="chevron-right" className="size-4 text-muted-foreground" />
            </>
          )
          return (
            <li key={s.id}>
              {disabled ? (
                <div aria-disabled="true" className={cn(row, "cursor-not-allowed opacity-50")}>
                  {inner}
                </div>
              ) : (
                <Link
                  to={`${settingsPath(device.id)}/${s.id}`}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(row, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring")}
                >
                  {inner}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function SectionView(props: SettingsViewProps & { id: SectionId }) {
  const { id, device, online, settings, form, sections } = props
  if (id === "advanced") return <AdvancedSection device={device} />
  if (id === "system") return <>{sections.system ?? null}</>
  if (id === "network" && props.reconnect?.deviceId === device.id) {
    return <ReconnectView device={device} reconnect={props.reconnect} onDone={() => props.actions.reconnectDone()} onKeepWaiting={() => props.actions.keepWaiting()} />
  }
  // A form section: a draft on screen stays there; the section disables its fields while the device is offline or the save runs.
  if (form?.key === formKey(device.id, id as FormSection)) return <>{sections[id] ?? null}</>
  const offline = (
    <>
      <OfflineSection />
      {id === "device" ? <RemoveBlock onRemove={props.actions.onAskRemove} /> : null}
    </>
  )
  const config = settings.config
  if (config.status === "error") {
    if (config.error?.code === "device_offline") return offline
    return <LoadErrorCard message={config.error?.message ?? ""} onRetry={() => props.actions.loadConfig(device.id)} />
  }
  return online ? <SectionSkeleton /> : offline
}

/** A form section while the device is offline and no draft is open. */
export function OfflineSection() {
  return (
    <div className={cn(CARD, PANEL_CENTER, "border-dashed py-12")}>
      <Icon name="wifi-off" className="size-5 text-muted-foreground" />
      <p className="font-medium">Settings are unavailable while the device is offline</p>
      <p className="max-w-sm text-sm text-muted-foreground">They&apos;ll load again as soon as it reconnects.</p>
    </div>
  )
}

/** A section while its data loads. */
export function SectionSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-4 w-72 max-w-full" />
      {[0, 1].map((i) => (
        <div key={i} className={cn(CARD, "flex flex-col gap-4 p-5")}>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  )
}

/** A section whose data failed to load for a reason other than the device being offline. */
export function LoadErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={cn(CARD, PANEL_CENTER, "py-12")}>
      <Icon name="triangle-alert" className="size-5 text-danger" />
      <p className="font-medium">Couldn&apos;t load the settings</p>
      {message ? <p className="max-w-sm text-sm text-muted-foreground">{message}</p> : null}
      <Button type="button" variant="outline" size="sm" leadingIcon="rotate-cw" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
