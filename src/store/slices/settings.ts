import { createSlice, type ActionReducerMapBuilder, type PayloadAction, type ThunkDispatch, type UnknownAction } from "@reduxjs/toolkit"
import type { Capabilities, ConfigPatch, PinInfo, WledConfig } from "../../../shared/apiTypes"
import { api } from "@/api/client"
import { draftFor, isDirty, type FormSection, type SectionDraft } from "@/settings/sections"
import { createApiThunk, type ThunkError } from "../createApiThunk"
import { loadInfo, loadPending, rebootNow, type DevicePageState } from "./devicePage"
import { fetchDevices, type DevicesState } from "./devices"
import type { LightsState } from "./lights"
import { toast, type ToastsState } from "./toasts"

export type Load<T> = { status: "idle" | "loading" | "ok" | "error"; data: T | null; error: ThunkError | null }

export interface SettingsDevice {
  config: Load<WledConfig>
  caps: Load<Capabilities>
  pins: Load<PinInfo[]>
}

/** The open section's form. `key` is `${deviceId}:${section}`. */
export interface SettingsForm {
  key: string
  base: SectionDraft
  draft: SectionDraft
  saving: boolean
}

/** What a save does after the device accepts it. */
export type SaveAfter = "none" | "reboot" | "reconnect"

/** One section's save. The screen's handler adds `deviceId`. `target`, `oldIp` and `apName` are for a reconnect. */
export interface SaveRequest {
  deviceId: string
  section: FormSection
  label: string
  patch: ConfigPatch
  after: SaveAfter
  target?: string
  oldIp?: string
  apName?: string
}

/** The PIN dialog. `pending` is the save that asked for the PIN, if a save did. */
export interface PinState {
  deviceId: string
  pending: SaveRequest | null
  busy: boolean
  error: string | null
  cooldownUntil: number
}

export interface Reconnect {
  deviceId: string
  phase: "reconnecting" | "back" | "lost"
  started: number
  target: string
  oldIp: string
  ip: string
  apName: string
  seenDown: boolean
}

export interface SettingsState {
  byId: Record<string, SettingsDevice>
  form: SettingsForm | null
  pin: PinState | null
  reconnect: Reconnect | null
}

const IDLE = { status: "idle", data: null, error: null } as const
const EMPTY: SettingsDevice = { config: IDLE, caps: IDLE, pins: IDLE }
const initialState: SettingsState = { byId: {}, form: null, pin: null, reconnect: null }

const WRONG_PIN = "That PIN didn't work."
const WRONG_PIN_WAIT_MS = 3000
const RECONNECT_POLL_MS = 2000
/** An answer this long after the save counts as back, even if no poll saw the device down. */
const RECONNECT_SETTLE_MS = 6000
const RECONNECT_GIVE_UP_MS = 45_000

function entry(state: SettingsState, id: string): SettingsDevice {
  return (state.byId[id] ??= structuredClone(EMPTY))
}

export const formKey = (deviceId: string, section: FormSection) => `${deviceId}:${section}`

export const loadConfig = createApiThunk("settings/loadConfig", (id: string) => api.getConfig(id))
export const loadCaps = createApiThunk("settings/loadCaps", (id: string) => api.getCapabilities(id))
export const loadPins = createApiThunk("settings/loadPins", (id: string) => api.getPins(id).then((r) => r.pins))
export const scanNetworks = createApiThunk("settings/scanNetworks", (id: string) => api.scanNetworks(id).then((r) => r.networks))
const sendConfig = createApiThunk("settings/patchConfig", (req: SaveRequest) => api.patchConfig(req.deviceId, req.patch))
/** The reconnect poll's read of the info. It leaves the device page's info alone until the device is back. */
const pollInfo = createApiThunk("settings/reconnectInfo", (id: string) => api.getInfo(id))
const sendUnlock = createApiThunk("settings/unlock", ({ deviceId, pin }: { deviceId: string; pin: string }) => api.unlock(deviceId, pin))

type LoadThunk<T> = ReturnType<typeof createApiThunk<string, T>>

/** Tracks one of a device's settings loads. It keeps its old `data` while it runs and after it fails. */
function track<T>(builder: ActionReducerMapBuilder<SettingsState>, thunk: LoadThunk<T>, pick: (d: SettingsDevice) => Load<T>) {
  builder
  .addCase(thunk.pending, (state, action) => {
    const load = pick(entry(state, action.meta.arg))
    load.status = "loading"
    load.error = null
  })
  .addCase(thunk.fulfilled, (state, action) => {
    const load = pick(entry(state, action.meta.arg))
    load.status = "ok"
    load.data = action.payload
  })
  .addCase(thunk.rejected, (state, action) => {
    const load = pick(entry(state, action.meta.arg))
    load.status = "error"
    load.error = action.payload ?? { message: action.error.message ?? "" }
  })
}

export const settingsSlice = createSlice({
  name: "settings",
  initialState,
  reducers: {
    /** Opens a section's form, unless that form is already open (its draft is kept). */
    formOpened(state, action: PayloadAction<{ key: string; base: SectionDraft }>) {
      if (state.form?.key === action.payload.key) return
      state.form = { key: action.payload.key, base: action.payload.base, draft: action.payload.base, saving: false }
    },
    draftChanged(state, action: PayloadAction<SectionDraft>) {
      if (state.form) state.form.draft = action.payload
    },
    formDiscarded(state) {
      if (state.form) state.form.draft = state.form.base
    },
    /** Closes the form, and the PIN dialog of a save from it: that save is not sent. */
    formClosed(state) {
      const pending = state.pin?.pending
      if (state.form && pending && formKey(pending.deviceId, pending.section) === state.form.key) state.pin = null
      state.form = null
    },
    reconnectDone(state) {
      state.reconnect = null
    },
    reconnectSet(state, action: PayloadAction<Reconnect | null>) {
      state.reconnect = action.payload
    },
    openPin(state, action: PayloadAction<string>) {
      state.pin = { deviceId: action.payload, pending: null, busy: false, error: null, cooldownUntil: 0 }
    },
    savingSet(state, action: PayloadAction<boolean>) {
      if (state.form) state.form.saving = action.payload
    },
    /** The user typed in the PIN dialog: the last attempt's message goes. */
    pinTyped(state) {
      if (state.pin) state.pin.error = null
    },
    pinSet(state, action: PayloadAction<PinState | null>) {
      state.pin = action.payload
    },
    pinPatched(state, action: PayloadAction<Partial<Omit<PinState, "deviceId" | "pending">>>) {
      if (state.pin) Object.assign(state.pin, action.payload)
    },
  },
  extraReducers: (builder) => {
    track(builder, loadConfig, (d) => d.config)
    track(builder, loadCaps, (d) => d.caps)
    track(builder, loadPins, (d) => d.pins)
    builder.addCase(sendConfig.fulfilled, (state, action) => {
      const { deviceId, section } = action.meta.arg
      entry(state, deviceId).config = { status: "ok", data: action.payload, error: null }
      if (!state.form) return
      if (state.form.key === formKey(deviceId, section)) {
        const fresh = draftFor(section, action.payload)
        state.form.base = fresh
        state.form.draft = fresh
      }
      state.form.saving = false
    })
  },
})

export const { formOpened, draftChanged, formDiscarded, formClosed, reconnectDone, openPin, pinTyped } = settingsSlice.actions
const { savingSet, pinSet, pinPatched, reconnectSet } = settingsSlice.actions

type Root = {
  settings: SettingsState
  devicePage: DevicePageState
  devices: DevicesState
  lights: LightsState
  toasts: ToastsState
}
type SettingsDispatch = ThunkDispatch<Root, unknown, UnknownAction>
type Thunk<R> = (dispatch: SettingsDispatch, getState: () => Root) => R

export const selectSettings = (state: { settings: SettingsState }, id: string): SettingsDevice => state.settings.byId[id] ?? EMPTY

/** Whether the open form's draft differs from what the device has. */
export const selectFormDirty = (state: { settings: SettingsState }): boolean => {
  const form = state.settings.form
  return !!form && isDirty(form.base, form.draft)
}

const nameOf = (state: Root, id: string) => state.devices.list.find((d) => d.id === id)?.name ?? "The device"

/**
 * Polls the info every 2 s, from 2 s on, until the device answers again, and
 * gives up after 45 s, checked before each request and after each failed one.
 * An answer counts as back after a poll saw the device down, after 6 s, or
 * when its uptime started after the poll began (a reboot fast enough that no
 * poll saw it down). The poll also ends when `reconnect` is replaced, as by
 * another device's reconnect.
 */
const pollReconnect =
  (rc: Reconnect): Thunk<void> =>
  (dispatch, getState) => {
    let seenDown = rc.seenDown
    const current = () => {
      const now = getState().settings.reconnect
      return !!now && now.deviceId === rc.deviceId && now.started === rc.started && now.phase === "reconnecting"
    }
    /** Shows "lost" once the 45 s are up. Returns whether it did. */
    const gaveUp = () => {
      if (Date.now() - rc.started <= RECONNECT_GIVE_UP_MS) return false
      dispatch(reconnectSet({ ...rc, seenDown, phase: "lost" }))
      return true
    }
    const tick = async () => {
      if (!current() || gaveUp()) return
      const res = await dispatch(pollInfo(rc.deviceId))
      if (!current()) return
      if (pollInfo.fulfilled.match(res)) {
        const since = Date.now() - rc.started
        if (seenDown || since > RECONNECT_SETTLE_MS || res.payload.uptime <= Math.ceil(since / 1000)) {
          dispatch(reconnectSet({ ...rc, seenDown, phase: "back", ip: res.payload.ip }))
          void dispatch(fetchDevices())
          void dispatch(loadInfo(rc.deviceId))
          void dispatch(loadPending(rc.deviceId))
          void dispatch(loadConfig(rc.deviceId))
          return
        }
      } else seenDown = true
      // A request can wait out the server's device timeout: the limit holds after it too.
      if (gaveUp()) return
      setTimeout(tick, RECONNECT_POLL_MS)
    }
    setTimeout(tick, RECONNECT_POLL_MS)
  }

/** Follows a save that moves the device to another network: the reconnect view, and the poll that ends it. */
export const startReconnect =
  ({ deviceId, target, oldIp, apName }: { deviceId: string; target: string; oldIp: string; apName: string }): Thunk<void> =>
  (dispatch) => {
    const rc: Reconnect = { deviceId, phase: "reconnecting", started: Date.now(), target, oldIp, ip: "", apName, seenDown: false }
    dispatch(reconnectSet(rc))
    dispatch(pollReconnect(rc))
  }

/** After the reconnect gave up: waits another 45 s, with a new poll. */
export const keepWaiting = (): Thunk<void> => (dispatch, getState) => {
  const rc = getState().settings.reconnect
  if (rc?.phase !== "lost") return
  const next: Reconnect = { ...rc, phase: "reconnecting", started: Date.now() }
  dispatch(reconnectSet(next))
  dispatch(pollReconnect(next))
}

/**
 * Sends a section's patch. On `pin_required` it opens the PIN dialog with the
 * request kept as `pending`, unless the section's form has closed since, and `submitPin` runs it once more after the
 * unlock. A second `pin_required` (`retried`) ends in the error toast. On
 * success the reply is the device's config, and the open form starts over from it.
 */
export const saveSection =
  (req: SaveRequest, opts: { retried?: boolean } = {}): Thunk<Promise<WledConfig | null>> =>
  async (dispatch, getState) => {
    dispatch(savingSet(true))
    const res = await dispatch(sendConfig(req))
    if (sendConfig.rejected.match(res)) {
      if (res.payload?.code === "pin_required" && !opts.retried) {
        // The user discarded the draft and left while the save was in flight: nothing is left to send.
        if (getState().settings.form?.key !== formKey(req.deviceId, req.section)) {
          dispatch(savingSet(false))
          return null
        }
        dispatch(pinSet({ deviceId: req.deviceId, pending: req, busy: false, error: null, cooldownUntil: 0 }))
        return null
      }
      dispatch(savingSet(false))
      dispatch(toast("error", `Couldn't save ${req.label}`, [res.payload?.message, "Your changes are still here."].filter(Boolean).join(" ")))
      return null
    }
    void dispatch(fetchDevices())
    // A reconnect drops the device off the network at once; the reconnect poll reads these when it is back.
    if (req.after !== "reconnect") {
      void dispatch(loadInfo(req.deviceId))
      void dispatch(loadPending(req.deviceId))
    }
    if (req.after === "none") dispatch(toast("success", `${req.label} saved`))
    else if (req.after === "reboot") void dispatch(rebootNow(req.deviceId))
    else dispatch(startReconnect({ deviceId: req.deviceId, target: req.target ?? "", oldIp: req.oldIp ?? "", apName: req.apName ?? "" }))
    return res.payload
  }

/**
 * Sends the PIN. Does nothing while an unlock is in flight or during the wait
 * after a wrong PIN, so a fourth digit and an Enter together send one request.
 */
export const submitPin =
  ({ deviceId, pin }: { deviceId: string; pin: string }): Thunk<Promise<void>> =>
  async (dispatch, getState) => {
    const start = getState().settings.pin
    if (!start || start.deviceId !== deviceId || start.busy || Date.now() < start.cooldownUntil) return
    dispatch(pinPatched({ busy: true, error: null }))
    const res = await dispatch(sendUnlock({ deviceId, pin }))
    if (sendUnlock.rejected.match(res)) {
      if (res.payload?.code === "wrong_pin") dispatch(pinPatched({ busy: false, error: WRONG_PIN, cooldownUntil: Date.now() + WRONG_PIN_WAIT_MS }))
      else dispatch(pinPatched({ busy: false, error: res.payload?.message ?? "" }))
      return
    }
    // Cancel while the unlock was in flight already closed the dialog and let go of the pending save.
    const open = getState().settings.pin === null ? null : start
    dispatch(pinSet(null))
    void dispatch(fetchDevices())
    const loads = selectSettings(getState(), deviceId)
    if (loads.caps.error?.code === "pin_required") void dispatch(loadCaps(deviceId))
    if (loads.pins.error?.code === "pin_required") void dispatch(loadPins(deviceId))
    if (!open) return
    if (open.pending) await dispatch(saveSection(open.pending, { retried: true }))
    else dispatch(toast("success", `${nameOf(getState(), deviceId)} unlocked for 15 minutes`))
  }

/** Closes the PIN dialog. A save that was waiting for it is not sent; its draft stays. */
export const cancelPin = (): Thunk<void> => (dispatch, getState) => {
  const pin = getState().settings.pin
  if (!pin) return
  if (pin.pending) {
    dispatch(savingSet(false))
    dispatch(toast("info", "Not saved. The device's settings are still locked.", "Your changes are still here."))
  }
  dispatch(pinSet(null))
}
