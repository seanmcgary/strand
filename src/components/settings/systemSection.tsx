import { compose, lifecycle, withState } from "recompose"
import type { Device, WledInfo } from "../../../shared/apiTypes"
import { Spinner } from "@/components/dialogShell"
import { OfflineSection, PANEL_CENTER } from "@/components/settings/settingsView"
import { OFFLINE_REASON, SectionHead } from "@/components/settings/formParts"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { ProgressBar } from "@/components/ui/progressBar"
import { Skeleton } from "@/components/ui/skeleton"
import { CARD } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { diagnosticsText, systemRows } from "@/settings/sections"

/** How often the info is read again while the section is open. */
const REFRESH_MS = 10_000
const ROW = "flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"

export interface SystemSectionProps {
  device: Device
  /** The device answers: it is online and not rebooting. */
  online: boolean
  /** A reboot was sent and the device has not answered since. */
  rebooting: boolean
  info: WledInfo | null
  /** When `info` was read, in ms. */
  infoAt: number | null
  /** Reads the info again. */
  onRefresh: () => void
  /** Asks whether to reboot. */
  onAskReboot: () => void
  /** Puts `text` on the clipboard; `what` names it in the toast. */
  onCopy: (text: string, what: string) => void
}

interface ClockProps {
  /** The time the uptime is measured to; it moves every second. */
  now: number
  setNow: (v: number) => void
}

/** The device's uptime now: what it was when the info was read, plus the time since. */
const uptimeNow = (info: WledInfo, infoAt: number | null, now: number) => info.uptime + (infoAt === null ? 0 : Math.max(0, Math.floor((now - infoAt) / 1000)))

function Rows({ info, uptime, onCopy }: { info: WledInfo; uptime: number; onCopy: SystemSectionProps["onCopy"] }) {
  return (
    <>
      {systemRows(info, uptime).map(([k, v], i) => (
        <div key={k} className={cn(ROW, i > 0 && "border-t")}>
          <dt className="text-[13px] text-muted-foreground">{k}</dt>
          <dd className="m-0 text-sm tabular-nums sm:text-right">
            {k === "IP address" ? (
              <span className="inline-flex items-center gap-1">
                <span className="font-mono">{v}</span>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Copy IP address" onClick={() => onCopy(v, "IP address")}>
                  <Icon name="copy" />
                </Button>
              </span>
            ) : k === "MAC address" ? (
              <span className="font-mono">{v}</span>
            ) : k === "Storage" ? (
              <span className="flex items-center gap-3 sm:justify-end">
                <ProgressBar pct={(info.fs.u / info.fs.t) * 100} className="h-1.5 w-28" label="Storage used" />
                {v}
              </span>
            ) : (
              v
            )}
          </dd>
        </div>
      ))}
    </>
  )
}

function SystemSectionView({ device, online, rebooting, info, infoAt, now, onAskReboot, onCopy }: SystemSectionProps & ClockProps) {
  let body
  if (rebooting) {
    body = (
      <div role="status" aria-live="polite" className={cn(CARD, PANEL_CENTER)}>
        <Spinner />
        <p className="text-lg font-semibold">Rebooting…</p>
        <p className="text-sm text-muted-foreground">Waiting for {device.name} to answer again. This takes about 10 seconds.</p>
      </div>
    )
  } else if (!online && !info) {
    body = <OfflineSection />
  } else {
    const uptime = info ? uptimeNow(info, infoAt, now) : 0
    body = (
      <div className="flex flex-col gap-4">
        <dl className={cn(CARD, "m-0")}>
          {info ? (
            <Rows info={info} uptime={uptime} onCopy={onCopy} />
          ) : (
            Array.from({ length: 10 }, (_, i) => (
              <div key={i} className={cn(ROW, i > 0 && "border-t")}>
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-40" />
              </div>
            ))
          )}
        </dl>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" leadingIcon="power" reason={online ? undefined : OFFLINE_REASON} onClick={onAskReboot}>
            Reboot device
          </Button>
          <Button
            type="button"
            variant="outline"
            leadingIcon="clipboard-copy"
            reason={info ? undefined : "Waiting for the device's info."}
            onClick={() => info && onCopy(diagnosticsText(device.name, info, uptime, new Date().toISOString()), "Diagnostics")}
          >
            Copy diagnostics
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div>
      <SectionHead title="System" description="What this controller is running, refreshed every 10 seconds." />
      {body}
    </div>
  )
}

/** Settings › System: what the controller is running. Read only. The uptime ticks every second, and the info is read again every 10 seconds while the device is online. */
export const SystemSection = compose<SystemSectionProps & ClockProps, SystemSectionProps>(
  withState("now", "setNow", () => Date.now()),
  lifecycle<SystemSectionProps & ClockProps, SystemSectionProps, { tick?: ReturnType<typeof setInterval>; refresh?: ReturnType<typeof setInterval> }>({
    componentDidMount() {
      this.tick = setInterval(() => this.props.setNow(Date.now()), 1000)
      this.refresh = setInterval(() => {
        if (this.props.online) this.props.onRefresh()
      }, REFRESH_MS)
    },
    componentWillUnmount() {
      clearInterval(this.tick)
      clearInterval(this.refresh)
    },
  }),
)(SystemSectionView)
