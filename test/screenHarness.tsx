import "@/lib/reactCompat"
import { act, render } from "@testing-library/react"
import { vi } from "vitest"
import { Provider } from "react-redux"
import { MemoryRouter, Route as RouterRoute, Routes } from "react-router-dom"
import type { Device, LightsView, WledInfo } from "../shared/apiTypes"
import { makeStore, reducers } from "@/store"
import { routes } from "@/router"
import { seeds } from "./fixtures/seeds"

export type Reply = { status: number; body?: unknown }
/** A route answers a request, or returns undefined to fall through to the default replies. */
export type Route = (method: string, path: string, body: unknown) => Reply | undefined
export interface Call {
  method: string
  path: string
  body: unknown
}

export const backyard: Device = {
  id: "d1",
  name: "Backyard",
  host: "wled-backyard.local",
  port: 80,
  lastIp: "192.168.1.40",
  mac: "aabbccddeeff",
  online: true,
  lastSeen: "2026-11-24T10:00:00.000Z",
  pinLocked: false,
}
export const view: LightsView = { on: true, bri: 128, strands: [], segments: { used: 0, max: 16 }, notices: [], matrix: false }
/** The Backyard seed's info, with `over` on top. */
export const info = (over: Partial<WledInfo> = {}): WledInfo => ({ ...seeds.backyard.info, ...over })

/** Every request the app sent since `stubServer`, in order. */
export let calls: Call[] = []
let answer: Route = () => undefined
let devices: Device[] = [backyard]
let gates: Record<string, Promise<void>> = {}

/** The app server: the default replies, with `override` checked first. */
const server: Route = (method, path) => {
  if (method === "GET" && path === "/api/devices") return { status: 200, body: devices }
  if (method === "GET" && path === "/api/preferences") return { status: 200, body: {} }
  const m = path.match(/^\/api\/devices\/([^/]+)\/(.+)$/)
  if (!m) return undefined
  const [, , rest] = m
  if (method === "GET" && rest === "state") return { status: 200, body: { on: true, bri: 128, seg: [] } }
  if (method === "PATCH" && rest === "state") return { status: 200, body: { on: false, bri: 128, seg: [] } }
  if (method === "GET" && rest === "info") return { status: 200, body: info() }
  if (method === "GET" && rest === "config") return { status: 200, body: seeds.backyard.cfg }
  if (method === "GET" && rest === "pending-reboot") return { status: 200, body: [] }
  if (method === "GET" && rest === "lights") return { status: 200, body: view }
  if (method === "GET" && (rest === "effects" || rest === "palettes")) return { status: 200, body: [] }
  if (method === "POST" && rest === "reboot") return { status: 204 }
  if (method === "POST" && rest === "unlock") return { status: 204 }
  return undefined
}

/**
 * Stubs `fetch` and `matchMedia` with a fresh app server: the device list is
 * [backyard], no request is held, and `override` (if given) answers first.
 * Call it in `beforeEach`; undo it with `vi.unstubAllGlobals()` in `afterEach`.
 */
export function stubServer(override?: Route) {
  calls = []
  answer = override ?? (() => undefined)
  devices = [backyard]
  gates = {}
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("fetch", async (path: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET"
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined
    calls.push({ method, path, body })
    await gates[`${method} ${path}`]
    const r = answer(method, path, body) ?? server(method, path, body) ?? { status: 404, body: { error: "not_found", message: "No route." } }
    return new Response(r.status === 204 ? null : JSON.stringify(r.body), { status: r.status })
  })
}

/** Replaces the route that is checked before the default replies. */
export const setRoutes = (override: Route) => {
  answer = override
}
/** Sets what `GET /api/devices` returns. */
export const setDevices = (list: Device[]) => {
  devices = list
}
/** Holds the request `"<METHOD> <path>"` until the returned function is called. */
export function hold(key: string): () => void {
  let release!: () => void
  gates[key] = new Promise<void>((r) => (release = r))
  return release
}

export const flush = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve()
  })
export const count = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path).length

/** Renders the app's routes at `path` in a fresh store, then lets the first requests settle. Returns the store. */
// A plain MemoryRouter: a data router's navigations build a `Request` that rejects jsdom's AbortSignal.
export async function renderAt(path: string) {
  const store = makeStore(reducers)
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {routes.map((r, i) => (r.index ? <RouterRoute key={i} index element={r.element} /> : <RouterRoute key={i} path={r.path} element={r.element} />))}
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
  await flush()
  return store
}
