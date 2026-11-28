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

function entry(state: SettingsState, id: string): SettingsDevice {
  return (state.byId[id] ??= structuredClone(EMPTY))
}

export const formKey = (deviceId: string, section: FormSection) => `${deviceId}:${section}`

export const loadConfig = createApiThunk("settings/loadConfig", (id: string) => api.getConfig(id))
export const loadCaps = createApiThunk("settings/loadCaps", (id: string) => api.getCapabilities(id))
export const loadPins = createApiThunk("settings/loadPins", (id: string) => api.getPins(id).then((r) => r.pins))
export const scanNetworks = createApiThunk("settings/scanNetworks", (id: string) => api.scanNetworks(id).then((r) => r.networks))
const sendConfig = createApiThunk("settings/patchConfig", (req: SaveRequest) => api.patchConfig(req.deviceId, req.patch))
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
    formClosed(state) {
      state.form = null
    },
    reconnectDone(state) {
      state.reconnect = null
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
const { savingSet, pinSet, pinPatched } = settingsSlice.actions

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

/** Follows a save that moves the device to another network. The reconnect task fills it in. */
export const startReconnect =
  (_req: { deviceId: string; target: string; oldIp: string; apName: string }): Thunk<Promise<void>> =>
  async () => {}

/**
 * Sends a section's patch. On `pin_required` it opens the PIN dialog with the
 * request kept as `pending`, and `submitPin` runs it once more after the
 * unlock. A second `pin_required` (`retried`) ends in the error toast. On
 * success the reply is the device's config, and the open form starts over from it.
 */
export const saveSection =
  (req: SaveRequest, opts: { retried?: boolean } = {}): Thunk<Promise<WledConfig | null>> =>
  async (dispatch) => {
    dispatch(savingSet(true))
    const res = await dispatch(sendConfig(req))
    if (sendConfig.rejected.match(res)) {
      if (res.payload?.code === "pin_required" && !opts.retried) {
        dispatch(pinSet({ deviceId: req.deviceId, pending: req, busy: false, error: null, cooldownUntil: 0 }))
        return null
      }
      dispatch(savingSet(false))
      dispatch(toast("error", `Couldn't save ${req.label}`, [res.payload?.message, "Your changes are still here."].filter(Boolean).join(" ")))
      return null
    }
    void dispatch(fetchDevices())
    void dispatch(loadInfo(req.deviceId))
    void dispatch(loadPending(req.deviceId))
    if (req.after === "none") dispatch(toast("success", `${req.label} saved`))
    else if (req.after === "reboot") void dispatch(rebootNow(req.deviceId))
    else void dispatch(startReconnect({ deviceId: req.deviceId, target: req.target ?? "", oldIp: req.oldIp ?? "", apName: req.apName ?? "" }))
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
