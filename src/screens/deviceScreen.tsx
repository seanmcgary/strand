// `compose(...)` runs at module-eval and touches `React.createFactory` under
// React 19 -- this shim must run first.
import "@/lib/reactCompat"
import type { KeyboardEvent, MouseEvent, ReactNode } from "react"
import { connect } from "react-redux"
import { Link } from "react-router-dom"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import type { Device, StrandView, WifiNetwork } from "../../shared/apiTypes"
import { AppHeader } from "@/components/appHeader"
import { page } from "@/lib/pageLayout"
import { DeviceBanners } from "@/components/device/deviceBanners"
import { DevicesLoadError } from "@/components/devices/deviceCard"
import { DeviceHeader, UNLOCK_BADGE_ID } from "@/components/device/deviceHeader"
import { RebootDialog } from "@/components/device/rebootDialog"
import { LightsTab } from "@/components/lights/lightsTab"
import { PresetsTab } from "@/components/presets/presetsTab"
import { DeviceSection } from "@/components/settings/deviceSection"
import { OFFLINE_REASON, REBOOTING_REASON } from "@/components/settings/formParts"
import { LedHardware } from "@/components/settings/ledSection"
import { NetworkSection } from "@/components/settings/networkSection"
import { PinDialog } from "@/components/settings/pinDialog"
import { CopyDialog, LeaveDialog, RemoveDialog } from "@/components/settings/settingsDialogs"
import { SettingsView } from "@/components/settings/settingsView"
import { SyncSection, type SyncPeer } from "@/components/settings/syncSection"
import { SystemSection } from "@/components/settings/systemSection"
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
import { fetchDevices, removeDevice } from "@/store/slices/devices"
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
import { ledPatch, type LedDraft } from "@/settings/ledModel"
import { netPatch, reconnectTarget, type NetDraft } from "@/settings/netModel"
import { SECTIONS, devicePatch, draftFor, type DeviceDraft, type FormSection, type SectionId } from "@/settings/sections"
import { syncPatch, type SyncDraft } from "@/settings/syncModel"
import {
  cancelPin,
  draftChanged,
  formClosed,
  formDiscarded,
  formKey,
  formOpened,
  keepWaiting,
  loadCaps,
  loadConfig,
  loadPins,
  openPin,
  pinTyped,
  reconnectDone,
  saveSection,
  scanNetworks,
  selectFormDirty,
  selectSettings,
  submitPin,
  type PinState,
  type Reconnect,
  type SaveAfter,
  type SettingsDevice,
  type SettingsForm,
  type SettingsState,
} from "@/store/slices/settings"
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

/** The settings split view starts at this width (the design's `S.desktop`). */
const WIDE = "(min-width: 900px)"
/** How often the device list is read again while Settings is open, so a device that drops or comes back shows it. */
const REFRESH_MS = 15_000

/** The open tab: Settings under `/settings`, Presets for `?tab=presets`, else Lights. */
function tabOf(location: { pathname: string; search: string }): Tab {
  if (/\/devices\/[^/]+\/settings(\/|$)/.test(location.pathname)) return "settings"
  return new URLSearchParams(location.search).get("tab") === "presets" ? "presets" : "lights"
}

interface StateProps {
  id: string
  settings: SettingsDevice
  form: SettingsForm | null
  /** The open form has unsaved changes. */
  dirty: boolean
  device: Device | null
  /** Every device in Strand. */
  devices: Device[]
  /** Every device's settings loads; Sync reads the other devices' configs. */
  settingsById: SettingsState["byId"]
  devicesStatus: RootState["devices"]["status"]
  devicesError: ThunkError | null
  entry: DevicePageEntry
  prefs: PreferencesState
  lights: DeviceLights
  presets: DevicePresets
  strand: StrandView | null
  /** The PIN dialog, when it is open for this device. */
  pin: PinState | null
  /** A Wi-Fi save's reconnect, any device's. */
  reconnect: Reconnect | null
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
  loadConfig,
  loadCaps,
  loadPins,
  formOpened,
  formClosed,
  draftChanged,
  formDiscarded,
  saveSection,
  scanNetworks,
  reconnectDone,
  keepWaiting,
  removeDevice,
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
  /** The control that opened the reboot dialog. */
  rebootFrom: HTMLElement | null
  setRebootFrom: (v: HTMLElement | null) => void
  /** The control that opened the PIN dialog without a save: the header badge or LED Hardware's "Enter PIN". */
  pinFrom: HTMLElement | null
  setPinFrom: (v: HTMLElement | null) => void
  /** At least 900 px wide. */
  wide: boolean
  setWide: (v: boolean) => void
  /** Where the user tried to go with unsaved changes, and the link or tab they used. */
  leaveTo: Leave | null
  setLeaveTo: (v: Leave | null) => void
  /** The Remove dialog, while it is open. */
  removing: Removing | null
  setRemoving: (v: Removing | null | ((prev: Removing | null) => Removing | null)) => void
  /** The text box shown when the browser blocked copying. */
  copying: Copying | null
  setCopying: (v: Copying | null) => void
}

interface Copying {
  text: string
  /** The control that asked for the copy. */
  from: HTMLElement | null
}

interface Removing {
  /** The "Remove device" button, which gets focus back on Cancel. */
  from: HTMLElement | null
  busy: boolean
}

interface Leave {
  to: string
  opener: HTMLElement | null
}

interface NavProps {
  /** Navigates, unless the path would drop the open form's unsaved changes: then it asks first. Returns whether it navigated. */
  guardedNavigate: (to: string) => boolean
}

interface HandlerProps {
  onPower: (on: boolean) => void
  onRetry: () => void
  onAskReboot: () => void
  onReboot: () => void
  onClickCapture: (e: MouseEvent<HTMLElement>) => void
  onLeaveKeep: () => void
  onLeaveDiscard: () => void
  onTabKey: (e: KeyboardEvent<HTMLElement>) => void
  onUnlock: () => void
  onPinSubmit: (pin: string) => void
  onDeviceChange: (draft: DeviceDraft) => void
  onDeviceSave: () => void
  onLedChange: (draft: LedDraft) => void
  onLedSave: () => void
  /** Reads the LED capabilities and pins again, whichever failed. */
  onLedRetry: () => void
  onNetChange: (draft: NetDraft) => void
  onNetSave: (after: SaveAfter) => void
  /** Scans for Wi-Fi networks; rejects with the error message. */
  onNetScan: () => Promise<WifiNetwork[]>
  onSyncChange: (draft: SyncDraft) => void
  onSyncSave: () => void
  onCopy: (text: string, what: string) => void
  onAskRemove: () => void
  onRemoveCancel: () => void
  onRemove: () => Promise<void>
}

type BaseProps = RouterProps & StateProps & ActionProps & LocalProps
type Props = BaseProps & NavProps & HandlerProps

const isOnline = (p: Pick<StateProps, "device" | "entry">) => !!p.device?.online && !p.entry.rebooting

/** Why a section's Save waits: the device is restarting, or can't be reached. */
const blockedReason = (p: Pick<StateProps, "device" | "entry">) =>
  p.entry.rebooting ? REBOOTING_REASON : !p.device?.online ? OFFLINE_REASON : undefined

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

/** The section in the path: its first part after `/settings/`, or null. */
function sectionOf(p: Pick<Props, "location" | "params">): string | null {
  if (tabOf(p.location) !== "settings") return null
  return p.params["*"]?.split("/")[0] || null
}

/** The section on screen: the path's, or Device beside the list when wide. Null for the phone list and an unknown section. */
function shownSection(p: Pick<Props, "location" | "params" | "wide">): SectionId | null {
  const section = sectionOf(p)
  if (section === null) return tabOf(p.location) === "settings" && p.wide ? "device" : null
  return SECTIONS.find((s) => s.id === section)?.id ?? null
}

const isFormSection = (s: SectionId | null): s is FormSection => s !== null && s !== "system" && s !== "advanced"

/** The form a path shows: the key of its form section, or null. Wide `/settings` shows Device. */
function formAt(pathname: string, wide: boolean): string | null {
  const m = pathname.match(/^\/devices\/([^/]+)\/settings(?:\/([^/]+))?\/?$/)
  if (!m) return null
  const section = m[2] ?? (wide ? "device" : null)
  const known = SECTIONS.find((s) => s.id === section)?.id ?? null
  return isFormSection(known) ? formKey(decodeURIComponent(m[1]!), known) : null
}

/** Whether going to `pathname` would drop the open form's unsaved changes. A path that shows the same form keeps them. */
const losesDraft = (p: Pick<Props, "dirty" | "form" | "location" | "wide">, pathname: string) =>
  p.dirty && pathname !== p.location.pathname && formAt(pathname, p.wide) !== p.form?.key

/**
 * Settings: each settings path that opens, and the device coming back online
 * on one, reads the config again (and the info, which `syncLoads` already
 * reads when the device comes online). A path change closes the form. Once the
 * config is in, the shown form section opens its form; a form already open
 * keeps its draft.
 */
function syncSettings(p: Props, prev: Props | null) {
  const pathChanged = !!prev && (prev.id !== p.id || prev.location.pathname !== p.location.pathname)
  const section = shownSection(p)
  // A path that shows the same section (wide `/settings` to `/settings/device`) keeps its form.
  const closes = pathChanged && !!p.form && (!isFormSection(section) || p.form.key !== formKey(p.id, section))
  if (closes) p.formClosed()
  const open = isOnline(p) && tabOf(p.location) === "settings"
  const sameOnline = !!prev && prev.id === p.id && isOnline(prev)
  const wasOpen = sameOnline && tabOf(prev!.location) === "settings"
  if (open && (!wasOpen || pathChanged)) {
    p.loadConfig(p.id)
    if (sameOnline) p.loadInfo(p.id)
    if (section === "led-hardware") {
      p.loadCaps(p.id)
      p.loadPins(p.id)
    }
    // These props predate the load; the form opens when the new config is in.
    return
  }
  const config = p.settings.config
  if (!isFormSection(section) || config.status !== "ok" || !config.data) return
  const key = formKey(p.id, section)
  if (p.form?.key !== key && !closes) p.formOpened({ key, base: draftFor(section, config.data) })
}

/**
 * Sync's "Devices in sync" preview reads the other devices' configs. Opening
 * Sync reads each online one whose config is not loaded; a device that comes
 * online while Sync is open is read then. A loaded config is not read again.
 */
function syncPeerLoads(p: Props, prev: Props | null) {
  if (shownSection(p) !== "sync") return
  const opened = !prev || prev.id !== p.id || shownSection(prev) !== "sync"
  for (const o of p.devices) {
    if (o.id === p.id || !o.online) continue
    const wasOnline = !!prev?.devices.find((x) => x.id === o.id)?.online
    const config = p.settingsById[o.id]?.config
    if ((opened || !wasOnline) && !config?.data && config?.status !== "loading") p.loadConfig(o.id)
  }
}

/** The other devices and their configs. A device whose config could not be read shows as one Strand can't check. */
function syncPeers(p: Props): SyncPeer[] {
  return p.devices
  .filter((o) => o.id !== p.id)
  .map((o) => {
    const config = p.settingsById[o.id]?.config
    if (config?.status === "error" && !config.data) return { device: { ...o, online: false }, config: null }
    return { device: o, config: config?.data ?? null }
  })
}

/** The selected tab, for a dialog opened from a tab: by the time it closes, the selection may have moved. */
const selectedTab = () => document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')

/**
 * Where focus goes when the PIN dialog closes. Decided while it renders: by
 * the time it closes, `pin` is already null. When a save opened it, focus goes
 * back to what had it (null tells the dialog so); else to the control that
 * opened it, or the badge if that control is gone.
 */
const pinReturnFocus = (pin: PinState, from: HTMLElement | null) =>
  pin.pending ? () => null : () => (from?.isConnected ? from : document.getElementById(UNLOCK_BADGE_ID))

/** Focus after the leave dialog: the link that opened it, or for a tab, whichever tab is selected by then. */
const leaveReturnFocus = (leave: Leave) => () => (leave.opener?.getAttribute("role") === "tab" ? selectedTab() : leave.opener)

/** The open form's section, as the element `SettingsView` shows for it. */
function formSections(props: Props): Partial<Record<SectionId, ReactNode>> {
  const system = (
    <SystemSection
      device={props.device!}
      online={isOnline(props)}
      rebooting={props.entry.rebooting}
      info={props.entry.info}
      infoAt={props.entry.infoAt}
      onRefresh={() => props.loadInfo(props.id)}
      onAskReboot={props.onAskReboot}
      onCopy={props.onCopy}
    />
  )
  const form = props.form
  if (!form) return { system }
  const draft = form.draft
  if (draft.section === "device") {
    return {
      system,
      device: (
        <DeviceSection
          draft={draft.v}
          dirty={props.dirty}
          saving={form.saving}
          disabled={form.saving || !isOnline(props)}
          blockedReason={blockedReason(props)}
          onChange={props.onDeviceChange}
          onSave={props.onDeviceSave}
          onDiscard={() => props.formDiscarded()}
          onRemove={props.onAskRemove}
        />
      ),
    }
  }
  if (draft.section === "led-hardware" && form.base.section === "led-hardware") {
    return {
      system,
      "led-hardware": (
        <LedHardware
          device={props.device!}
          online={isOnline(props)}
          caps={props.settings.caps}
          pins={props.settings.pins}
          info={props.entry.info}
          draft={draft.v}
          base={form.base.v}
          dirty={props.dirty}
          saving={form.saving}
          disabled={form.saving || !isOnline(props)}
          blockedReason={blockedReason(props)}
          onChange={props.onLedChange}
          onSave={props.onLedSave}
          onDiscard={() => props.formDiscarded()}
          onUnlock={props.onUnlock}
          onRetry={props.onLedRetry}
        />
      ),
    }
  }
  if (draft.section === "network" && form.base.section === "network") {
    return {
      system,
      network: (
        <NetworkSection
          device={props.device!}
          draft={draft.v}
          base={form.base.v}
          info={props.entry.info}
          dirty={props.dirty}
          saving={form.saving}
          disabled={form.saving || !isOnline(props)}
          blockedReason={blockedReason(props)}
          onChange={props.onNetChange}
          onSave={props.onNetSave}
          onDiscard={() => props.formDiscarded()}
          onScan={props.onNetScan}
        />
      ),
    }
  }
  if (draft.section === "sync") {
    return {
      system,
      sync: (
        <SyncSection
          device={props.device!}
          draft={draft.v}
          others={syncPeers(props)}
          dirty={props.dirty}
          saving={form.saving}
          disabled={form.saving || !isOnline(props)}
          blockedReason={blockedReason(props)}
          onChange={props.onSyncChange}
          onSave={props.onSyncSave}
          onDiscard={() => props.formDiscarded()}
        />
      ),
    }
  }
  return { system }
}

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
          now={props.now}
          onRetry={props.onRetry}
          onAskReboot={props.onAskReboot}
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
            {tab === t.id && t.id === "settings" ? (
              <SettingsView
                device={device}
                online={isOnline(props)}
                wide={props.wide}
                section={sectionOf(props)}
                info={entry.info}
                settings={props.settings}
                form={props.form}
                reconnect={props.reconnect}
                actions={props}
                sections={formSections(props)}
              />
            ) : null}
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
            returnFocus={pinReturnFocus(props.pin, props.pinFrom)}
          />
        ) : null}
        <RebootDialog
          name={device.name}
          open={props.rebootOpen}
          onOpenChange={props.setRebootOpen}
          onReboot={props.onReboot}
          returnFocus={() => props.rebootFrom}
        />
        {props.removing ? (
          <RemoveDialog
            name={device.name}
            busy={props.removing.busy}
            onCancel={props.onRemoveCancel}
            onRemove={props.onRemove}
            returnFocus={() => props.removing?.from ?? null}
          />
        ) : null}
        {props.copying ? <CopyDialog text={props.copying.text} onClose={() => props.setCopying(null)} returnFocus={() => props.copying?.from ?? null} /> : null}
        {props.leaveTo ? <LeaveDialog onKeep={props.onLeaveKeep} onDiscard={props.onLeaveDiscard} returnFocus={leaveReturnFocus(props.leaveTo)} /> : null}
      </main>
    )
  }
  return (
    <div className="min-h-screen bg-background text-foreground" onClickCapture={props.onClickCapture}>
      <AppHeader toasts={toasts} />
      {body}
    </div>
  )
}

const mapState = (state: RootState, own: RouterProps): StateProps => {
  const id = own.params.id ?? ""
  return {
    id,
    settings: selectSettings(state, id),
    form: state.settings.form,
    dirty: selectFormDirty(state),
    device: state.devices.list.find((d) => d.id === id) ?? null,
    devices: state.devices.list,
    settingsById: state.settings.byId,
    devicesStatus: state.devices.status,
    devicesError: state.devices.error,
    entry: selectDevicePage(state, id),
    prefs: state.preferences,
    lights: selectLights(state, id),
    presets: selectPresets(state, id),
    strand: selectedStrand(state, id),
    pin: state.settings.pin?.deviceId === id ? state.settings.pin : null,
    reconnect: state.settings.reconnect,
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
  withState("rebootFrom", "setRebootFrom", null),
  withState("pinFrom", "setPinFrom", null),
  withState("wide", "setWide", () => !!globalThis.matchMedia?.(WIDE).matches),
  withState("leaveTo", "setLeaveTo", null),
  withState("removing", "setRemoving", null),
  withState("copying", "setCopying", null),
  withHandlers<BaseProps, NavProps>({
    guardedNavigate: (p) => (to: string) => {
      if (losesDraft(p, to.split(/[?#]/)[0]!)) {
        p.setLeaveTo({ to, opener: document.activeElement instanceof HTMLElement ? document.activeElement : null })
        return false
      }
      p.navigate(to)
      return true
    },
  }),
  withHandlers<BaseProps & NavProps, HandlerProps>({
    onPower: (p) => (on: boolean) => {
      p.setPower({ id: p.id, on })
    },
    onRetry: (p) => async () => {
      p.setRetrying(true)
      await p.retryDevice(p.id)
      p.setRetrying(false)
    },
    onAskReboot: (p) => () => {
      p.setRebootFrom(document.activeElement instanceof HTMLElement ? document.activeElement : null)
      p.setRebootOpen(true)
    },
    onReboot: (p) => () => {
      p.setRebootOpen(false)
      p.rebootNow(p.id)
    },
    // The leave guard for links: a click on an in-app link to a path that would drop unsaved changes asks first.
    onClickCapture: (p) => (e: MouseEvent<HTMLElement>) => {
      if (!p.dirty || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null
      if (!a || (a.target && a.target !== "_self")) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin || !losesDraft(p, url.pathname)) return
      e.preventDefault()
      p.setLeaveTo({ to: url.pathname + url.search + url.hash, opener: a })
    },
    onLeaveKeep: (p) => () => {
      p.setLeaveTo(null)
    },
    onLeaveDiscard: (p) => () => {
      const to = p.leaveTo?.to
      p.setLeaveTo(null)
      p.formClosed()
      if (to) p.navigate(to)
    },
    onTabKey: (p) => (e: KeyboardEvent<HTMLElement>) => {
      const i = TABS.findIndex((t) => t.id === tabOf(p.location))
      const to = { ArrowRight: (i + 1) % TABS.length, ArrowLeft: (i + TABS.length - 1) % TABS.length, Home: 0, End: TABS.length - 1 }[e.key]
      if (to === undefined) return
      e.preventDefault()
      const next = TABS[to]!.id
      if (p.guardedNavigate(tabPath(p.id, next))) document.getElementById(tabId(next))?.focus()
    },
    onUnlock: (p) => () => {
      p.setPinFrom(document.activeElement instanceof HTMLElement ? document.activeElement : null)
      p.openPin(p.id)
    },
    onPinSubmit: (p) => (pin: string) => {
      p.submitPin({ deviceId: p.id, pin })
    },
    onDeviceChange: (p) => (draft: DeviceDraft) => {
      p.draftChanged({ section: "device", v: draft })
    },
    onDeviceSave: (p) => () => {
      if (p.form?.draft.section !== "device") return
      p.saveSection({ deviceId: p.id, section: "device", label: "Device settings", patch: devicePatch(p.form.draft.v), after: "none" })
    },
    onLedChange: (p) => (draft: LedDraft) => {
      p.draftChanged({ section: "led-hardware", v: draft })
    },
    onLedSave: (p) => () => {
      const form = p.form
      if (form?.draft.section !== "led-hardware" || form.base.section !== "led-hardware") return
      p.saveSection({ deviceId: p.id, section: "led-hardware", label: "LED hardware", patch: ledPatch(form.base.v, form.draft.v), after: "none" })
    },
    onLedRetry: (p) => () => {
      if (p.settings.caps.status === "error") p.loadCaps(p.id)
      if (p.settings.pins.status === "error") p.loadPins(p.id)
    },
    onNetChange: (p) => (draft: NetDraft) => {
      p.draftChanged({ section: "network", v: draft })
    },
    // The reconnect view names the address the device had, and the access point it opens if the new settings fail:
    // the one in the config being saved, since the device restarts with it.
    onNetSave: (p) => (after: SaveAfter) => {
      const form = p.form
      if (form?.draft.section !== "network" || form.base.section !== "network") return
      const base = form.base.v
      const patch = netPatch(form.draft.v)
      p.saveSection({
        deviceId: p.id,
        section: "network",
        label: "Network settings",
        patch,
        after,
        target: reconnectTarget(base, form.draft.v),
        oldIp: p.entry.info?.ip || p.device?.lastIp || "",
        apName: patch.ap?.ssid ?? base.ap.ssid,
      })
    },
    onSyncChange: (p) => (draft: SyncDraft) => {
      p.draftChanged({ section: "sync", v: draft })
    },
    onSyncSave: (p) => () => {
      if (p.form?.draft.section !== "sync") return
      p.saveSection({ deviceId: p.id, section: "sync", label: "Sync settings", patch: syncPatch(p.form.draft.v), after: "none" })
    },
    onNetScan: (p) => async () => {
      const res = await p.scanNetworks(p.id)
      if (scanNetworks.rejected.match(res)) throw new Error(res.payload?.message ?? "")
      return res.payload
    },
    // Copies inside the click, which browsers require. A blocked or missing clipboard shows the text to select by hand.
    onCopy: (p) => (text: string, what: string) => {
      const from = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const blocked = () => p.setCopying({ text, from })
      if (!navigator.clipboard) return blocked()
      navigator.clipboard.writeText(text).then(() => p.toast("success", `${what} copied`), blocked)
    },
    onAskRemove: (p) => () => {
      p.setRemoving({ from: document.activeElement instanceof HTMLElement ? document.activeElement : null, busy: false })
    },
    onRemoveCancel: (p) => () => {
      p.setRemoving(null)
    },
    // Goes home with `navigate`, not `guardedNavigate`: a removed device's draft has nowhere to be saved.
    onRemove: (p) => async () => {
      if (!p.device || p.removing?.busy) return
      const name = p.device.name
      p.setRemoving((r) => r && { ...r, busy: true })
      const res = await p.removeDevice(p.id)
      if (removeDevice.rejected.match(res)) {
        p.setRemoving((r) => r && { ...r, busy: false })
        p.toast("error", `Couldn't remove ${name}`, res.payload?.message ?? "")
        return
      }
      p.setRemoving(null)
      p.navigate("/")
      p.toast("success", `Removed ${name} from Strand`)
      p.fetchDevices()
    },
  }),
  lifecycle<Props, Record<string, never>, { timer?: ReturnType<typeof setInterval>; stopWide?: () => void }>({
    componentDidMount() {
      this.props.fetchDevices()
      syncLoads(this.props, null)
      syncSettings(this.props, null)
      syncPeerLoads(this.props, null)
      this.timer = tabOf(this.props.location) === "settings" ? setInterval(() => this.props.fetchDevices(), REFRESH_MS) : undefined
      const mq = globalThis.matchMedia?.(WIDE)
      if (!mq) return
      const on = (e: MediaQueryListEvent) => this.props.setWide(e.matches)
      mq.addEventListener("change", on)
      this.stopWide = () => mq.removeEventListener("change", on)
    },
    componentWillUnmount() {
      // A dialog left open would come back, with its save still "Saving…", the next time its device opens.
      // `pin` is only this device's: a PIN dialog for any device closes.
      this.props.cancelPin()
      // A form left open would bring back its old draft the next time the section opens.
      if (this.props.form) this.props.formClosed()
      clearInterval(this.timer)
      this.stopWide?.()
    },
    componentDidUpdate(prev) {
      if (prev.device !== this.props.device) this.props.setNow(Date.now())
      if (prev.id !== this.props.id) this.props.cancelPin()
      // Narrowed to a phone on `/settings`: the section beside the list would be hidden behind it.
      // Unsaved changes stay on screen at the section's own path; a clean form closes.
      const form = this.props.form
      if (prev.wide && !this.props.wide && form && tabOf(this.props.location) === "settings" && sectionOf(this.props) === null) {
        if (this.props.dirty) this.props.navigate(`${tabPath(this.props.id, "settings")}/${form.draft.section}`, { replace: true })
        else this.props.formClosed()
      }
      // An unlock removes the focused "Settings locked" badge; the open tab takes focus instead of the page.
      if (prev.device?.pinLocked && this.props.device && !this.props.device.pinLocked && document.activeElement === document.body) {
        document.getElementById(tabId(tabOf(this.props.location)))?.focus()
      }
      syncLoads(this.props, prev)
      syncSettings(this.props, prev)
      syncPeerLoads(this.props, prev)
      const settingsOpen = tabOf(this.props.location) === "settings"
      if (settingsOpen && !this.timer) this.timer = setInterval(() => this.props.fetchDevices(), REFRESH_MS)
      if (!settingsOpen && this.timer) {
        clearInterval(this.timer)
        this.timer = undefined
      }
    },
  }),
)(DeviceScreenView)
