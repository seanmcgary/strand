// `compose(...)` runs at module-eval and touches `React.createFactory` under
// React 19 -- this shim must run first.
import "@/lib/reactCompat"
import { createSelector } from "@reduxjs/toolkit"
import { connect } from "react-redux"
import { Link } from "react-router-dom"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import type { Device } from "../../shared/apiTypes"
import { AppHeader, StrandMark } from "@/components/appHeader"
import { DevicesLoadError, OfflineCard, OnlineCard } from "@/components/devices/deviceCard"
import { buttonClass } from "@/components/ui/buttonClass"
import { Icon } from "@/components/ui/icon"
import { Skeleton } from "@/components/ui/skeleton"
import { CARD } from "@/lib/dialogStyles"
import { page } from "@/lib/pageLayout"
import { withActions } from "@/lib/withActions"
import type { RootState } from "@/store"
import type { ThunkError } from "@/store/createApiThunk"
import { loadDeviceState, retryDevice, setBrightness, setPower, type DevicePower } from "@/store/slices/devicePage"
import { fetchDevices } from "@/store/slices/devices"
import type { ToastItem } from "@/store/slices/toasts"

/** How often the list is read again, so a device that goes offline or comes back shows without a reload. */
const REFRESH_MS = 15_000

interface StateProps {
  devices: Device[]
  status: RootState["devices"]["status"]
  error: ThunkError | null
  /** Each device's master power and brightness, by ID; null until it is read. */
  powers: Record<string, DevicePower | null>
  toasts: ToastItem[]
}

const actions = { fetchDevices, loadDeviceState, retryDevice, setPower, setBrightness }
type ActionProps = {
  fetchDevices: () => unknown
  loadDeviceState: (id: string) => unknown
  retryDevice: (id: string) => Promise<void>
  setPower: (arg: { id: string; on: boolean }) => unknown
  setBrightness: (arg: { id: string; bri: number }) => unknown
}

interface LocalProps {
  /** The brightness being dragged, by device ID. */
  briDrag: Record<string, number>
  setBriDrag: (v: Record<string, number>) => void
  /** The ID of the device whose Retry is in flight. */
  retrying: string | null
  setRetrying: (id: string | null) => void
  /** The time "last seen" is measured from: when the device list last changed. */
  now: number
  setNow: (v: number) => void
}

interface HandlerProps {
  onPower: (id: string, on: boolean) => void
  onBriDrag: (id: string, bri: number) => void
  onBriCommit: (id: string, bri: number) => void
  onRetry: (id: string) => void
  onReload: () => void
}

type BaseProps = StateProps & ActionProps & LocalProps
type Props = BaseProps & HandlerProps

function Skeletons() {
  return (
    <div className="grid gap-3 md:grid-cols-2" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${CARD} p-4`}>
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
          <Skeleton className="mt-5 h-2 w-full" />
        </div>
      ))}
    </div>
  )
}

function EmptyDevices() {
  return (
    <div className={`${CARD} flex flex-col items-center gap-4 px-6 py-14 text-center`}>
      <StrandMark className="h-5 w-16" />
      <div className="flex max-w-sm flex-col gap-1.5">
        <h2 className="text-lg font-semibold">No devices yet</h2>
        <p className="text-sm text-muted-foreground">
          Strand finds the WLED controllers on your network and lets you set them up and control them from one place.
        </p>
      </div>
      <Link to="/add" className={buttonClass({ size: "lg" })}>
        <Icon name="search" />
        Find devices
      </Link>
    </div>
  )
}

export function HomeScreenView(props: Props) {
  const { devices, status } = props
  const hasList = devices.length > 0
  let body
  if (!hasList && status === "error") body = <DevicesLoadError message={props.error?.message ?? ""} onRetry={props.onReload} />
  else if (!hasList && status !== "ok") body = <Skeletons />
  else if (!hasList) body = <EmptyDevices />
  else
    body = (
      <div className="grid gap-3 md:grid-cols-2">
        {devices.map((d) =>
          d.online ? (
            <OnlineCard
              key={d.id}
              device={d}
              power={props.powers[d.id] ?? null}
              briDrag={props.briDrag[d.id]}
              onPower={props.onPower}
              onBriDrag={props.onBriDrag}
              onBriCommit={props.onBriCommit}
            />
          ) : (
            <OfflineCard key={d.id} device={d} now={props.now} retrying={props.retrying === d.id} onRetry={props.onRetry} />
          ),
        )}
      </div>
    )
  const actionsSlot = hasList ? (
    <Link to="/add" className={buttonClass({ size: "sm" })}>
      <Icon name="plus" />
      Add device
    </Link>
  ) : null
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader toasts={props.toasts} actions={actionsSlot} />
      <main className={page("pt-6")}>
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Devices</h1>
          {hasList ? <p className="text-[13px] tabular-nums text-muted-foreground">{devices.filter((d) => d.online).length} of {devices.length} online</p> : null}
        </div>
        {body}
      </main>
    </div>
  )
}

/** Each listed device's power, rebuilt only when the list or a device page entry changes. */
const selectPowers = createSelector(
  [(state: RootState) => state.devices.list, (state: RootState) => state.devicePage.byId],
  (list, byId): Record<string, DevicePower | null> => Object.fromEntries(list.map((d) => [d.id, byId[d.id]?.state ?? null])),
)

const mapState = (state: RootState): StateProps => ({
  devices: state.devices.list,
  status: state.devices.status,
  error: state.devices.error,
  powers: selectPowers(state),
  toasts: state.toasts.items,
})

/**
 * Reads the state of each device that is newly online: on the first list that
 * has it online, and again each time it comes back. A device that was already
 * online keeps the state it has, and the page never polls lighting state.
 */
function loadNewlyOnline(p: Props, prev: Props | null) {
  for (const d of p.devices) {
    if (!d.online) continue
    if (prev?.devices.some((x) => x.id === d.id && x.online)) continue
    if (!prev && p.powers[d.id]) continue
    p.loadDeviceState(d.id)
  }
}

export default compose<Props, Record<string, never>>(
  connect(mapState),
  withActions(actions),
  withState("briDrag", "setBriDrag", {}),
  withState("retrying", "setRetrying", null),
  withState("now", "setNow", () => Date.now()),
  withHandlers<BaseProps, HandlerProps>({
    onPower: (p) => (id: string, on: boolean) => {
      p.setPower({ id, on })
    },
    onBriDrag: (p) => (id: string, bri: number) => {
      p.setBriDrag({ ...p.briDrag, [id]: bri })
    },
    onBriCommit: (p) => (id: string, bri: number) => {
      const { [id]: _sent, ...rest } = p.briDrag
      p.setBriDrag(rest)
      p.setBrightness({ id, bri })
    },
    onRetry: (p) => async (id: string) => {
      p.setRetrying(id)
      await p.retryDevice(id)
      p.setRetrying(null)
    },
    onReload: (p) => () => {
      p.fetchDevices()
    },
  }),
  lifecycle<Props, Record<string, never>, { timer?: ReturnType<typeof setInterval> }>({
    componentDidMount() {
      this.props.fetchDevices()
      this.timer = setInterval(() => this.props.fetchDevices(), REFRESH_MS)
      loadNewlyOnline(this.props, null)
    },
    componentDidUpdate(prev) {
      if (prev.devices !== this.props.devices) this.props.setNow(Date.now())
      loadNewlyOnline(this.props, prev)
    },
    componentWillUnmount() {
      clearInterval(this.timer)
    },
  }),
)(HomeScreenView)
