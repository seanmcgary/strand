import { createSlice } from "@reduxjs/toolkit"
import type { DiscoveredDevice, Device } from "../../../shared/apiTypes"
import { api } from "@/api/client"
import { createApiThunk, type ThunkError } from "../createApiThunk"

export interface DevicesState {
  list: Device[]
  status: "idle" | "loading" | "ok" | "error"
  error: ThunkError | null
  /** The last scan of the network, for the Add device page. */
  discovery: {
    status: "idle" | "loading" | "ok" | "error"
    list: DiscoveredDevice[]
    error: ThunkError | null
    /** The scan that was started last; the answer of an older scan is ignored. */
    requestId: string | null
  }
}

const initialState: DevicesState = { list: [], status: "idle", error: null, discovery: { status: "idle", list: [], error: null, requestId: null } }

/** How often a screen that shows devices' online state reads the list again, so a device that drops or comes back shows without a reload. */
export const DEVICE_LIST_REFRESH_MS = 15_000

export const fetchDevices = createApiThunk<void, Device[]>("devices/fetch", () => api.listDevices())

export const discover = createApiThunk<void, DiscoveredDevice[]>("devices/discover", () => api.discover())
/** Looks for a WLED device at an address the user typed. Rejects with the server's message. */
export const probeHost = createApiThunk<string, DiscoveredDevice>("devices/probeHost", (host) => api.probeHost(host))
/** Adds the device at `host`. Rejects with the server's message. */
export const addDevice = createApiThunk<string, Device>("devices/addDevice", (host) => api.addDevice(host))
/** Removes the device from Strand (its scenes and looks go with it). Rejects with the server's message. */
export const removeDevice = createApiThunk<string, void>("devices/removeDevice", (id) => api.removeDevice(id))

export const devicesSlice = createSlice({
  name: "devices",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
    .addCase(fetchDevices.pending, (state) => {
      state.status = "loading"
      state.error = null
    })
    .addCase(fetchDevices.fulfilled, (state, action) => {
      state.list = action.payload
      state.status = "ok"
      state.error = null
    })
    .addCase(fetchDevices.rejected, (state, action) => {
      state.status = "error"
      state.error = action.payload ?? null
    })
    // The list drops the device at once, so the page it goes to does not show it while the list is read again.
    .addCase(removeDevice.fulfilled, (state, action) => {
      state.list = state.list.filter((d) => d.id !== action.meta.arg)
    })
    .addCase(discover.pending, (state, action) => {
      state.discovery = { status: "loading", list: [], error: null, requestId: action.meta.requestId }
    })
    .addCase(discover.fulfilled, (state, action) => {
      if (action.meta.requestId !== state.discovery.requestId) return
      state.discovery = { ...state.discovery, status: "ok", list: action.payload, error: null }
    })
    .addCase(discover.rejected, (state, action) => {
      if (action.meta.requestId !== state.discovery.requestId) return
      state.discovery = { ...state.discovery, status: "error", list: [], error: action.payload ?? null }
    })
  },
})
