import "@/lib/reactCompat"
import { render } from "@testing-library/react"
import { onTestFinished, vi } from "vitest"
import { Provider } from "react-redux"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { makeStore, reducers } from "@/store"
import { routes } from "@/router"
import type { DeviceRow } from "../server/db/devices"
import { startFakeWled, type FakeOpts, type FakeWled } from "./fakeWled"
import { seeds, type Seed } from "./fixtures/seeds"
import { PathProbe } from "./pathProbe"
import { makeTestApp, type TestApp } from "./testApp"

/** `fetch` from before any stub: for reading a fake directly. */
export const realFetch = globalThis.fetch
// jsdom replaces AbortSignal, and Node's fetch rejects the replacement, so a device request gets its time limit from a race instead of a signal.
const withLimit = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out")), ms))])

/** A fake device that closes when the test ends. */
export async function startSeamFake(seed: Seed, opts?: FakeOpts): Promise<FakeWled> {
  const fake = await startFakeWled(seed, opts)
  onTestFinished(() => fake.close())
  return fake
}

/** The path the app's router is at. */
export const seamPath = () => document.querySelector("[data-seam-path]")?.textContent ?? ""

/** Renders the app's routes at `path` in a fresh store. */
// A plain MemoryRouter: a data router's navigations build a `Request` that rejects jsdom's AbortSignal.
export function renderSeamAt(path: string): void {
  render(
    <Provider store={makeStore(reducers)}>
      <MemoryRouter initialEntries={[path]}>
        <PathProbe />
        <Routes>
          {routes.map((r, i) => (r.index ? <Route key={i} index element={r.element} /> : <Route key={i} path={r.path} element={r.element} />))}
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

export type Seam<R> = { t: TestApp; fake: FakeWled; row: R; renderAt(path: string): void }

/**
 * A real app server and a fake Backyard, saved as a device unless `save` is false.
 * The browser's `/api` calls go to the server in process; the server's calls go to the fake over HTTP.
 * Undo the stubs with `vi.unstubAllGlobals()` in `afterEach`.
 */
export async function bootSeam(opts?: { startupDelayMs?: number; save?: true }): Promise<Seam<DeviceRow>>
export async function bootSeam(opts: { startupDelayMs?: number; save: false }): Promise<Seam<null>>
export async function bootSeam(opts: { startupDelayMs?: number; save?: boolean } = {}): Promise<Seam<DeviceRow | null>> {
  const t = makeTestApp({ startupDelayMs: opts.startupDelayMs ?? 50 })
  const fake = await startSeamFake(seeds.backyard)
  const row = opts.save === false ? null : t.addFake(fake, seeds.backyard)
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
  // A browser has ResizeObserver; Radix tooltips and menus need it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit = {}) => {
    // The server passes a (jsdom) URL object; Node's fetch takes its string.
    const url = String(input)
    if (!url.startsWith("/")) return withLimit(realFetch(url, { ...init, signal: undefined }), t.deps.config.deviceTimeoutMs)
    const res = await t.inject({ method: (init.method ?? "GET") as "GET", url, headers: init.headers as Record<string, string>, payload: init.body as string | undefined })
    return new Response(res.statusCode === 204 ? null : res.body, { status: res.statusCode, headers: res.headers as Record<string, string> })
  })
  return { t, fake, row, renderAt: renderSeamAt }
}
