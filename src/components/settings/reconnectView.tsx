import { compose, lifecycle, withState } from "recompose"
import type { Device } from "../../../shared/apiTypes"
import { PANEL_CENTER } from "@/components/settings/settingsView"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { ProgressBar } from "@/components/ui/progressBar"
import { CARD } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { elapsed } from "@/settings/format"
import type { Reconnect } from "@/store/slices/settings"

/** How long the view waits before it says the device hasn't come back, in seconds. */
const GIVE_UP_S = 45
const PANEL_ID = "reconnect-panel"

export interface ReconnectViewProps {
  device: Device
  reconnect: Reconnect
  /** Done and Back to settings: back to the Network form. */
  onDone: () => void
  /** After the view gave up: waits another 45 seconds. */
  onKeepWaiting: () => void
}

interface ClockProps {
  /** The time the timer is measured to; it moves every second while reconnecting. */
  now: number
  setNow: (v: number) => void
}

function ReconnectViewView({ device, reconnect: rc, now, onDone, onKeepWaiting }: ReconnectViewProps & ClockProps) {
  const lost = rc.phase === "lost"
  const secs = Math.max(0, (now - rc.started) / 1000)
  const changed = rc.oldIp !== "" && rc.ip !== rc.oldIp
  // One live region for every phase, holding only the heading and its sentence, so a screen reader reads each
  // change of phase once. The timer ticks outside it.
  const message =
    rc.phase === "reconnecting" ? (
      <>
        <p className="text-lg font-semibold">Reconnecting to {rc.target}…</p>
        <p className="text-sm text-muted-foreground">{device.name} is restarting its Wi-Fi. This usually takes under 30 seconds.</p>
      </>
    ) : rc.phase === "back" ? (
      <>
        <p className="text-lg font-semibold">
          Back online at <span className="font-mono">{rc.ip}</span>
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {changed
            ? `Its IP address changed from ${rc.oldIp}. Strand found it again by its MAC address, so nothing else needs updating.`
            : `${device.name} is connected with the new settings.`}
        </p>
      </>
    ) : (
      <>
        <p className="text-lg font-semibold">{device.name} hasn&apos;t come back.</p>
        <p className="text-sm text-muted-foreground">It&apos;s still listed in Strand as offline. It may not have been able to join {rc.target}.</p>
      </>
    )
  return (
    <div id={PANEL_ID} tabIndex={-1} className={cn(CARD, lost ? "flex flex-col gap-5 p-6" : cn(PANEL_CENTER, "gap-4"), "outline-none")}>
      <div className={lost ? "flex items-start gap-3" : "flex flex-col items-center gap-4"}>
        {rc.phase === "reconnecting" ? (
          <Icon name="loader-circle" className="size-8 text-primary motion-safe:animate-spin" />
        ) : rc.phase === "back" ? (
          <Icon name="circle-check" className="size-8 text-success" />
        ) : (
          <Icon name="wifi-off" className="mt-0.5 size-6 shrink-0 text-danger" />
        )}
        <div role="status" aria-live="polite" className="flex flex-col gap-1">
          {message}
        </div>
      </div>
      {rc.phase === "reconnecting" ? (
        <>
          <p className="font-mono text-sm tabular-nums text-muted-foreground">{elapsed(secs)}</p>
          <ProgressBar pct={(secs / GIVE_UP_S) * 100} className="h-1 max-w-xs" indicator="h-full bg-primary transition-all" />
        </>
      ) : null}
      {rc.phase === "back" ? (
        <Button type="button" onClick={onDone}>
          Done
        </Button>
      ) : null}
      {lost ? (
        <>
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-sm marker:text-muted-foreground">
            <li>Wait a minute. Some routers are slow to hand out an address.</li>
            <li>Check the network name and password you entered.</li>
            <li>
              Join the device&apos;s access point <span className="font-medium">&quot;{rc.apName}&quot;</span> from your phone or laptop, then open{" "}
              <span className="font-mono">http://4.3.2.1</span> to fix its Wi-Fi settings.
            </li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onKeepWaiting}>
              Keep waiting
            </Button>
            <Button type="button" variant="outline" onClick={onDone}>
              Back to settings
            </Button>
          </div>
        </>
      ) : null}
    </div>
  )
}

/** A phase change can remove the focused button (Save, Keep waiting): the panel takes focus instead of the page. */
function focusPanel() {
  const active = document.activeElement
  if (!active || active === document.body) document.getElementById(PANEL_ID)?.focus()
}

type Timer = { tick?: ReturnType<typeof setInterval> }

/** Starts the 1 s tick while reconnecting and stops it otherwise. */
function syncTick(self: Timer & { props: ReconnectViewProps & ClockProps }) {
  const on = self.props.reconnect.phase === "reconnecting"
  if (on && !self.tick) {
    self.props.setNow(Date.now())
    self.tick = setInterval(() => self.props.setNow(Date.now()), 1000)
  }
  if (!on && self.tick) {
    clearInterval(self.tick)
    self.tick = undefined
  }
}

/**
 * Settings › Network after a save that moves the device to another network:
 * reconnecting (with a timer), back online, or not back after 45 seconds.
 */
export const ReconnectView = compose<ReconnectViewProps & ClockProps, ReconnectViewProps>(
  withState("now", "setNow", () => Date.now()),
  lifecycle<ReconnectViewProps & ClockProps, Record<string, never>, Timer>({
    componentDidMount() {
      syncTick(this)
      focusPanel()
    },
    componentDidUpdate(prev) {
      syncTick(this)
      if (prev.reconnect.phase !== this.props.reconnect.phase) focusPanel()
    },
    componentWillUnmount() {
      clearInterval(this.tick)
    },
  }),
)(ReconnectViewView)
