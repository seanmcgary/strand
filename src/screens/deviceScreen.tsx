// `compose(...)` runs at module-eval and touches `React.createFactory` under
// React 19 -- this shim must run first.
import "@/lib/reactCompat"
import type { KeyboardEvent } from "react"
import { connect } from "react-redux"
import { Link } from "react-router-dom"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import type { Device, StrandView } from "../../shared/apiTypes"
import { AppHeader } from "@/components/appHeader"
import { page } from "@/lib/pageLayout"
import { DeviceBanners } from "@/components/device/deviceBanners"
import { DevicesLoadError } from "@/components/devices/deviceCard"
import { DeviceHeader, UNLOCK_BADGE_ID } from "@/components/device/deviceHeader"
import { SettingsPanel } from "@/components/device/settingsPanel"
import { LightsTab } from "@/components/lights/lightsTab"
import { PresetsTab } from "@/components/presets/presetsTab"
import { PinDialog } from "@/components/settings/pinDialog"
import { Icon } from "@/components/ui/icon"
import type { IconName } from "@/components/ui/iconPaths"
import { Skeleton } from "@/components/ui/skeleton"
import { CARD } from "@/lib/dialogStyles"
import { withActions } from "@/lib/withActions"
import { withRouter, type RouterProps } from "@/lib/withRouter"
import type { RootState } from "@/store"
import type { ThunkError } from "@/store/createApiThunk"
import {
  loadDeviceState,
  loadInfo,
  loadPending,
  rebootNow,
  retryDevice,
  selectDevicePage,
  setPower,
  type DevicePageEntry,
} from "@/store/slices/devicePage"
import { fetchDevices } from "@/store/slices/devices"
import {
  editStrand,
  flashLed,
  loadFxLists,
  loadLights,
  beginPaint,
  endPaint,
  loadOutputs,
  paintCells,
  resolveShared,
  selectLights,
  selectRange,
  selectStrand,
  selectedStrand,
  setStrandGroups,
  setStrandName,
  type DeviceLights,
} from "@/store/slices/lights"
import { loadPreferences, pushRecentColor, toggleFavoriteEffect, type PreferencesState } from "@/store/slices/preferences"
import {
  applyLook,
  applyScene,
  createLook,
  createScene,
  deleteLook,
  deleteScene,
  loadPresets,
  renameLook,
  renameScene,
  selectPresets,
  type DevicePresets,
} from "@/store/slices/presets"
import { cancelPin, openPin, pinTyped, submitPin, type PinState } from "@/store/slices/settings"
import { toast, type ToastItem } from "@/store/slices/toasts"

type Tab = "lights" | "presets" | "settings"

const TABS: { id: Tab; icon: IconName; label: string }[] = [
  { id: "lights", icon: "lightbulb", label: "Lights" },
  { id: "presets", icon: "bookmark", label: "Presets" },
  { id: "settings", icon: "settings-2", label: "Settings" },
]

const TABS_LIST = "grid h-10 w-full grid-cols-3 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground sm:inline-flex sm:w-auto"
const TABS_TRIGGER =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow [&_svg]:hidden sm:[&_svg]:block"
const OUTLINE_LINK =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-transparent px-4 py-2 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"

const tabId = (tab: Tab) => `device-tab-${tab}`
const panelId = (tab: Tab) => `device-panel-${tab}`

function tabPath(id: string, tab: Tab): string {
  const base = `/devices/${encodeURIComponent(id)}`
  if (tab === "presets") return `${base}?tab=presets`
  if (tab === "settings") return `${base}/settings`
  return base
}

/** The open tab: Settings under `/settings`, Presets for `?tab=presets`, else Lights. */
function tabOf(location: { pathname: string; search: string }): Tab {
  if (/\/devices\/[^/]+\/settings(\/|$)/.test(location.pathname)) return "settings"
  return new URLSearchParams(location.search).get("tab") === "presets" ? "presets" : "lights"
}

interface StateProps {
  id: string
  device: Device | null
  devicesStatus: RootState["devices"]["status"]
  devicesError: ThunkError | null
  entry: DevicePageEntry
  prefs: PreferencesState
  lights: DeviceLights
  presets: DevicePresets
  strand: StrandView | null
  /** The PIN dialog, when it is open for this device. */
  pin: PinState | null
  toasts: ToastItem[]
}

const actions = {
  fetchDevices,
  loadDeviceState,
  loadInfo,
  loadPending,
  loadLights,
  loadFxLists,
  loadPreferences,
  pushRecentColor,
  toggleFavoriteEffect,
  setPower,
  rebootNow,
  retryDevice,
  editStrand,
  beginPaint,
  paintCells,
  endPaint,
  selectStrand,
  selectRange,
  resolveShared,
  flashLed,
  setStrandGroups,
  setStrandName,
  loadOutputs,
  loadPresets,
  createScene,
  renameScene,
  deleteScene,
  applyScene,
  createLook,
  renameLook,
  deleteLook,
  applyLook,
  openPin,
  submitPin,
  cancelPin,
  pinTyped,
  toast,
}
/** What dispatching each action returns: a thunk's own result, else the action. */
type Dispatched<R> = R extends (...args: never[]) => infer T ? T : R
type ActionProps = { [K in keyof typeof actions]: (...args: Parameters<(typeof actions)[K]>) => Dispatched<ReturnType<(typeof actions)[K]>> }

interface LocalProps {
  /** The time "last seen" is measured from: when the device list last changed. */
  now: number
  setNow: (v: number) => void
  retrying: boolean
  setRetrying: (v: boolean) => void
  rebootOpen: boolean
  setRebootOpen: (v: boolean) => void
}

interface HandlerProps {
  onPower: (on: boolean) => void
  onRetry: () => void
  onReboot: () => void
  onTabKey: (e: KeyboardEvent<HTMLElement>) => void
  onUnlock: () => void
  onPinSubmit: (pin: string) => void
}

type BaseProps = RouterProps & StateProps & ActionProps & LocalProps
type Props = BaseProps & HandlerProps

const isOnline = (p: Pick<StateProps, "device" | "entry">) => !!p.device?.online && !p.entry.rebooting

/**
 * Sends the loads that a change of device, of online state, or of tab calls for:
 * the device's state, info and pending reboot when it comes online, and the
 * lights, effect lists and preferences when the Lights tab opens.
 */
function syncLoads(p: Props, prev: Props | null) {
  const online = isOnline(p)
  const wasOnline = !!prev && prev.id === p.id && isOnline(prev)
  if (online && !wasOnline) {
    p.loadDeviceState(p.id)
    p.loadInfo(p.id)
    p.loadPending(p.id)
  }
  const lightsOpen = online && tabOf(p.location) === "lights"
  const wasOpen = wasOnline && !!prev && tabOf(prev.location) === "lights"
  if (lightsOpen && !wasOpen) {
    p.loadLights(p.id, { quiet: !!p.lights.view })
    p.loadFxLists(p.id)
    if (!p.prefs.loaded) p.loadPreferences()
  }
  const presetsOpen = online && tabOf(p.location) === "presets"
  const presetsWereOpen = wasOnline && !!prev && tabOf(prev.location) === "presets"
  if (presetsOpen && !presetsWereOpen) p.loadPresets(p.id)
}

/**
 * Where focus goes when the PIN dialog closes. Decided while it renders: by
 * the time it closes, `pin` is already null. When a save opened it, focus goes
 * back to what had it (null tells the dialog so); else the badge opened it.
 */
const pinReturnFocus = (pin: PinState) => (pin.pending ? () => null : () => document.getElementById(UNLOCK_BADGE_ID))

export function DeviceScreenView(props: Props) {
  const { device, entry, toasts } = props
  let body
  if (!device && props.devicesStatus === "error") {
    body = (
      <main className={page("pt-10")}>
        <DevicesLoadError message={props.devicesError?.message ?? ""} onRetry={() => props.fetchDevices()} />
      </main>
    )
  } else if (!device && props.devicesStatus !== "ok") {
    body = (
      <main className={page("pt-6", "flex flex-col gap-2")} aria-busy="true">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-40" />
      </main>
    )
  } else if (!device) {
    body = (
      <main className={page("pt-10")}>
        <div className={`${CARD} flex flex-col items-start gap-3 p-6`}>
          <h1 className="text-lg font-semibold">This device isn&apos;t in Strand</h1>
          <p className="text-sm text-muted-foreground">It may have been removed. Add it again from the device list.</p>
          <Link to="/" className={OUTLINE_LINK}>
            Back to devices
          </Link>
        </div>
      </main>
    )
  } else {
    const tab = tabOf(props.location)
    body = (
      <main className={page("pt-3")}>
        <DeviceHeader
          device={device}
          power={entry.state}
          rebooting={entry.rebooting}
          now={props.now}
          onPower={props.onPower}
          onUnlock={props.onUnlock}
        />
        <DeviceBanners
          device={device}
          rebooting={entry.rebooting}
          live={!!entry.info?.live}
          pending={entry.pending}
          retrying={props.retrying}
          rebootOpen={props.rebootOpen}
          now={props.now}
          onRetry={props.onRetry}
          onRebootOpenChange={props.setRebootOpen}
          onReboot={props.onReboot}
        />
        <div role="tablist" aria-label="Device views" className={`${TABS_LIST} mt-5`} onKeyDown={props.onTabKey}>
          {TABS.map((t) => (
            <Link
              key={t.id}
              to={tabPath(props.id, t.id)}
              role="tab"
              id={tabId(t.id)}
              aria-selected={tab === t.id}
              aria-controls={panelId(t.id)}
              tabIndex={tab === t.id ? 0 : -1}
              className={TABS_TRIGGER}
            >
              <Icon name={t.icon} />
              {t.label}
            </Link>
          ))}
        </div>
        {TABS.map((t) => (
          <div key={t.id} role="tabpanel" id={panelId(t.id)} aria-labelledby={tabId(t.id)} hidden={tab !== t.id} className="mt-5">
            {tab === t.id && t.id === "lights" ? (
              <LightsTab device={device} offline={!isOnline(props)} lights={props.lights} strand={props.strand} prefs={props.prefs} actions={props} />
            ) : null}
            {tab === t.id && t.id === "presets" ? (
              <PresetsTab device={device} offline={!isOnline(props)} lights={props.lights} presets={props.presets} strand={props.strand} actions={props} />
            ) : null}
            {tab === t.id && t.id === "settings" ? <SettingsPanel device={device} /> : null}
          </div>
        ))}
        {props.pin ? (
          <PinDialog
            name={device.name}
            busy={props.pin.busy}
            error={props.pin.error}
            cooldownUntil={props.pin.cooldownUntil}
            onSubmit={props.onPinSubmit}
            onCancel={props.cancelPin}
            onType={props.pinTyped}
            returnFocus={pinReturnFocus(props.pin)}
          />
        ) : null}
      </main>
    )
  }
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader toasts={toasts} />
      {body}
    </div>
  )
}

const mapState = (state: RootState, own: RouterProps): StateProps => {
  const id = own.params.id ?? ""
  return {
    id,
    device: state.devices.list.find((d) => d.id === id) ?? null,
    devicesStatus: state.devices.status,
    devicesError: state.devices.error,
    entry: selectDevicePage(state, id),
    prefs: state.preferences,
    lights: selectLights(state, id),
    presets: selectPresets(state, id),
    strand: selectedStrand(state, id),
    pin: state.settings.pin?.deviceId === id ? state.settings.pin : null,
    toasts: state.toasts.items,
  }
}

export default compose<Props, Record<string, never>>(
  withRouter,
  connect(mapState),
  withActions(actions),
  withState("now", "setNow", () => Date.now()),
  withState("retrying", "setRetrying", false),
  withState("rebootOpen", "setRebootOpen", false),
  withHandlers<BaseProps, HandlerProps>({
    onPower: (p) => (on: boolean) => {
      p.setPower({ id: p.id, on })
    },
    onRetry: (p) => async () => {
      p.setRetrying(true)
      await p.retryDevice(p.id)
      p.setRetrying(false)
    },
    onReboot: (p) => () => {
      p.setRebootOpen(false)
      p.rebootNow(p.id)
    },
    onTabKey: (p) => (e: KeyboardEvent<HTMLElement>) => {
      const i = TABS.findIndex((t) => t.id === tabOf(p.location))
      const to = { ArrowRight: (i + 1) % TABS.length, ArrowLeft: (i + TABS.length - 1) % TABS.length, Home: 0, End: TABS.length - 1 }[e.key]
      if (to === undefined) return
      e.preventDefault()
      const next = TABS[to]!.id
      p.navigate(tabPath(p.id, next))
      document.getElementById(tabId(next))?.focus()
    },
    onUnlock: (p) => () => {
      p.openPin(p.id)
    },
    onPinSubmit: (p) => (pin: string) => {
      p.submitPin({ deviceId: p.id, pin })
    },
  }),
  lifecycle<Props, Record<string, never>>({
    componentDidMount() {
      this.props.fetchDevices()
      syncLoads(this.props, null)
    },
    componentWillUnmount() {
      // A dialog left open would come back, with its save still "Saving…", the next time the device opens.
      if (this.props.pin) this.props.cancelPin()
    },
    componentDidUpdate(prev) {
      if (prev.device !== this.props.device) this.props.setNow(Date.now())
      if (prev.pin && prev.id !== this.props.id) this.props.cancelPin()
      // An unlock removes the focused "Settings locked" badge; the open tab takes focus instead of the page.
      if (prev.device?.pinLocked && this.props.device && !this.props.device.pinLocked && document.activeElement === document.body) {
        document.getElementById(tabId(tabOf(this.props.location)))?.focus()
      }
      syncLoads(this.props, prev)
    },
  }),
)(DeviceScreenView)
