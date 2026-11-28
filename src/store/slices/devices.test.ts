import { describe, expect, it, vi } from "vitest"
import type { Device } from "../../../shared/apiTypes"
import { api, ApiError } from "@/api/client"
import { makeStore } from "../index"
import { devicesSlice, discover, fetchDevices } from "./devices"

const device: Device = {
  id: "d1",
  name: "Porch",
  host: "porch.local",
  port: 80,
  lastIp: "10.0.0.2",
  mac: "aa:bb",
  online: true,
  lastSeen: null,
  pinLocked: false,
}

describe("devicesSlice", () => {
  // Fails if fetchDevices does not store the fetched list or mark the slice ok.
  it("fills the list when fetchDevices is fulfilled", async () => {
    vi.spyOn(api, "listDevices").mockResolvedValue([device])
    const store = makeStore({ devices: devicesSlice.reducer })

    await store.dispatch(fetchDevices())

    expect(store.getState().devices).toEqual({ list: [device], status: "ok", error: null, discovery: { status: "idle", list: [], error: null, requestId: null } })
  })

  // Fails if a rejected fetchDevices drops the server's error.
  it("stores the server error when fetchDevices is rejected", async () => {
    vi.spyOn(api, "listDevices").mockRejectedValue(new ApiError(504, "device_offline", "m"))
    const store = makeStore({ devices: devicesSlice.reducer })

    await store.dispatch(fetchDevices())

    expect(store.getState().devices).toEqual({
      list: [],
      status: "error",
      error: { status: 504, code: "device_offline", message: "m" },
      discovery: { status: "idle", list: [], error: null, requestId: null },
    })
  })

  // Fails if a scan that was started earlier but answers after a newer scan started replaces the newer scan's state.
  it("ignores the answer of a scan that is no longer the latest", async () => {
    const found = { mac: "aa", name: "Garage", ip: "10.0.0.3", host: "garage.local", ver: "0.15.0", ledCount: 1, arch: "esp32", alreadyAdded: false }
    let answerFirst!: (list: unknown[]) => void
    vi.spyOn(api, "discover")
    .mockReturnValueOnce(new Promise((r) => (answerFirst = r)) as never)
    .mockReturnValueOnce(new Promise(() => {}))
    const store = makeStore({ devices: devicesSlice.reducer })

    const first = store.dispatch(discover())
    store.dispatch(discover())
    answerFirst([found])
    await first

    expect(store.getState().devices.discovery).toMatchObject({ status: "loading", list: [] })
  })
})
