# Devices, Add Device and Settings UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the screens of the design that do not exist yet: the Devices page at `/`, the Add device page at `/add`, and the Settings tab's sections (Device, LED Hardware, Network, Sync, System, Advanced) with the PIN dialog, the save flows and the Wi-Fi reconnect flow.

**Architecture:** The server is complete except one discovery fix (Task 1). Pure modules in `src/settings/` hold the design's formatters, drafts, validation and diff rules. A new `settings` Redux slice holds the per-device config, capabilities and pins, the one open settings form, the PIN dialog and the reconnect flow. The device page renders a `SettingsView` in its Settings tab. Two new screens (`HomeScreen`, `AddScreen`) connect to the `devices` and `devicePage` slices. The browser talks only to the app server through `src/api/client.ts`, which already has every function these screens call.

**Tech Stack:** Node 24, TypeScript, React 19, Redux Toolkit + recompose, Tailwind v4, shadcn/ui and Radix (`radix-ui`), vitest, Testing Library + jsdom, Fastify 5 (Task 1 only), `bonjour-service` (Task 2 demo only).

**Spec:** UI and API contract: `docs/design/strand-wled-spec.html`. Server behavior: `docs/superpowers/specs/2026-10-23-app-server-design.md` (§8.2, §8.3, §12). Rule changes: `docs/superpowers/specs/2026-11-23-lights-presets-design.md` §4 and §6.7. Prior plan: `docs/superpowers/plans/2026-11-24-lights-presets.md` (its Tasks 14 and 17 built the primitives, toasts and device page this plan extends). Where the server spec and the design disagree, the server spec wins on server behavior and the design wins on UI. Read the design lines a task names before you start it.

## Global Constraints

Binding rules this change can touch:

- The browser talks only to the app server, never to a device, and never builds WLED JSON: CLAUDE.md "Architecture constraints". The one exception is the "Open WLED Advanced UI" link, which the user opens in a new tab.
- No polling of lighting state: CLAUDE.md. A Devices card reads `GET state` once. The device list (online status, not lighting state) is read again every 15 s on the Devices page, and on the device screen while a settings path is open (design line 6409; ruling 7). The System section reads `GET info` every 10 s while it is open (design lines 3104, 6416).
- Settings has no boot preset field and writes only `def.on` and `def.bri` for defaults: CLAUDE.md, lights spec §4 and §6.7. No screen lists, edits or deletes WLED presets.
- React hooks ban, `connect()` only in top-level screens, local UI state with `withState`: CONVENTIONS.md §3.
- API calls through `createApiThunk` and `src/api/client.ts` only: CONVENTIONS.md §4.
- Server endpoints, `ApiError`, `messages` in `server/errors.ts`: CONVENTIONS.md §5. Never log a request body or a PIN.
- shadcn CLI for new primitives, design tokens, a colocated `*.stories.tsx` for every component: CONVENTIONS.md §7.
- camelCase file names: CONVENTIONS.md §8.
- Commits: CONVENTIONS.md §9. Stage files by path; never `git add -A`. No co-author or attribution trailers.
- Testing guide: CONVENTIONS.md §10. Test at the outermost surface; one behavior, one test; no lower test that repeats an outer one. Every test has a `// Fails if …` line that names the production change that breaks it; the implementer writes it.
- Chained calls: CONVENTIONS.md §11 (`.fn()` aligns with the start of the line above).
- Task gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test <task paths>`. The full suite runs once, at commit review.
- Copy: every string in quotes in this plan is exact. Copy that is not in the design is listed in "Plan decisions" item 14, so the owner sees it at the gate.

**Frontend tokens and checks (every UI task):**

- Tokens: the CSS variables in `src/index.css`. Type: Geist Variable; Geist Mono Variable for hosts, IPs, MACs, GPIO numbers and hex. Layout: the design's `page()` container (line 2471): `max-w-6xl` by default, `max-w-3xl` on `/add`, 16 px gutters (`GUTTER` from `src/components/appHeader.tsx`).
- Class strings: copy them from "SHADCN/UI CLASS STRINGS" (design lines 1837-1961) and the lines each task names. `src/lib/dialogStyles.ts` already has `LABEL`, `FORM_DESCRIPTION`, `FORM_MESSAGE`, `INPUT`, `CARD`, `PRESSED`. No hard-coded colors.
- The template primitives `src/components/ui/{input,select,checkbox,toggle,textarea,label,card,radioCard,statusPill,metricReadout,combobox}.tsx` use stone colors and no app code imports them. Do not use them. Task 7 adds the design-token form parts.
- Breakpoints: no horizontal overflow at 375, 768 and 1440 px. The settings split view and the inline output editor start at 900 px (`(min-width: 900px)`, the design's `S.desktop`, line 1975). Read it with `matchMedia` in a `withState` + `lifecycle`, as `src/components/lights/paintEditor.tsx:178-190` does.
- Keyboard: every control is reachable with Tab and has a visible focus ring. Toggle groups (DHCP/Static, sync groups) are buttons with `aria-pressed`. Switches are `role="switch"` (the existing `Switch`). Checkboxes are `role="checkbox"` buttons with `aria-checked` (design line 4166).
- A control that is disabled with a reason uses `Button`'s `reason` prop (`src/components/ui/button.tsx`): it stays focusable, has `aria-disabled="true"` and an `aria-describedby` reason. A badge or chip with an explanation (`Consequence`, the boot-pin chip, the "Settings locked" badge) uses `Tooltip` and `aria-describedby`, not `title` alone.
- Dialogs use `DialogShell` (`src/components/dialogShell.tsx`) or the `Dialog*` parts. Focus goes back to the control that opened them.
- Reduced motion: spinners and animations use `motion-safe:`.
- A field error is a `<p role="alert">` with `id="<field>-msg"`; the control has `aria-invalid="true"` and `aria-describedby` that includes it (design `Field`, line 2360).

**Running the app for screenshots** (every UI task and Task 15):

1. `node test/demoDevices.ts` (Task 2): Backyard on 127.0.0.1:18081, Front Roof on :18082 (PIN `1234`), Garage on :18083, Desk Lamp on :18084, and "WLED" (factory name) on 0.0.0.0:18085, which the demo publishes over mDNS. A control endpoint on 127.0.0.1:18090 sets a fake's mode.
2. In a second terminal: `pnpm build && pnpm build:server && DATA_DIR=.tmp-data pnpm start`.
3. Add devices through the Add page, or with `curl -s -X POST -H 'Host: localhost' -H 'X-Strand-Request: 1' -H 'Content-Type: application/json' -d '{"host":"127.0.0.1:18081"}' localhost:3000/api/devices`. Add Backyard, Front Roof and Desk Lamp. Do not add Garage or WLED, so the Add page lists them as not added.
4. Make Desk Lamp offline: `curl -s -X POST '127.0.0.1:18090/mode?port=18084&mode=timeout'`. Back online: `mode=ok`.
5. Open `http://localhost:3000/`. Take screenshots at 375, 768 and 1440 px (Playwright MCP `browser_resize` and `browser_take_screenshot`). Delete `.tmp-data` afterward.

## Review Focus

These five conditions are the most likely to hurt a user, and no example in the design exercises them. The owning task has a test for each.

1. **A Wi-Fi save where the device reboots so fast that no poll sees it offline, or comes back at a new IP.** Expected: the reconnect view shows "Back online at <ip>" within one poll after the device answers with an uptime that started after the save, and names the old IP when it changed (Task 13).
2. **The PIN typed twice: the fourth digit auto-submits and the user also presses Enter, or a wrong PIN is retried at once.** Expected: one unlock request; after a wrong PIN, Unlock and the input stay disabled for 3 s with "Try again in N s."; after the right PIN, the pending save runs once (Task 6).
3. **The device drops offline while a section has unsaved changes, then comes back.** Expected: the form stays on screen, disabled, with the draft kept; when the device is back, the config re-read does not reset the draft (Task 7).
4. **A saved Wi-Fi network's password cleared, or a saved network removed.** Expected: the form blocks the save with "Enter a new password, or keep the saved one."; a saved network has no Remove button. The server's `422 unsupported_change` is never reached from the UI (Task 12).
5. **An address typed as `HTTP://192.168.1.90/`, with a port, or a discovered device on a port other than 80.** Expected: the probe finds it; Add from discovery adds it at its port (Tasks 1 and 5).

## Plan decisions

The design does not make these choices, or the plan changes what it says. Each one is here so the owner sees it at the gate.

1. **The settings form lives in Redux** (`settings.form`), not in `withState`. CONVENTIONS.md §3 puts form fields in local state, but three things outside one component need the draft: the screen's leave guard, the save thunk that runs again after a PIN unlock, and the base reset after a save. Section-only UI state (open disclosures, the amps text, shown passwords, open outputs) stays in `withState`.
2. **A save uses the `PATCH config` reply as the new config.** The design reads `GET config` again (line 2153). The real server reboots the device right after a Wi-Fi write (server spec §8.3 step 8), so a second read would fail and show "Couldn't save" for a save that worked.
3. **The PIN flow is serializable.** On `pin_required`, the save thunk stores its request in `settings.pin.pending` and opens the dialog. After a good unlock, the thunk runs that request once more. A second `pin_required` ends in the error toast; it does not open the dialog again.
4. **Reconnect "back" detection adds one rule** to the design's (`seenDown`, or 6 s since the save, line 4074): the device also counts as back when `info.uptime <= ceil((now − started) / 1000)`, that is, it started after the save. The server reboots the device (server spec §12.3), so a fast reboot can finish between two polls.
5. **LED save sends `hw.led.ins` only when the outputs changed.** The design always sends it (line 3618). An `ins` write re-creates the buses (server spec §8.3 step 4), so a limiter-only change must not blink the lights. `light["scale-bri"]` is always sent, as the design does.
6. **Capabilities need the PIN.** `GET capabilities` reads `/settings/s.js?p=2`, which WLED gates with the PIN (server spec §8.3 "Capabilities"); the mock never locks it. On `pin_required` the LED Hardware section shows a locked card with "Enter PIN". After any unlock, the slice reloads capabilities and pins that failed with `pin_required`.
7. **Load errors that the design leaves on a skeleton get a card:** the device list (Devices page) uses the device page's existing "Couldn't load your devices" card; a config or capabilities error other than `device_offline` shows "Couldn't load the settings", the error message, and "Try again". A `device_offline` error shows `OfflineSection` as the design does (line 2985).
8. **The leave guard covers in-app links and the tab keys**, not the browser's Back and Forward buttons. The design routes in memory, so it has no browser history to guard. A capture-phase click handler on the device screen catches every internal `<a href>` while the form is dirty; the tab arrow keys and Remove device use the same guarded navigate.
9. **The device list refresh runs on the Devices page, and on the device screen while a settings path is open (ruling 7).** The design refreshes it everywhere (line 6409). On Settings it lets a device that drops offline or comes back show while a section is open (RF3). The device screen's other tabs keep their current loads (prior plan Task 17).
10. **A device's scenes and looks are deleted with it** (`ON DELETE CASCADE`, lights spec §8). The Remove dialog keeps the design's text and adds one sentence: "Its scenes and looks in Strand are deleted."
11. **Discovery returns `host` with `:<port>` when the port is not 80**, so Add from the list reaches a device on another port (Task 1). The demo depends on it.
12. **An address that does not parse gets a message that says what to type:** `400 invalid_request` with "Enter a hostname or IP address, like 192.168.1.90 or wled-porch.local." (Task 1). Today the Add page would show "That request isn't valid."
13. **The theme menu is built** (design `Header`, lines 2474-2517). The prior plan left it out of `AppHeader`. The server spec §8.5 keeps the theme in browser storage (`strand.theme`).
14. **Copy that is not in the design:**
    - "Enter a new password, or keep the saved one." (a saved Wi-Fi password changed to empty; server spec §12.2)
    - "LED Hardware is locked" / "<name> asks for its settings PIN before Strand can read its LED hardware." / "Enter PIN" (decision 6)
    - "Couldn't load the settings" / "Try again" (decision 7)
    - "Its scenes and looks in Strand are deleted." (decision 10)
    - "Enter a hostname or IP address, like 192.168.1.90 or wled-porch.local." (decision 12)
    - Reasons on disabled buttons: Add output "This chip handles up to <maxLeds> LEDs in total." (the design's `ledErrors` total text); Wi-Fi Add "This device keeps up to three Wi-Fi networks."
    - "Offline. You can still remove it from Strand." (the phone list's Device row while the device is offline; Decisions, entry 5)
    - "The device is offline." (the Save bar while the device is offline, and the reason on buttons disabled offline; ruling 18)
    - "Wait for the device to finish restarting." (the Save bar while the device reboots; Decisions, entry 15)
    - "Waiting for the device's info." (Copy diagnostics before the info loads; ruling 18)
    - "Enter all four digits." (Unlock before the PIN is complete; ruling 18)
    - "To join an open network, add it as a new network." (an open network in the scan list, for a saved entry; ruling 17)
    - "Enter the password for <ssid>." (also for a saved entry renamed to another network with no new password; Decisions, entry 8)
    - "can't check" (Devices in sync: an online device whose config could not be read; Decisions, entry 11)

## Differences from the design

| # | Design | This plan | Reason |
|---|---|---|---|
| D1 | Network `NetEntry` has Remove on every entry when there are two or more (line 3843) | Remove only on an entry added in this draft (its `key` starts with `n`) | Server spec §12.1: the JSON API cannot remove a saved network; the server answers `422`. |
| D2 | A saved client password can be cleared ("Change", then empty) | Blocked with the field error in decision 14 | Server spec §12.2. |
| D3 | `confirmReconnect` adds "The new hostname or static IP takes effect after the next reboot." when a reboot change is also pending (line 6141) | Line dropped | Server spec §12.3: the reconnect is a reboot, so those changes apply now. |
| D4 | Reconnect detection: `seenDown` or 6 s (line 4074) | Adds the uptime rule | Decision 4. |
| D5 | Save reads `GET config` again (line 2153) | Uses the `PATCH` reply | Decision 2. |
| D6 | LED save always sends `hw.led.ins` (line 3618) | Only when outputs changed | Decision 5. |
| D7 | Advanced link opens `http://<info.ip ?? lastIp>/settings` (line 3166) | `wledSettingsUrl(device)`: the saved host, plus the port when it is not 80 | Kept from the prior plan (commit 97de739): a device added at a port needs it. |
| D8 | Pending-reboot banner compares config with boot config | Server's `pending_reboot` list; it can also say "Wi-Fi" when the reboot after a Wi-Fi save failed | Server spec §12.4 and `server/routes/settings.ts` (the `"Wi-Fi"` entry). |
| D9 | Reviewer "Prototype controls" panel (lines 6232-6403) | Not built | Not part of the product (lights plan decision 19). |
| D10 | No boot preset field exists in the design's Device section | Nothing to drop; the rule stays: Device writes only `id.name`, `def.on`, `def.bri` | CLAUDE.md; lights spec §4, §6.7. |
| D11 | Device list refresh everywhere; card state pushed by the mock | Devices page, and the device screen while a settings path is open (ruling 7); card state read once, and again when the device comes back online | Decision 9; CLAUDE.md (no polling of lighting state). |
| D12 | "Save and reconnect?" names the access point as it is now (`f.base.ap.ssid`, line 4026) | Names the access point the save leaves: the draft's name, else the saved one | The device restarts with the saved access point, and the "lost" view names the same one (Decisions, entries 9 and 10). |
| D13 | Offline: every section row but Advanced is "Unavailable while offline" (lines 2952-2954) | The Device row stays a link ("Offline. You can still remove it from Strand."), and Settings › Device shows the offline card with Remove device | A dead controller could not be removed otherwise (Decisions, entry 5). |

## File structure

```
server/routes/devices.ts            probe: invalid-host message
server/routes/discovery.ts          host keeps a non-80 port
server/errors.ts                    + messages.invalidHost
test/fakeWled.ts                    + FakeOpts.host (listen address)
test/demoDevices.ts                 + PIN, Desk Lamp, mDNS "WLED", control endpoint
test/screenHarness.tsx              stubbed server, renderAt(path), calls, count (from deviceScreen.test.tsx)
test/seamApp.tsx                    real server + fake devices for seam tests (from deviceScreen.test.tsx)
src/settings/format.ts              formatters, IPv4 helpers, groupsText
src/settings/ledModel.ts            LED draft, pins, types, memory, supply, diff, errors
src/settings/netModel.ts            network draft, patch, classify, errors
src/settings/syncModel.ts           sync draft, patch, errors, devices-in-sync rows
src/settings/sections.ts            SECTIONS, summaries, device draft, system rows, drafts
src/lib/theme.ts                    read, save, apply the theme
src/store/slices/settings.ts        config/caps/pins loads, form, save, PIN, reconnect
src/store/slices/devices.ts         + discovery, probe, add, remove
src/store/slices/devicePage.ts      + setBrightness
src/screens/homeScreen.tsx          Devices page
src/screens/addScreen.tsx           Add device page
src/screens/deviceScreen.tsx        Settings tab, PIN dialog, leave guard
src/router.tsx                      + /add
src/components/appHeader.tsx        + actions slot, ThemeMenu
src/components/themeMenu.tsx
src/components/devices/deviceCard.tsx    Lamp, LockBadge, OnlineCard, OfflineCard
src/components/devices/resultCard.tsx
src/components/device/deviceHeader.tsx   + "Settings locked" button
src/components/device/rebootDialog.tsx   lifted out of deviceBanners.tsx
src/components/settings/formParts.tsx    Field, SwitchRow, Consequence, Disclosure, SettingsCard, SectionHead, SaveBar, NativeSelect, ToggleChip, CheckRow
src/components/settings/settingsView.tsx SettingsView, SectionList, SectionView, OfflineSection, SectionSkeleton, LoadErrorCard
src/components/settings/advancedSection.tsx  (replaces device/settingsPanel.tsx)
src/components/settings/deviceSection.tsx
src/components/settings/systemSection.tsx
src/components/settings/ledSection.tsx
src/components/settings/outputEditor.tsx
src/components/settings/networkSection.tsx   + NetEntry, SavedPassword
src/components/settings/reconnectView.tsx
src/components/settings/syncSection.tsx      + SyncPreview
src/components/settings/settingsDialogs.tsx  Leave, Remove, ConfirmLed, ConfirmReconnect, ConfirmRebootSave, Scan, Copy
src/components/settings/pinDialog.tsx
src/components/ui/progressBar.tsx       design PROGRESS classes, `label`
src/components/ui/dropdownMenu.tsx      + RadioGroup, RadioItem, Label
src/components/ui/badge.tsx             + "outline" variant
```

---

### Task 1: Discovery keeps the port, and a clear invalid-host message

review: no

**Files:**
- Modify: `server/routes/discovery.ts`, `server/routes/devices.ts`, `server/errors.ts`
- Test: `server/routes/discovery.test.ts`, `server/routes/devices.test.ts`

**Interfaces:**
- Consumes: `toDiscovered` (`server/routes/devices.ts`), `deps.wledPort`, `makeTestApp({ browse, wledPort })` (`test/testApp.ts`), `startFakeWled` (`test/fakeWled.ts`).
- Produces:
  - `GET /api/discovery`: an item found at a port other than `deps.wledPort` has `host` `"<name or ip>:<port>"`. At `deps.wledPort`, `host` is unchanged.
  - `messages.invalidHost(): string` → "Enter a hostname or IP address, like 192.168.1.90 or wled-porch.local." `POST /api/devices/probe` and `POST /api/devices` answer `400 invalid_request` with it when `normalizeHost` returns `null` (an empty or blank host included). A body that fails the schema keeps `messages.invalidRequest()`.

- [ ] **Step 1: Write the failing tests.**
  - `discovery.test.ts` "keeps a port other than 80 in host": `browse` returns `{ host: "wled-garage.local", port: f.port, addresses: ["127.0.0.1"] }` with `wledPort: 80` → item `host` is `` `wled-garage.local:${f.port}` ``. Then `POST /api/devices` with that `host` → `201`, `port: f.port` (Review Focus 5).
  - `devices.test.ts` "explains an address that does not parse": probe `{ host: "  " }` and `{ host: "wled porch" }` → `400`, `{ error: "invalid_request", message: "Enter a hostname or IP address, like 192.168.1.90 or wled-porch.local." }`.
  - `devices.test.ts` "finds an address typed with a scheme, a path and upper case": probe `` `HTTP://127.0.0.1:${f.port}/settings` `` → `200`, `host: "127.0.0.1"` (Review Focus 5).
- [ ] **Step 2: Run** `pnpm test server/routes/discovery.test.ts server/routes/devices.test.ts`. Expected: FAIL on the first two.
- [ ] **Step 3: Implement.** In `discovery.ts`, add `:${c.port}` to the host when `c.port !== deps.wledPort`. In `devices.ts`, throw `messages.invalidHost()` from `probeHost`.
- [ ] **Step 4: Gate.** `pnpm exec tsc --noEmit && pnpm lint && pnpm test server/routes`. Expected: PASS.
- [ ] **Step 5: Commit.**

```bash
git add server/routes/discovery.ts server/routes/devices.ts server/errors.ts server/routes/discovery.test.ts server/routes/devices.test.ts
git commit -m "fix(server): keep a discovered device's port and explain a bad address"
```

### Task 2: Demo devices for every Devices and Settings state

review: no

**Files:**
- Modify: `test/fakeWled.ts` (`FakeOpts.host`), `test/demoDevices.ts`
- Test: `test/fakeWled.test.ts`

**Interfaces:**
- Consumes: `startFakeWled`, `seeds` (`backyard`, `frontRoof`, `garage`, `deskLamp`, `wled`), `Bonjour` from `bonjour-service`.
- Produces:
  - `FakeOpts.host?: string`: the listen address, default `"127.0.0.1"`.
  - `node test/demoDevices.ts` starts: Backyard :18081 (as now), Front Roof :18082 with `pin: "1234"` (as now, plus the PIN), Garage :18083 (as now), Desk Lamp :18084 (`seeds.deskLamp`), WLED :18085 (`seeds.wled`, `host: "0.0.0.0"`). It publishes WLED with `new Bonjour().publish({ name: "wled-778899", type: "wled", port: 18085, host: "wled-778899.local" })` and unpublishes on SIGINT.
  - A control server on 127.0.0.1:18090: `POST /mode?port=<n>&mode=<FakeMode>` calls that fake's `setMode` and answers 204; an unknown port answers 404. The script prints every URL and the control usage line.

- [ ] **Step 1: Write the failing test** "listens on the requested address": `startFakeWled(seeds.garage, { host: "0.0.0.0" })` → `GET http://127.0.0.1:<port>/json/info` answers with Garage's MAC.
- [ ] **Step 2: Run** `pnpm test test/fakeWled.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the option and the demo script.
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test test`. Run `node test/demoDevices.ts`; `curl -s 127.0.0.1:18084/json/info` names "Desk Lamp"; `curl -s -X POST '127.0.0.1:18090/mode?port=18084&mode=timeout'` then `curl -m 2 127.0.0.1:18084/json/info` times out. With the server running, `curl -s -H 'Host: localhost' localhost:3000/api/discovery` lists "WLED" with `host` `wled-778899.local:18085` (needs a LAN interface for mDNS; note it in the report if the machine has none).
- [ ] **Step 5: Commit.**

```bash
git add test/fakeWled.ts test/fakeWled.test.ts test/demoDevices.ts
git commit -m "test: add PIN, offline and discoverable demo devices"
```

### Task 3: Settings model helpers

review: yes (validation rules, pin allocation, network classification)

**Files:**
- Create: `src/settings/format.ts`, `src/settings/ledModel.ts`, `src/settings/netModel.ts`, `src/settings/syncModel.ts`, `src/settings/sections.ts`
- Test: `src/settings/ledModel.test.ts`, `src/settings/netModel.test.ts`, `src/settings/syncModel.test.ts`, `src/settings/sections.test.ts`

**Interfaces:**
- Consumes: `WledConfig`, `WledInfo`, `Capabilities`, `PinInfo`, `LedOutput`, `ConfigPatch`, `Device` (`shared/apiTypes.ts`); `briToPct` (`shared/brightness.ts`); `plural`, `pinLabel`, `rangeLabel` (`src/lights/model.ts`); `relativeTime` (`src/lib/utils.ts`).
- Produces (each a port of the named design function; copy every string verbatim):
  - `format.ts` (design lines 198-296): `formatAmps(mA: number): string`, `uptimeShort(sec: number): string`, `uptimeLong(sec: number): string`, `formatMac(mac: string): string`, `formatKB(bytes: number): string`, `formatMB(bytes: number): string`, `archLabel(arch: string): string`, `elapsed(sec: number): string`, `rssiQuality(rssi: number): "Excellent" | "Good" | "Fair" | "Weak"`, `formatRssi(rssi: number): string`, `rssiBars(rssi: number): 1 | 2 | 3 | 4`, `ipToString(ip: number[]): string`, `isZeroIp(ip: number[]): boolean`, `parseIp(text: string): number[] | null`, `isValidSubnet(ip: number[]): boolean`, `groupsText(mask: number): string` (line 2902).
  - `ledModel.ts` (lines 1679-1836, 3194-3229):
    - `COLOR_ORDERS`, `LEDMA_PRESETS`, `PWM_LABELS`, `BOOT_WARNING` = "May stop the board from booting if the strip pulls this pin."
    - `type LedKind = "digital" | "digital2" | "pwm" | "relay" | "network" | "other"`; `kindOf(t?: LedType): LedKind`; `isDigital(t?: LedType): boolean`; `pinSlots(t?: LedType): string[]`; `channels(t?: LedType): number`; `outputMemory(o: OutputDraft, t?: LedType): number`; `maPerLed(ledma: number): number`.
    - `type LedType = Capabilities["ledTypes"][number]`; `type OutputDraft = LedOutput & { key: string; customStart: boolean; ledmaCustom: boolean }`; `type LedDraft = { outs: OutputDraft[]; maxpwr: number; scaleBri: number }`.
    - `toLedDraft(cfg: WledConfig): LedDraft`, `fromLedDraft(d: LedDraft): { maxpwr: number; ins: LedOutput[] }`, `autoStarts(outs: OutputDraft[]): OutputDraft[]`, `outputsChanged(base: LedDraft, next: LedDraft): boolean`.
    - `recommendedSupply(outs: OutputDraft[], types: LedType[]): { fullWhiteA: number; typicalA: number }`.
    - `type PinOption = { p: number; disabled: boolean; note?: string; warn?: "boot" | "strapping" }`; `pinOptions(pins: PinInfo[], caps: Capabilities, outs: OutputDraft[], outIndex: number, slotIndex: number, slotNames: string[]): PinOption[]`; `firstFreePin(pins: PinInfo[], caps: Capabilities, outs: OutputDraft[], exclude?: number[]): number`.
    - `typeName(types: LedType[], i: number): string`, `describeOutput(o: OutputDraft, types: LedType[]): string`, `diffLines(base: LedDraft, next: LedDraft, types: LedType[]): string[]`.
    - `ledErrors(d: LedDraft, caps: Capabilities): Record<string, string>` (keys `o<i>.pin<j>`, `o<i>.len`, `o<i>.start`, `o<i>.skip`, `o<i>.ledma`, `total`, `maxpwr`); `ledTotals(d: LedDraft, caps: Capabilities): { leds: number; mem: number; memPct: number; digital: number; pwmPins: number }`; `ampsText(mA: number): string`.
    - `typeReason(lt: LedType, o: OutputDraft, totals: ReturnType<typeof ledTotals>, caps: Capabilities): string` (the design's `why`, line 3384); `TYPE_GROUPS: [string, LedKind][]` = `[["Digital (1 wire)","digital"],["Digital (2 wire)","digital2"],["PWM","pwm"],["On/Off relay","relay"],["Network","network"]]`.
    - `changeType(o: OutputDraft, nt: LedType, pins: PinInfo[], caps: Capabilities, others: OutputDraft[]): OutputDraft` (the design's `A.outType`, line 3566); `newOutput(d: LedDraft, pins: PinInfo[], caps: Capabilities, key: string): OutputDraft` (the design's `A.addOutput`, line 3580).
  - `netModel.ts` (lines 3637-3721, 4048-4055):
    - `AP_BEHAVIORS: { v: number; label: string }[]` (four entries, line 3637); `type NetEntryDraft = { key: string; ssid: string; pskl: number; psk: string | null; secured: boolean | null; mode: "dhcp" | "static"; ip: string; gw: string; sn: string }`; `type NetDraft = { nets: NetEntryDraft[]; mdns: string; ap: { ssid: string; pskl: number; psk: string | null; chan: number; behav: number; hide: boolean } }`.
    - `netToDraft(cfg: WledConfig): NetDraft`, `netEntry(n: NetEntryDraft): WifiEntry`, `netPatch(d: NetDraft): ConfigPatch`, `netClassify(base: NetDraft, d: NetDraft): { reconnect: boolean; reboot: boolean }`, `netErrors(d: NetDraft): Record<string, string>` (keys `n<i>.ssid|psk|ip|gw|sn`, `mdns`, `ap.ssid`, `ap.psk`).
    - `netErrors` adds one rule to the design (D2): `n.psk === ""` and `n.pskl > 0` → `n<i>.psk` = "Enter a new password, or keep the saved one." It comes before the design's `secured` rule.
    - `newNetEntry(key: string): NetEntryDraft` (line 4011), `isSavedEntry(n: NetEntryDraft): boolean` (`key` starts with `w`), `staticGuess(currentIp: string): Pick<NetEntryDraft, "ip" | "gw" | "sn">` (line 4002), `reconnectTarget(base: NetDraft, d: NetDraft): string` (line 4048).
  - `syncModel.ts` (lines 4102-4245): `GROUPS`, `type SyncDraft = { send: SyncConfig["send"]; recv: SyncConfig["recv"]; recvOn: boolean }`, `syncToDraft(cfg: WledConfig): SyncDraft`, `syncPatch(d: SyncDraft): ConfigPatch`, `syncErrors(d: SyncDraft): { sendGrp: string; recvGrp: string }`, `type SyncRow = { name: string; kind: "offline" | "checking" | "both" | "out" | "in"; text: string }`, `syncRows(name: string, d: SyncDraft, others: { device: Device; config: WledConfig | null }[]): SyncRow[]` (rows with no shared group left out).
  - `sections.ts` (lines 2893-2925, 3014-3020, 3084-3097, 3155-3162):
    - `type SectionId = "device" | "led-hardware" | "network" | "sync" | "system" | "advanced"`; `type FormSection = "device" | "led-hardware" | "network" | "sync"`; `SECTIONS: { id: SectionId; title: string; icon: IconName }[]` (line 2893).
    - `sectionSummary(id: SectionId, cfg: WledConfig | null, info: WledInfo | null): string | null`.
    - `type DeviceDraft = { name: string; def: { on: boolean; bri: number } }`; `deviceToDraft(cfg)`, `devicePatch(d: DeviceDraft): ConfigPatch` (`{ id: { name: d.name.trim() }, def: { on, bri } }`), `deviceErrors(d: DeviceDraft): { name: string }`.
    - `type SectionDraft = { section: "device"; v: DeviceDraft } | { section: "led-hardware"; v: LedDraft } | { section: "network"; v: NetDraft } | { section: "sync"; v: SyncDraft }`; `draftFor(section: FormSection, cfg: WledConfig): SectionDraft`; `isDirty(base: SectionDraft, draft: SectionDraft): boolean` (network compares `netPatch`, sync compares `syncPatch`, the others compare the drafts, as the design's `proj`, line 2123).
    - `systemRows(info: WledInfo, uptime: number): [string, string][]` (ten rows, line 3084); `diagnosticsText(name: string, info: WledInfo, uptime: number, nowIso: string): string` (line 3155).

- [ ] **Step 1: Write the failing tests** (values from the design seeds and `capabilitiesFor`, design lines 315-376; call these fixtures `ESP32_CAPS` and `ESP32_PINS` with owners `{ 0: "Button", 16: "LEDs", 17: "LEDs" }`):
  - `ledModel.test.ts`:
    - `pinOptions` for Backyard output 0 slot 0 → GPIO 0 disabled with note "in use by Button" and `warn: "boot"`; GPIO 17 disabled "used by Output 2"; GPIO 16 enabled; GPIO 34-39 absent; GPIO 6-11 absent.
    - `firstFreePin(ESP32_PINS, ESP32_CAPS, Backyard outs)` → `1` (skips 0, 16, 17, and prefers a pin with no boot or strapping bit over 2).
    - `diffLines` for output 1 `len` 150 → 100 and maxpwr 5000 → 0 → `["Output 1: 150 → 100 LEDs", "Turn the current limiter off"]`; a removed output 2 → `"Remove Output 2 (WS281x RGB, GPIO 17, 150 LEDs)"`; a new output → `"Add Output 3: WS281x RGB, GPIO 1, 30 LEDs"`.
    - `ledErrors`: total 16385 → `total` "This chip handles up to 16,384 LEDs in total."; len 2049 → "One output can drive up to 2,048 LEDs."; PWM RGB output with pin `[-1,4,5]` → `o0.pin0` "Choose a pin for Red."; maxpwr 100 → "Enter 0.25 to 65 A."; maxpwr 0 → no `maxpwr`.
    - `ledTotals` for Backyard → `{ leds: 300, mem: 4200, digital: 2 }`, `memPct` ≈ 4.83; `recommendedSupply` → `{ typicalA: 6, fullWhiteA: 17 }`.
    - `autoStarts` with output 2 `customStart: false` after output 1 grows to 200 → output 2 `start` 200; with `customStart: true` → unchanged.
    - `changeType` from WS281x (pin `[16]`, len 150) to PWM RGB → `pin` `[16, x, y]` with two free pins, `len` 1; back to WS281x → `len` 30.
  - `netModel.test.ts`:
    - `netClassify`: SSID list change → `{ reconnect: true }`; `psk` set → reconnect; hostname change → `{ reconnect: false, reboot: true }`; static IP change → reboot; `ap.behav` change → neither.
    - `netErrors`: empty SSID "Enter the network name."; 33 characters "Network names are at most 32 characters."; duplicate "This network is already in the list."; psk "abc" "Wi-Fi passwords are 8 to 63 characters."; saved entry (`pskl` 12) with psk `""` → "Enter a new password, or keep the saved one." (Review Focus 4); new entry, `secured: true`, psk `""` → "Enter the password for HomeNet-IoT."; static ip `0.0.0.0` → "Enter an address like 192.168.1.50."; gateway `10.0.0.1` with ip `192.168.1.50`/24 → "The gateway must be on the same subnet as the address."; subnet `255.0.255.0` → "Enter a subnet mask like 255.255.255.0."; mdns `wled_x` → "Use letters, digits and hyphens only."; `-wled` → "It can't start or end with a hyphen."; AP name `""` → "The access point needs a name."; AP psk "short" → "Use 8 to 63 characters, or leave it empty for an open access point."
    - `netPatch(netToDraft(cfg))` for Backyard → `{ id: { mdns: "wled-backyard" }, nw: { ins: [{ ssid: "HomeNet", pskl: 12, ip: [0,0,0,0], gw: [0,0,0,0], sn: [255,255,255,0] }] }, ap: { ssid: "WLED-AP", pskl: 8, chan: 1, behav: 0, hide: false } }` (no `psk` keys).
    - `reconnectTarget` with a new entry "HomeNet-IoT" → "HomeNet-IoT"; with only an AP change → "HomeNet".
  - `syncModel.test.ts`: `syncRows` for Backyard (send groups 1, receive 1) with Front Roof (recv grp 1, send off) → `{ kind: "out", text: "follows Backyard (group 1)" }`; with Desk Lamp offline → `{ kind: "offline", text: "offline, can't check" }`; config `null` → "checking…"; both ways → "mirror each other (group 1)"; no shared group → no row. `syncErrors` with `send.en` and grp 0 → "Pick at least one group to send to."; `recvOn` and grp 0 → "Pick at least one group, or turn receiving off.". `groupsText(0b101)` → "groups 1 and 3"; `groupsText(0b111)` → "groups 1, 2 and 3".
  - `sections.test.ts`: `sectionSummary` for Backyard → device "Backyard · turns on at boot to 50%", led-hardware "2 outputs · 300 LEDs · 5.0 A limit", network "HomeNet · 192.168.1.42 · wled-backyard.local", sync "Sending to group 1 · receiving from group 1", system "WLED 0.16.0 · ESP32 · up 4 d 12 h", advanced "Open the WLED settings for everything else"; Front Roof led-hardware "1 output · 300 LEDs · no current limit"; system with `info` `null` → `null`. `systemRows` for Backyard info → "0.16.0 (build 2510180)", "ESP32 · 240 MHz · 4 MB flash", "a4:cf:12:34:56:78", "4 days, 12 hours", "-52 dBm · Good", "142 kB", "48 / 983 kB", "300 LEDs · 42 FPS"; with `pwr` 1234 → "1.2 A of 5.0 A"; with `maxpwr` 0 → "Limiter off". `diagnosticsText` starts with "Backyard (Strand diagnostics, 2026-11-28T10:00:00.000Z)" and has "WLED version: 0.16.0 (build 2510180)". `deviceErrors` → "Give the device a name." for "  "; "Keep it to 32 characters (33 now)." for 33 characters. `isDirty` for a network draft that toggles a password to `""` and back to `null` → `false`.
- [ ] **Step 2: Run** `pnpm test src/settings`. Expected: FAIL.
- [ ] **Step 3: Implement** the five modules. No module reads `window`, `Date.now()` or the store.
- [ ] **Step 4: Gate.** `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/settings`. Expected: PASS.
- [ ] **Step 5: Commit.**

```bash
git add src/settings
git commit -m "feat(web): add settings model helpers"
```

### Task 4: App header actions, theme menu and the Devices page

review: no

Design lines: `Header` 2474-2518, `DevicesPage` 2541-2572, `OnlineCard` 2574-2597, `OfflineCard` 2599-2619, `patchLight` and actions 2621-2660, `Lamp` 2441-2450, `LockBadge` 2437, `StatusText` 2430, boot refresh 6409.

**Files:**
- Create: `src/lib/theme.ts`, `src/components/themeMenu.tsx`, `src/components/devices/deviceCard.tsx`, stories for both components, `test/screenHarness.tsx`
- Modify: `src/components/appHeader.tsx` (+ story), `src/components/ui/dropdownMenu.tsx` (+ story), `src/components/ui/badge.tsx`, `src/screens/homeScreen.tsx`, `src/store/slices/devicePage.ts`, `src/entryClient.tsx`, `src/screens/deviceScreen.test.tsx` (use the harness)
- Test: `src/screens/homeScreen.test.tsx`, `src/components/themeMenu.test.tsx`

**Interfaces:**
- Consumes: `fetchDevices` (`devices` slice); `loadDeviceState`, `setPower`, `retryDevice`, `selectDevicePage` (`devicePage` slice); `toast`; `Switch`, `Slider`, `Skeleton`, `Button`, `Icon`, `Badge`, `Tooltip*`; `StatusText` (`src/components/device/deviceHeader.tsx`); `StrandMark`, `GUTTER` (`appHeader.tsx`); `briToPct`.
- Produces:
  - `test/screenHarness.tsx`: `stubServer(routes?: Route)`, `renderAt(path: string): Promise<void>`, `calls: Call[]`, `count(method, path): number`, `flush()`. It moves the stubbed-fetch server, `open()` and `flush()` out of `src/screens/deviceScreen.test.tsx` unchanged; that file imports them. `stubServer` takes an `override` and keeps the default routes.
  - `type Theme = "system" | "dark" | "light"`; `readTheme(): Theme` (localStorage `strand.theme`, try/catch, default `"system"`), `saveTheme(t: Theme): void`, `applyTheme(t: Theme): void` (sets or removes `data-theme` on `document.documentElement`). `entryClient.tsx` calls `applyTheme(readTheme())` before render.
  - `ThemeMenu()`: a ghost icon button, `aria-label="Theme"`, icon `moon` when the resolved theme is dark, else `sun`. The menu has the label "Theme" and a radio group: "System" (`monitor`), "Dark" (`moon`), "Light" (`sun`). Picking one saves and applies it. `dropdownMenu.tsx` gains `DropdownMenuRadioGroup`, `DropdownMenuRadioItem` (class `MENU_RADIO_ITEM`, design line 1960, check in the indicator) and `DropdownMenuLabel`, from the shadcn new-york source.
  - `AppHeader({ toasts, actions?: ReactNode })`: `actions` before `ThemeMenu`, in a `ml-auto flex items-center gap-1.5` group.
  - `Badge` variant `outline`: `"text-muted-foreground"` (design line 1884).
  - `setBrightness({ id, bri }: { id: string; bri: number }): Thunk<Promise<void>>` in `devicePage.ts`: sets `state` to `{ on: true, bri }` at once, sends `api.patchState(id, { bri, on: true })`, and on an error restores the old state and toasts `("error", "Couldn't change the lights", message)`.
  - `deviceCard.tsx`: `Lamp({ on, bri, online, dim? })`, `LockBadge()` ("Settings locked", `lock` icon, variant `info`), `OnlineCard({ device, power, briDrag, onPower, onBriDrag, onBriCommit })`, `OfflineCard({ device, now, retrying, onRetry })`.
  - `HomeScreen`: `compose(withRouter, connect, withActions, withState("briDrag", "setBriDrag", {}), withState("retrying", "setRetrying", null), withState("now", ...), withHandlers, lifecycle)`.
    - On mount: `fetchDevices()`, and a 15 s interval of `fetchDevices()`, cleared on unmount.
    - When a device is first seen online and its `devicePage` state is `null`: `loadDeviceState(id)` once.
    - Header action, only when the list is not empty: a small "Add device" link (`plus` icon) to `/add`.
    - Heading "Devices"; with a list, "<online> of <total> online" (`tabular-nums`).
    - Loading (status not `ok` and no list): three skeleton cards (line 2547).
    - Error with no list: the card from `deviceScreen.tsx` ("Couldn't load your devices", the message, "Try again"). Move it into `src/components/devices/deviceCard.tsx` as `DevicesLoadError({ message, onRetry })` and use it in both screens.
    - Empty: `StrandMark` (`h-5 w-16`), "No devices yet", "Strand finds the WLED controllers on your network and lets you set them up and control them from one place.", and a large "Find devices" link (`search` icon) to `/add`.
    - List: `grid gap-3 md:grid-cols-2`, `OnlineCard` or `OfflineCard` per device.
  - `OnlineCard`: `Lamp`; the name is a `Link` to `/devices/<id>` whose `after:` overlay makes the whole card a link (`CARD_LINK`, line 2538); `LockBadge` when `pinLocked`; `StatusText` and the host in mono; the switch "Turn <name> off" / "Turn <name> on" (skeleton while `power` is null); the brightness row: `sun` icon, `Slider` labeled "<name> brightness", value `briDrag[id] ?? power.bri`, and "<pct>%". Dragging sets `briDrag[id]`; release clears it and calls `setBrightness`.
  - `OfflineCard`: dim lamp, muted name link, `LockBadge` when `pinLocked`, "Offline · last seen <relative>" (or "never"), a Retry button (`rotate-cw`, a spinner while `retrying === id`), and a `chevron-right` from `sm:`. Retry calls `retryDevice(id)`; when the device is online after it, `loadDeviceState(id)`.

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment jsdom`, the harness):
  - "lists the devices with their state and the online count": Backyard online (`on: true, bri: 128`) and Desk Lamp offline → "1 of 2 online"; Backyard's switch is checked and labeled "Turn Backyard off"; "50%"; Desk Lamp shows "Offline · last seen" and Retry; one `GET /api/devices/<backyard>/state`, none for Desk Lamp.
  - "shows the empty state": `[]` → "No devices yet", a "Find devices" link to `/add`, and no "Add device" link.
  - "shows a load error with Try again": `GET /api/devices` 500 → "Couldn't load your devices"; Try again sends a second `GET /api/devices`.
  - "turns a device off at once and rolls back on an error": click the switch with `PATCH state` answering 504 → the switch is unchecked before the reply, checked after, and the toast "Couldn't change the lights" shows.
  - "sends brightness on release and turns the lights on": `input` 200 on the slider → "78%" and no request; `change` → `PATCH /api/devices/<id>/state` with `{"bri":200,"on":true}`.
  - "retries an offline device": Retry with `GET info` 200 → toast "Desk Lamp is back online", a new `GET /api/devices`, then `GET state` for Desk Lamp.
  - "re-reads the list every 15 seconds" (fake timers): after 15 000 ms, two `GET /api/devices`; after unmount, no more.
  - "opens a device from its card": click the Backyard link → the device page heading "Backyard".
  - `themeMenu.test.tsx` "saves and applies the theme": pick "Light" → `localStorage["strand.theme"]` is `"light"` and `document.documentElement` has `data-theme="light"`; pick "System" → no `data-theme`.
- [ ] **Step 2: Run** `pnpm test src/screens/homeScreen.test.tsx src/components/themeMenu.test.tsx src/screens/deviceScreen.test.tsx`. Expected: the new tests FAIL; the device screen tests PASS through the harness.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/screens src/components src/store`. Run the app ("Running the app for screenshots"). Screenshot `/` at 375, 768 and 1440 px with Backyard, Front Roof ("Settings locked" badge) and Desk Lamp offline, and the empty state with a fresh `.tmp-data`. Check: one column below 768 px, two from `md:`; the whole card opens the device; the switch and slider do not open it; Tab reaches the link, switch and slider of each card with a focus ring; the theme menu opens with Enter and the arrow keys.
- [ ] **Step 5: Commit.**

```bash
git add src/lib/theme.ts src/components/themeMenu.tsx src/components/themeMenu.stories.tsx src/components/themeMenu.test.tsx src/components/devices/deviceCard.tsx src/components/devices/deviceCard.stories.tsx src/components/appHeader.tsx src/components/appHeader.stories.tsx src/components/ui/dropdownMenu.tsx src/components/ui/dropdownMenu.stories.tsx src/components/ui/badge.tsx src/screens/homeScreen.tsx src/screens/homeScreen.test.tsx src/screens/deviceScreen.tsx src/screens/deviceScreen.test.tsx src/store/slices/devicePage.ts src/entryClient.tsx test/screenHarness.tsx
git commit -m "feat(web): add the devices page and the theme menu"
```

### Task 5: Add device page

review: yes (form with validation, one add at a time)

Design lines: `resetAddPage` 2663-2667, `AddPage` 2669-2719, `ResultCard` 2721-2742, actions 2744-2777.

**Files:**
- Create: `src/screens/addScreen.tsx`, `src/components/devices/resultCard.tsx` (+ story)
- Modify: `src/router.tsx` (`{ path: "add", element: <AddScreen /> }`), `src/store/slices/devices.ts`
- Test: `src/screens/addScreen.test.tsx`

**Interfaces:**
- Consumes: `api.discover`, `api.probeHost`, `api.addDevice`; `fetchDevices`; `toast`; `archLabel` (Task 3); `Button`, `Badge` (`outline`, Task 4), `Skeleton`, `Icon`; `AppHeader`; `INPUT`, `LABEL`, `FORM_MESSAGE`, `CARD`.
- Produces:
  - `devices` slice: `discovery: { status: "idle" | "loading" | "ok" | "error"; list: DiscoveredDevice[]; error: ThunkError | null }`; thunks `discover()`, `probeHost(host: string)`, `addDevice(host: string)`. `discover.pending` clears the old list.
  - `ResultCard({ found, label, adding, onAdd })`: name (muted when `alreadyAdded`), an "Added" outline badge with `check` when `alreadyAdded`; the line "<ip> · WLED <ver> · <ledCount> LEDs · <arch label>" (IP in mono, `·` separators `aria-hidden`); when `name === "WLED"` and not added, `info` icon and "Still has its factory name. You can rename it after adding."; when not added, a small button (`plus` icon, a spinner when `adding === mac`, disabled while any add runs) with the visible `label` and `aria-label="<label> <name>"`.
  - `AddScreen`: `compose(withRouter, connect, withActions, withState("manual", "setManual", { host: "", busy: false, error: null, found: null }), withState("adding", "setAdding", null), withHandlers, lifecycle)`. Mount runs `discover()`, so each visit scans fresh (design `resetAddPage`).
    - Back link "Devices" (`arrow-left`) to `/`; heading "Add a device".
    - Section "On your network": live text "Looking for WLED controllers…" while scanning, else "<n> found" (`aria-live="polite"`); "Scan again" (outline, small, `rotate-cw` that spins `motion-safe:` while scanning, disabled while scanning) runs `discover()`.
    - Scanning: three skeleton cards (line 2696). None found, or a discovery error: `wifi-off`, "No devices found", "Discovery only finds controllers on the same network as the Strand server. If your device is on another network or VLAN, add it by address below." Else a list of `ResultCard` with label "Add".
    - Card "Add by address", "An IP address or hostname like wled-porch.local, for devices discovery can't see." A `<form noValidate>`: label "Hostname or IP"; mono input, placeholder "192.168.1.90", `autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck={false}`, `inputMode="url"`; a secondary submit button "Check", or a spinner and "Checking…" while busy; the error `<p id="manual-host-msg" role="alert">`. Typing clears the error.
    - Submit with an empty trimmed host → "Enter a hostname or IP address." and no request. Else `probeHost`; success shows `ResultCard` with label "Add this device"; failure shows the server message.
    - Add (either card): `addDevice(host)`; success → navigate `/`, `toast("success", "Added <name>", name === "WLED" ? "Give it a name in Settings › Device." : "")`, `fetchDevices()`. Failure → `toast("error", "Couldn't add that device", message)`, and the page stays.

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment jsdom`, the harness):
  - "scans when the page opens": `GET /api/discovery` held → "Looking for WLED controllers…" and three skeletons; released with Garage (not added) and Backyard (added) → "2 found"; Backyard has "Added" and no button; Garage has a button named "Add Garage".
  - "scans again": click "Scan again" → a second `GET /api/discovery`; the button is disabled until it answers.
  - "shows the empty state": `[]` → "No devices found" and the VLAN text.
  - "checks an empty address without a request": submit → "Enter a hostname or IP address." with `role="alert"`, the input has `aria-invalid="true"`, and no `POST /api/devices/probe`; typing clears the message.
  - "shows the server's message for an address with no device": probe answers `404 no_device` with its message → that message under the field.
  - "adds a probed device and goes home": probe `wled-778899.local:18085` answers `WLED` → "Still has its factory name. You can rename it after adding."; click "Add this device WLED" → `POST /api/devices` with `{"host":"wled-778899.local:18085"}`; the path is `/`; the toast "Added WLED" with "Give it a name in Settings › Device.".
  - "allows one add at a time": while `POST /api/devices` is held, every Add button is disabled.
  - "keeps the page when the add fails": `409 already_added` → toast "Couldn't add that device" with "Garage is already in your devices."; the path stays `/add`.
- [ ] **Step 2: Run** `pnpm test src/screens/addScreen.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/screens src/store`. Run the app. Screenshot `/add` at 375, 768 and 1440 px while scanning, with results (Garage and WLED not added, Backyard added), and with a probe error. Check: the input and Check stack below `sm:`; Enter submits; add WLED from the list and it appears on `/` with the toast.
- [ ] **Step 5: Commit.**

```bash
git add src/screens/addScreen.tsx src/screens/addScreen.test.tsx src/components/devices/resultCard.tsx src/components/devices/resultCard.stories.tsx src/router.tsx src/store/slices/devices.ts
git commit -m "feat(web): add the add device page with discovery and add by address"
```

### Task 6: Settings store, save flow and the PIN dialog

review: yes (PIN, retried save, cooldown)

Design lines: `saveSection`, `withPin`, `askPin` 2141-2190; "Settings locked" badge 2817-2822; `A.unlock` 2877-2883; PIN dialog 6074-6102; `A.closeModal` 6280-6287; `A.pinInput`, `A.pinSubmit` 6321-6351.

**Files:**
- Create: `src/store/slices/settings.ts`, `src/components/settings/pinDialog.tsx` (+ story)
- Modify: `src/store/index.ts`, `src/components/device/deviceHeader.tsx` (+ story), `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/pinDialog.test.tsx`

**Interfaces:**
- Consumes: `api.getConfig`, `api.patchConfig`, `api.getCapabilities`, `api.getPins`, `api.unlock`, `api.scanNetworks`; `fetchDevices`; `loadInfo`, `loadPending`, `rebootNow` (`devicePage`); `toast`; `SectionDraft`, `FormSection`, `draftFor`, `isDirty` (Task 3); `DialogShell`, `Button`, `Icon`, `Tooltip*`.
- Produces:
  - Types:

```ts
type Load<T> = { status: "idle" | "loading" | "ok" | "error"; data: T | null; error: ThunkError | null }
interface SettingsDevice { config: Load<WledConfig>; caps: Load<Capabilities>; pins: Load<PinInfo[]> }
interface SettingsForm { key: string; base: SectionDraft; draft: SectionDraft; saving: boolean } // key `${id}:${section}`
type SaveAfter = "none" | "reboot" | "reconnect"
interface SaveRequest { deviceId: string; section: FormSection; label: string; patch: ConfigPatch; after: SaveAfter; target?: string; oldIp?: string }
interface PinState { deviceId: string; pending: SaveRequest | null; busy: boolean; error: string | null; cooldownUntil: number }
interface Reconnect { deviceId: string; phase: "reconnecting" | "back" | "lost"; started: number; target: string; oldIp: string; ip: string; apName: string; seenDown: boolean }
interface SettingsState { byId: Record<string, SettingsDevice>; form: SettingsForm | null; pin: PinState | null; reconnect: Reconnect | null }
```

  - Thunks: `loadConfig(id)`, `loadCaps(id)`, `loadPins(id)`, `scanNetworks(id)` (createApiThunk). A config load keeps the old `data` while it runs.
  - Reducers: `formOpened({ key, base })` (sets `form` only when `form?.key !== key`), `draftChanged(draft: SectionDraft)`, `formDiscarded()` (draft = base), `formClosed()`, `reconnectDone()`.
  - `saveSection(req: SaveRequest, opts?: { retried?: boolean }): Thunk<Promise<WledConfig | null>>`:
    - Sets `form.saving`, sends `api.patchConfig(req.deviceId, req.patch)`.
    - `pin_required` and not `retried` → `pin = { deviceId, pending: req, busy: false, error: null, cooldownUntil: 0 }`, `saving` stays `true`, returns `null`.
    - Success → `config.data` = the reply (decision 2); when `form.key` is `${deviceId}:${section}`, `base` and `draft` = `draftFor(section, reply)`; `saving: false`; `fetchDevices()`, `loadInfo(id)`, `loadPending(id)`; `toast("success", "<label> saved")` when `after` is `"none"`; then `after === "reboot"` → `rebootNow(id)`; `after === "reconnect"` → `startReconnect` (Task 13 fills it; this task exports a stub that does nothing).
    - Other error (or a second `pin_required`) → `saving: false`, `toast("error", "Couldn't save <label>", "<message> Your changes are still here.")`, returns `null`.
  - `openPin(deviceId: string)`: `pin = { deviceId, pending: null, … }`.
  - `submitPin({ deviceId, pin }: { deviceId: string; pin: string }): Thunk<Promise<void>>`: no-op while `busy` or before `cooldownUntil`. Sends `api.unlock`. Success → `pin = null`, `fetchDevices()`; re-dispatch `loadCaps` and `loadPins` for the device when either failed with `pin_required` (decision 6); with `pending` → `saveSection(pending, { retried: true })`; without → `toast("success", "<name> unlocked for 15 minutes")`. `wrong_pin` → `error` "That PIN didn't work.", `cooldownUntil = Date.now() + 3000`. Other error → `error` = message.
  - `cancelPin()`: with `pending` → `form.saving = false` and `toast("info", "Not saved. The device's settings are still locked.", "Your changes are still here.")`; `pin = null`.
  - `selectSettings(state, id): SettingsDevice`, `selectFormDirty(state): boolean`.
  - `PinDialog({ name, busy, error, cooldownUntil, onSubmit(pin: string), onCancel })`: `withState("pin")`, `withState("now")` with a 1 s interval while `now < cooldownUntil`.
    - Title: a `lock` icon in a `h-10 w-10 rounded-full bg-muted` circle, then "Enter the settings PIN". Description: "<name> asks for its 4-digit PIN before settings can change."
    - One input over four slots (design line 6087): `id="pin-input"`, `inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength={4}`, `pattern="[0-9]*"`, `aria-label="PIN"`. Non-digits are dropped. Each filled slot shows "•". The slot with the caret has the ring. Slots get `border-danger` when there is an error.
    - Alert line: the error, plus " Try again in <secs> s." while cooling down. Note: "Unlocking applies to the whole device for 15 minutes, for anyone on your network."
    - Buttons: Cancel; Unlock (a spinner while busy). Unlock and the input are disabled until four digits, while busy, and while cooling down.
    - The fourth digit submits. Enter submits. When `error` becomes set, the input clears. When the cooldown ends, the input gets focus.
  - `DeviceHeader` gains `onUnlock: () => void`: when `device.pinLocked`, a badge-styled button (`badge("info")` plus `cursor-pointer`, `lock` icon) "Settings locked" after the name, with a `Tooltip` and `aria-describedby` "Enter the PIN to unlock settings for 15 minutes". It calls `openPin(id)`.
  - `DeviceScreen` renders `PinDialog` when `settings.pin?.deviceId === id`, with the device's name.

- [ ] **Step 1: Write the failing tests** (`pinDialog.test.tsx`, jsdom, the harness, Front Roof with `pinLocked: true`, on `/devices/<id>`):
  - "unlocks from the badge": click "Settings locked" → the dialog "Enter the settings PIN" with "Front Roof asks for its 4-digit PIN before settings can change."; type "1234" → one `POST /api/devices/<id>/unlock` with `{"pin":"1234"}`; the dialog closes; toast "Front Roof unlocked for 15 minutes"; a new `GET /api/devices`.
  - "submits once when the fourth digit and Enter come together": type "1234" and press Enter while the unlock is held → one unlock request (Review Focus 2).
  - "waits 3 seconds after a wrong PIN" (fake timers): `401 wrong_pin` → "That PIN didn't work. Try again in 3 s."; the input is empty and disabled; Unlock is disabled; after 3000 ms the input is enabled and has focus (Review Focus 2).
  - "runs the pending save after the unlock": on `/devices/<id>/settings/device`, `PATCH config` answers `401 pin_required` once → the dialog opens and the Save bar shows "Saving…"; type the PIN → exactly two `PATCH config` requests in total, toast "Device settings saved".
  - "cancels the pending save and keeps the draft": Cancel → toast "Not saved. The device's settings are still locked." with "Your changes are still here."; the Save bar shows Save again with the draft value.
  - "stops after a second pin_required": the retried `PATCH` answers `401 pin_required` → toast "Couldn't save Device settings" and no second dialog.
- [ ] **Step 2: Run** `pnpm test src/components/settings/pinDialog.test.tsx`. Expected: FAIL. (The tests that need the Device section pass after Task 8; write them now with `it.todo` names and turn them on in Task 8 Step 1.)
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components/settings src/screens src/store`. Run the app. On Front Roof: screenshot the badge and the PIN dialog at 375, 768 and 1440 px, also after a wrong PIN. Check: the badge's tooltip shows on hover and keyboard focus; the numeric keypad opens on a phone width (`inputmode`); focus returns to the badge on close.
- [ ] **Step 5: Commit.**

```bash
git add src/store/slices/settings.ts src/store/index.ts src/components/settings/pinDialog.tsx src/components/settings/pinDialog.stories.tsx src/components/settings/pinDialog.test.tsx src/components/device/deviceHeader.tsx src/components/device/deviceHeader.stories.tsx src/screens/deviceScreen.tsx
git commit -m "feat(web): add the settings store and the PIN dialog"
```

### Task 7: Settings shell, form parts, leave guard and Advanced

review: yes (route-driven loads, form lifetime, leave guard)

Design lines: shared pieces 2319-2421 (`Switch`, `Slider`, `Select`, `Field`, `SwitchRow`, `Consequence`, `Disclosure`, `SettingsCard`, `SectionHead`, `SaveBar`), `SignalBars` 2456, `ProgressBar` 2462, `SECTIONS` 2893, `SettingsView` 2927-2945, `SectionList` 2947-2973, `SectionView` 2975-2991, `OfflineSection` and `SectionSkeleton` 2993-3001, the stale-on-open rule 3003-3009, `AdvancedSection` 3164-3186, `navigate` leave rule 2105-2121, leave dialog 6065-6072, `A.leaveDiscard` 6291-6295, reboot dialog 6104-6111.

**Files:**
- Create: `src/components/settings/formParts.tsx`, `src/components/settings/settingsView.tsx`, `src/components/settings/advancedSection.tsx`, `src/components/settings/settingsDialogs.tsx` (this task: `LeaveDialog`), `src/components/device/rebootDialog.tsx`, stories for each
- Modify: `src/components/ui/progressBar.tsx` (+ story), `src/components/device/deviceBanners.tsx` (+ story), `src/screens/deviceScreen.tsx`, `src/screens/deviceScreen.test.tsx`
- Delete: `src/components/device/settingsPanel.tsx`, `src/components/device/settingsPanel.stories.tsx`
- Test: `src/components/settings/settingsView.test.tsx`

**Interfaces:**
- Consumes: Task 6's slice; `SECTIONS`, `sectionSummary`, `draftFor`, `rssiBars`, `rssiQuality` (Task 3); `loadInfo`, `rebootNow`; `wledSettingsUrl`; `Switch`, `Slider`, `Button`, `Badge`, `Skeleton`, `Icon`, `Tooltip*`, `DialogShell`.
- Produces:
  - `formParts.tsx`:
    - `Field({ id, label, trailing?, help?, error?, srLabel?, children })`: label, trailing badge, control, `<p id="<id>-desc">` help, `<p id="<id>-msg" role="alert">` error.
    - `SwitchRow({ id, label, description?, trailing?, control })`.
    - `Consequence({ kind: "reconnects" | "reboot" })`: badge `warning` + `refresh-cw` "Reconnects", tooltip "Saving a change here makes the device drop off Wi-Fi and reconnect right away."; badge `info` + `rotate-cw` "After reboot", tooltip "Saved now, but only takes effect the next time the device restarts." Focusable (`tabIndex={0}`).
    - `Disclosure({ open, onToggle, label, children })`: `chevron-down` that rotates, `aria-expanded`.
    - `SettingsCard({ title?, description?, action?, children })`, `SectionHead({ title, description })`.
    - `SaveBar({ dirty, saving, errorCount?, blocked?, saveLabel?, onSave, onDiscard })`: hidden when not dirty; sticky bottom card; "Unsaved changes"; message `blocked` or "Fix <n> field to save." / "Fix <n> fields to save." (`role="status"`, `text-danger`); "Discard" (ghost, disabled while saving); Save (`saveLabel`, default "Save"; a spinner and "Saving…" while saving; disabled while saving or with a message).
    - `NativeSelect({ id, value, options, onChange, mono?, invalid?, placeholder?, disabled?, describedBy?, className? })`: a native `<select>` with `SELECT_TRIGGER` (line 1900) and a `chevron-down`; `options` is `{ v, label, disabled? }[]` or `{ group, options }[]` (`<optgroup>`). A native select, not Radix: the design needs `<optgroup>`, disabled options with reasons in the label, and the phone's own picker.
    - `ToggleChip({ pressed, onClick, label?, children, className? })` (`TOGGLE_OUTLINE`, `aria-pressed`), `CheckRow({ id, label, checked, onChange })` (`role="checkbox"` button, `CHECKBOX`, line 1918).
    - `SignalBars({ rssi })`: `role="img"`, `aria-label="Signal <quality>"`, four bars.
  - `ProgressBar({ pct, indicator?, className?, label? })`: `PROGRESS` and `PROGRESS_INDICATOR` (lines 1931-1932); with `label`, `role="img"` and `aria-label`.
  - `RebootDialog({ name, open, onOpenChange, onReboot })`: "Reboot <name>?", "Lights will turn off for about 10 seconds while it restarts.", Cancel, Reboot. `DeviceBanners` and `SystemSection` (Task 9) open it through the screen's `rebootOpen`.
  - `AdvancedSection({ device })`: the old `SettingsPanel` content unchanged (D7), with `SectionHead("Advanced", …)`.
  - `SettingsView(props: SettingsViewProps)`, with `SettingsViewProps = { device: Device; online: boolean; wide: boolean; section: string | null; info: WledInfo | null; settings: SettingsDevice; form: SettingsForm | null; actions: SettingsActions; sections: Partial<Record<SectionId, ReactNode>> }`. Later tasks add their section to `sections`; a missing one renders nothing.
    - Unknown section: a card "There's no settings section called "<x>"." and a link "Back to settings" to `/devices/<id>/settings`.
    - Phone (`!wide`): no section → `SectionList`; a section → a back link "Settings" (`arrow-left`) and the section.
    - Wide: `grid grid-cols-[280px_minmax(0,1fr)] items-start gap-8`; the list is sticky at `top-[calc(env(safe-area-inset-top,0px)+72px)]`; the section is the route's, or "device".
  - `SectionList`: `<nav aria-label="Settings sections">`, one row per section: an icon box (primary tint on the active row), the title, the summary (`line-clamp-2`; a skeleton while `sectionSummary` is `null`), `chevron-right`. Offline (or rebooting) rows except Advanced are an `aria-disabled` `<div>` with "Unavailable while offline". The active row has `aria-current="page"` and `bg-accent`.
  - `SectionView` for a form section:
    - offline, no form → `OfflineSection`: `wifi-off`, "Settings are unavailable while the device is offline", "They'll load again as soon as it reconnects."
    - online, no form, config loading → `SectionSkeleton` (`aria-busy="true"`, `aria-label="Loading"`).
    - config error `device_offline` → `OfflineSection`; other error → `LoadErrorCard({ message, onRetry })`: `triangle-alert`, "Couldn't load the settings", the message, "Try again" (decision 7).
    - a form for this section → the section, inside a `<fieldset disabled>` while saving or offline. The form stays on screen when the device drops offline (Review Focus 3).
  - `DeviceScreen` changes:
    - `withState("wide")` from `matchMedia("(min-width: 900px)")`, kept up to date with a `change` listener.
    - `section` from `params["*"]` (its first path part, or `null`). Section routes: `/devices/:id/settings/device`, `/led-hardware`, `/network`, `/sync`, `/system`, `/advanced` (the `SECTIONS` ids, design line 2893). The existing `devices/:id/settings/*` route already matches them.
    - On entering a settings path or changing section: `loadConfig(id)` and, when online, `loadInfo(id)`; `formClosed()` when the path changes.
    - When the open form section's config is `ok` and `form?.key !== key`: `formOpened({ key, base: draftFor(section, config) })`. A later config re-read does not replace an open form (the reducer rule).
    - When the device comes back online with a settings path open: `loadConfig(id)`.
    - Leave guard (decision 8): `withState("leaveTo")`; an `onClickCapture` on the screen root finds the closest `a[href]` with a same-origin path that differs from the current path; when `selectFormDirty`, it calls `preventDefault()` and sets `leaveTo`. `guardedNavigate(to)` does the same for the tab keys. `LeaveDialog({ onKeep, onDiscard })`: "Leave without saving?", "Your changes in this section haven't been saved and will be lost.", no close button, "Keep editing" (outline), "Discard changes" (destructive). Discard → `formClosed()`, then navigate.
  - `deviceScreen.test.tsx`: the two tests that read the Advanced link at `/devices/<id>/settings` open `/devices/<id>/settings/advanced`.

- [ ] **Step 1: Write the failing tests** (`settingsView.test.tsx`, jsdom, the harness, `matchMedia` stubbed):
  - "shows the list alone on a phone, and a section with a back link": narrow, `/settings` → six rows with the titles from `SECTIONS` and Backyard's summaries; no section heading. `/settings/system` → a "Settings" link to `/devices/<id>/settings` and the heading "System".
  - "shows the list and the Device section side by side when wide": wide, `/settings` → the list and the heading "Device"; the Device row has `aria-current="page"`.
  - "names an unknown section": `/settings/wifi` → "There's no settings section called "wifi"." and "Back to settings".
  - "disables every section but Advanced while offline": offline device → five rows with "Unavailable while offline" and no link; Advanced is a link.
  - "loads the config when a section opens": `/settings/device` then `/settings/sync` → two `GET /api/devices/<id>/config`.
  - "shows a skeleton, then an error card with Try again": `GET config` held → `aria-label="Loading"`; then 502 with "Backyard runs a firmware version that this app does not support." → "Couldn't load the settings", that message, and Try again sends `GET config` again.
  - "keeps an unsaved draft when the device drops and comes back" (Review Focus 3): edit the Device name, then the device list says offline → the input is disabled and keeps the value; the list says online again → a new `GET config`, and the input still has the edited value. (Needs Task 8; write it as `it.todo` and turn it on in Task 8.)
  - "asks before leaving unsaved changes": edit the Device name, click the "Devices" back link → "Leave without saving?"; "Keep editing" keeps the path and the draft; again and "Discard changes" → the path is `/`. The same for the "Presets" tab and `ArrowLeft` on the tablist. (Needs Task 8; write it as `it.todo` and turn it on in Task 8.)
  - "opens the Advanced link": `/settings/advanced` → "Open WLED Advanced UI" with `href` `http://wled-backyard.local/settings`.
- [ ] **Step 2: Run** `pnpm test src/components/settings/settingsView.test.tsx src/screens/deviceScreen.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens src/store`. Run the app. Screenshot `/devices/<backyard>/settings` at 375, 768 and 1440 px (list only below 900 px; split at 1440), the Advanced section, and the list for Desk Lamp offline. Check: no overflow; Tab moves down the list with an inset focus ring; the list stays in view when the section scrolls at 1440 px.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/formParts.tsx src/components/settings/formParts.stories.tsx src/components/settings/settingsView.tsx src/components/settings/settingsView.stories.tsx src/components/settings/settingsView.test.tsx src/components/settings/advancedSection.tsx src/components/settings/advancedSection.stories.tsx src/components/settings/settingsDialogs.tsx src/components/settings/settingsDialogs.stories.tsx src/components/device/rebootDialog.tsx src/components/device/rebootDialog.stories.tsx src/components/device/deviceBanners.tsx src/components/device/deviceBanners.stories.tsx src/components/ui/progressBar.tsx src/components/ui/progressBar.stories.tsx src/screens/deviceScreen.tsx src/screens/deviceScreen.test.tsx
git rm src/components/device/settingsPanel.tsx src/components/device/settingsPanel.stories.tsx
git commit -m "feat(web): add the settings section list, form parts and leave guard"
```

### Task 8: Device section and Remove device

review: yes (form with validation, destructive remove)

Design lines: `DeviceSection` 3014-3057, `A.discard` 3059, `A.saveDevice` 3064-3072, `A.askRemove` 3073-3077, remove dialog 6113-6121, `A.confirmRemove` 6301-6315.

**Files:**
- Create: `src/components/settings/deviceSection.tsx` (+ story)
- Modify: `src/components/settings/settingsDialogs.tsx` (`RemoveDialog`), `src/store/slices/devices.ts` (`removeDevice`), `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/deviceSection.test.tsx`; turn on the `it.todo` tests of Tasks 6 and 7

**Interfaces:**
- Consumes: `DeviceDraft`, `devicePatch`, `deviceErrors` (Task 3); `saveSection`, `draftChanged`, `formDiscarded` (Task 6); `Field`, `SwitchRow`, `SettingsCard`, `SectionHead`, `SaveBar` (Task 7); `Slider`, `Switch`, `Button`; `briToPct`; `api.removeDevice`; `toast`.
- Produces:
  - `removeDevice(id: string)` thunk in `devices`.
  - `DeviceSection({ draft: DeviceDraft, dirty, saving, disabled, onChange(d: DeviceDraft), onSave, onDiscard, onRemove })`:
    - `SectionHead("Device", "What this controller is called and how it starts up.")`.
    - Card: field "Device name", input `maxLength={40}`, `autoComplete="off"`; help "Also the name other WLED devices, Home Assistant and other integrations see. <n>/32" (`<n>` is the trimmed length, `tabular-nums`); error from `deviceErrors`.
    - Card "When powered on", "What the lights do when the controller gets power or restarts.": `SwitchRow` "Turn lights on at boot"; "Boot brightness" with "<pct>% · <bri> of 255" and a `Slider` 1-255 labeled "Boot brightness".
    - `SaveBar` with the error count. Save → `saveSection({ section: "device", label: "Device settings", patch: devicePatch(draft), after: "none" })`.
    - A separator (`my-8`), then "Remove from this app", "Strand stops showing this device. Nothing on the device changes.", and a `destructive-outline` button "Remove device" (`trash-2`).
  - `RemoveDialog({ name, busy, onCancel, onRemove })`: "Remove <name> from Strand?"; description "Nothing on the device changes. Its lights, settings and presets stay as they are, and other apps can still control it. You can add it back any time from Add device. Its scenes and looks in Strand are deleted." (decision 10); no close button; Cancel; "Remove" (destructive, a spinner and disabled while busy).
  - Remove: `removeDevice(id)`; success → close, navigate `/` past the leave guard, `toast("success", "Removed <name> from Strand")`, `fetchDevices()`; failure → busy off, the dialog stays, `toast("error", "Couldn't remove <name>", message)`.

- [ ] **Step 1: Write the failing tests** (jsdom, the harness, `/devices/<id>/settings/device`):
  - "saves a new name and boot settings": type "Patio" → the help ends "5/32"; the Save bar shows "Unsaved changes"; Save → `PATCH /api/devices/<id>/config` with `{"id":{"name":"Patio"},"def":{"on":true,"bri":128}}`; toast "Device settings saved"; the Save bar is gone.
  - "blocks a save with a bad name": clear the name → "Give the device a name." with `role="alert"`, "Fix 1 field to save.", Save disabled; 33 characters → "Keep it to 32 characters (33 now)."
  - "shows the boot brightness": the slider at 128 → "50% · 128 of 255"; turning "Turn lights on at boot" off makes the form dirty.
  - "keeps the draft when the save fails": `PATCH` 504 → toast "Couldn't save Device settings" with "Backyard isn't responding. Your changes are still here."; the input keeps "Patio".
  - "discards the draft": Discard → the input is "Backyard" and the Save bar is gone.
  - "removes the device and goes home": "Remove device" → the dialog title "Remove Backyard from Strand?" and its description; Cancel sends nothing; Remove → `DELETE /api/devices/<id>`; the path is `/`; toast "Removed Backyard from Strand"; no "Leave without saving?" even with a dirty draft.
  - "keeps the dialog when the remove fails": `DELETE` 500 → toast "Couldn't remove Backyard"; the dialog stays and Remove is enabled.
- [ ] **Step 2: Run** `pnpm test src/components/settings`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the section to `SettingsView`'s `sections`.
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens src/store`. Run the app. Screenshot the Device section at 375, 768 and 1440 px, clean and with an error and the Save bar. Rename Backyard and check `curl -s 127.0.0.1:18081/json/cfg` has the new `id.name` and the Devices page shows it. On Front Roof, save and check the PIN dialog appears and the save completes after `1234`.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/deviceSection.tsx src/components/settings/deviceSection.stories.tsx src/components/settings/deviceSection.test.tsx src/components/settings/settingsDialogs.tsx src/components/settings/pinDialog.test.tsx src/components/settings/settingsView.test.tsx src/store/slices/devices.ts src/screens/deviceScreen.tsx
git commit -m "feat(web): add the device settings section and remove device"
```

### Task 9: System section and the copy fallback

review: no

Design lines: `systemRows` 3084-3097, `SystemSection` 3099-3139, `copyText` 3141-3150, `A.copy` and `A.copyDiag` 3151-3162, copy dialog 6203-6208, live uptime 6414-6418.

**Files:**
- Create: `src/components/settings/systemSection.tsx` (+ story)
- Modify: `src/components/settings/settingsDialogs.tsx` (`CopyDialog`), `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/systemSection.test.tsx`

**Interfaces:**
- Consumes: `systemRows`, `diagnosticsText` (Task 3); `loadInfo`, `rebootNow`; the screen's `rebootOpen`; `ProgressBar`, `SectionHead`, `OfflineSection` (Task 7); `toast`; `Button`, `Skeleton`, `Icon`.
- Produces:
  - `SystemSection({ device, online, rebooting, info, infoAt, onRefresh, onReboot, onCopy })` with `withState("now")` and a 1 s interval (the uptime ticks) and a 10 s interval that calls `onRefresh` (`loadInfo(id)`) while online. `infoAt` is the `fetchedAt` of the last info (store it in `devicePage` entries as `infoAt` from the fulfilled meta).
    - `SectionHead("System", "What this controller is running, refreshed every 10 seconds.")`.
    - Rebooting: a status card (`role="status"`, `aria-live="polite"`) with a spinner, "Rebooting…", "Waiting for <name> to answer again. This takes about 10 seconds."
    - Offline and no info: `OfflineSection`.
    - Else a `<dl>` card of the ten rows (uptime = `info.uptime + floor((now − infoAt) / 1000)`), or ten skeleton rows while info is null. "IP address" is mono with a ghost icon button `aria-label="Copy IP address"` (`copy`). "MAC address" is mono. "Storage" has a `ProgressBar` labeled "Storage used" (`h-1.5 w-28`).
    - Buttons: "Reboot device" (`power`, outline, disabled when offline) opens `RebootDialog`; "Copy diagnostics" (`clipboard-copy`, outline, disabled without info).
  - `onCopy(text, what)`: `navigator.clipboard.writeText(text)` inside the click handler; success → `toast("success", "<what> copied")`; failure or no clipboard → `CopyDialog({ text, onClose })`: "Copy this text", "Your browser blocked copying. Select the text and copy it with your keyboard, or long-press on a phone.", a read-only mono `<textarea aria-label="Text to copy">` with `rows = min(12, lines + 1)`.

- [ ] **Step 1: Write the failing tests** (jsdom, the harness, Backyard's seed info):
  - "shows the device's system facts": `/settings/system` → "0.16.0 (build 2510180)", "a4:cf:12:34:56:78", "4 days, 12 hours", "-52 dBm · Good".
  - "ticks the uptime and refreshes every 10 seconds" (fake timers, info `uptime: 59`): "59 seconds"; after 1000 ms, "1 minute, 0 seconds"; after 10 000 ms, one more `GET /api/devices/<id>/info`; after leaving the section, no more.
  - "copies the IP address": clipboard stub resolves → `writeText("192.168.1.42")` and toast "IP address copied".
  - "falls back to a text box when copying is blocked": clipboard rejects on "Copy diagnostics" → the dialog "Copy this text"; the textarea starts with "Backyard (Strand diagnostics, ".
  - "reboots from System": "Reboot device" → "Reboot Backyard?"; Reboot → `POST /api/devices/<id>/reboot`; the section shows "Rebooting…" and "Waiting for Backyard to answer again. This takes about 10 seconds."
- [ ] **Step 2: Run** `pnpm test src/components/settings/systemSection.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens src/store`. Run the app. Screenshot System at 375, 768 and 1440 px (rows stack below `sm:`), and while rebooting Backyard. Check the uptime ticks each second.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/systemSection.tsx src/components/settings/systemSection.stories.tsx src/components/settings/systemSection.test.tsx src/components/settings/settingsDialogs.tsx src/store/slices/devicePage.ts src/screens/deviceScreen.tsx
git commit -m "feat(web): add the system settings section"
```

### Task 10: LED Hardware section: stats, output list, power limiter and save

review: yes (capabilities with the PIN, blocked save, confirm diff)

Design lines: `ledErrors`, `ledTotals` 3196-3227, `LedSection` 3231-3368, `A.toggleLimiter` 3588-3598, `A.ampsInput` 3599-3603, `A.useRecommended` 3604, `A.discardLed` 3605-3611, `A.saveLed` 3612-3619, `doSaveLed` 3620-3631, confirm dialog 6123-6133, `A.confirmLedSave` 6316.

**Files:**
- Create: `src/components/settings/ledSection.tsx` (+ story)
- Modify: `src/components/settings/settingsDialogs.tsx` (`ConfirmLedDialog`), `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/ledSection.test.tsx`

**Interfaces:**
- Consumes: `LedDraft`, `fromLedDraft`, `ledErrors`, `ledTotals`, `recommendedSupply`, `ampsText`, `outputsChanged`, `diffLines`, `kindOf`, `isDigital`, `COLOR_ORDERS`, `formatAmps` (Task 3); `pinLabel`, `rangeLabel`; `loadCaps`, `loadPins`, `openPin`, `saveSection` (Task 6); form parts and `ProgressBar` (Task 7); `Badge`, `Button`, `Switch`, `Slider`.
- Produces:
  - Loads: opening the section dispatches `loadCaps(id)` and `loadPins(id)` once per open, and `loadInfo(id)`.
  - Load states: offline → `OfflineSection`; loading → `SectionSkeleton`; `pin_required` → a card with `lock`, "LED Hardware is locked", "<name> asks for its settings PIN before Strand can read its LED hardware.", and "Enter PIN" → `openPin(id)` (decision 6); other error → `LoadErrorCard`.
  - `LedSection({ device, draft: LedDraft, base config, caps, pins, info, saving, disabled, wide, editor(i): ReactNode, actions })`, with `withState("amps")` (from `ampsText(draft.maxpwr)`), `withState("lastLimit")` (the saved `maxpwr`), `withState("open", {})` (open outputs by key):
    - `SectionHead("LED Hardware", "The strips and lights wired to this controller, and how much current they may draw.")`.
    - Stats card (`grid-cols-2 sm:grid-cols-4`): "LEDs" `<n>` (danger with the total error), "of <maxLeds> max"; "Outputs" `<n>`, "<digital> of <maxDigitalOutputs> digital"; "Current": with the limiter off or no saved limit, "Not measured" and "Turn on the limiter to estimate", else "<pwr> A now" (`…` without info) and "of <formatAmps(saved)> limit"; "LED memory" "<pct>%", a `ProgressBar` labeled "LED memory <pct>% used" (neutral below 60, `bg-warning` 60-90, `bg-danger` above 90), "<kB> of <total> kB".
    - Alert under the stats when memory is over 100 % or the total is too high: `triangle-alert` and the total error, or "These outputs need more memory than this chip has. Use fewer LEDs or a type with fewer color channels."
    - "Outputs" heading and "Add output" (outline, small, `plus`; `reason` "This chip handles up to <maxLeds> LEDs in total." when the total is at the limit). Task 11 wires Add.
    - One card per output: a full-width header button with `aria-expanded`: number box, type name, "Needs attention" danger badge when it has an error, `pinLabel` (mono) with a `triangle-alert` when a pin has the boot or strapping bit, `rangeLabel`, the color order for digital types, "Reversed" with `arrow-left-right`. Wide: toggles `open[key]` and renders `editor(i)` under a border; phone: `editor(i)` opens in the sheet (Task 11).
    - Card "Power limiter", "Dims the whole device automatically so it never draws more than your power supply can give.": `SwitchRow` "Limit current" (off → `maxpwr` 0, remembers `lastLimit`; on → `lastLimit`, else the typical supply in mA, else 5000). With the limiter on: field "Power supply" (`inputMode="decimal"`, an "A" suffix, `max-w-[12rem]`), its error, the warning "Make sure your wiring and power supply can handle this." above 7200 mA; a box "Recommended supply: <typicalA> A", "Enough for typical effects. Full white on every LED needs about <fullWhiteA> A.", and "Use <typicalA> A" (secondary, disabled when equal). `Disclosure` "Advanced": "Brightness factor" "<n>%", a `Slider` labeled "Brightness factor", "Scales every brightness value on this device. 100% leaves them as set."
    - Typing in Power supply: `^\s*\d*([.,]\d*)?\s*$` and a number → `maxpwr = round(a × 1000)`, else `NaN` (the error shows).
    - `SaveBar` with `blocked` "Too much LED memory: reduce the LED count to save." when memory is over 100 %.
    - Save: `outputsChanged` → `ConfirmLedDialog({ lines, onKeep, onSave })`: "Save LED hardware?", "Saving re-creates the LED outputs. Segments may be adjusted to fit.", the lines in a muted box, "No reboot needed. The lights may blink once.", "Keep editing" / "Save outputs". Else save at once. Patch: `{ hw: { led: outputsChanged ? fromLedDraft(d) : { maxpwr } }, light: { "scale-bri": scaleBri } }` (decision 5); label "LED hardware". After a save, every output collapses.
    - Discard: draft = base, `amps` from base, outputs collapse.

- [ ] **Step 1: Write the failing tests** (jsdom, the harness; `/capabilities` answers `ESP32_CAPS`, `/pins` answers `{ pins: ESP32_PINS }` from Task 3; Backyard config; info `leds.pwr` 1234):
  - "shows the stats and outputs": "300", "of 16,384 max", "2 of 16 digital", "1.2 A now", "of 5.0 A limit", "5%", two output headers "WS281x RGB": "GPIO 16", "LEDs 0–149", "GRB"; and "GPIO 17", "LEDs 150–299", "GRB", "Reversed"; output 1 header shows no warning icon.
  - "saves a new current limit without the outputs": type "8" in Power supply → the warning "Make sure your wiring and power supply can handle this."; Save (no dialog) → `PATCH config` body `{"hw":{"led":{"maxpwr":8000}},"light":{"scale-bri":100}}`; toast "LED hardware saved".
  - "checks the power supply value": "0.1" → "Enter 0.25 to 65 A." and Save disabled; "abc" → the same error.
  - "turns the limiter off and back on": off → no Power supply field and "Not measured"; on → "5".
  - "uses the recommended supply": "Recommended supply: 6 A", "Full white on every LED needs about 17 A."; "Use 6 A" → the input is "6".
  - "asks for the PIN to read a locked device": `/capabilities` answers `401 pin_required` → "LED Hardware is locked" and "Front Roof asks for its settings PIN before Strand can read its LED hardware."; "Enter PIN" and a good PIN → a second `GET capabilities` and the stats show.
  - "shows an error card with Try again": `/capabilities` 502 → "Couldn't load the settings"; Try again → a second request.
- [ ] **Step 2: Run** `pnpm test src/components/settings/ledSection.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens src/store`. Run the app. Screenshot LED Hardware for Backyard at 375, 768 and 1440 px (stats 2 × 2 below `sm:`), and Front Roof's locked card. Set a 4 A limit and check `curl -s 127.0.0.1:18081/json/cfg` has `hw.led.maxpwr` 4000 and unchanged `ins`.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/ledSection.tsx src/components/settings/ledSection.stories.tsx src/components/settings/ledSection.test.tsx src/components/settings/settingsDialogs.tsx src/screens/deviceScreen.tsx
git commit -m "feat(web): add the LED hardware section with the power limiter"
```

### Task 11: LED output editor and the output sheet

review: yes (pin allocation, type changes, validation)

Design lines: `OutputEditor` 3370-3520, `setOuts`, `setOut` 3522-3527, `A.toggleOutput` 3528-3533, output actions 3534-3587, output sheet 6187-6201.

**Files:**
- Create: `src/components/settings/outputEditor.tsx` (+ story)
- Modify: `src/components/settings/ledSection.tsx`
- Test: `src/components/settings/outputEditor.test.tsx`

**Interfaces:**
- Consumes: `pinSlots`, `pinOptions`, `typeReason`, `TYPE_GROUPS`, `changeType`, `newOutput`, `autoStarts`, `isDigital`, `kindOf`, `LEDMA_PRESETS`, `COLOR_ORDERS`, `BOOT_WARNING`, `ledErrors`, `ledTotals`, `diffLines` (Task 3); `Field`, `SwitchRow`, `Disclosure`, `NativeSelect` (Task 7); `Sheet*`; `Switch`, `Button`, `Tooltip*`.
- Produces:
  - `OutputEditor({ i, draft: LedDraft, caps, pins, errors, totals, disabled, onChange(outs: OutputDraft[]), skipOpen, onSkipToggle })`. Every change goes through `autoStarts`. IDs are `out<i>-<field>`.
    - "LED type": `NativeSelect` with the groups of `TYPE_GROUPS` that have types; each option label is the type name plus `typeReason` (" (set up in WLED Advanced UI)", " (chip has <n> digital outputs)", " (not enough PWM channels left)"), disabled when it has a reason. Change → `changeType`.
    - One pin picker per `pinSlots` entry (`sm:grid-cols-2` when more than one): label "Data pin", "Relay pin", or the slot name; mono `NativeSelect` with placeholder "Choose a pin"; option label "GPIO <p>", plus " · <note>" or " · <warn> pin ⚠"; disabled options from `pinOptions`. A chosen boot or strapping pin shows a focusable chip "Boot pin" / "Strapping pin" (`triangle-alert`, warning) with `BOOT_WARNING` as tooltip and description.
    - Digital only: "LED count" (`inputMode="numeric"`, `max-w-[10rem]`), help "<total> of <maxLeds> LEDs on this device".
    - `SwitchRow` "Custom start": description "Set where this output begins in the LED index." when on, else "Starts at LED <prevEnd>, right after Output <i>." (or "Starts at LED 0." for the first). On: a "Start LED" field with an sr-only label.
    - Digital only: "Color order" (`max-w-[12rem]`, `COLOR_ORDERS`; keeps the high bits of `order`), help "Not sure? Set to RGB and light it red; if it shows green, pick GRB."
    - `SwitchRow` "Reversed", "Run effects from the far end of the strip."
    - Digital and the limiter on: "Power per LED": the `LEDMA_PRESETS` labels and "Custom"; Custom shows an input `aria-label="Custom milliamps per LED"` with an "mA" suffix (switching to Custom keeps `ledma`, or 12 for 255); help "Used to estimate current. Check your strip's datasheet for full-white draw."
    - `Disclosure` "Advanced": "Skip first LEDs", help "Leaves the first LEDs dark, for example ones hidden inside an enclosure."
    - Footer: "Remove output" (`destructive-ghost`, `trash-2`) when there are two or more outputs, else "A device needs at least one output."
  - `LedSection` changes: wide → the editor inline under the open header; phone → a `Sheet` with title "Output <n>", "Changes apply when you save the section.", the editor in a scroll area inside a `<fieldset disabled>` while saving, and a full-width "Done". Removing the output closes the sheet. "Add output" → `newOutput` with key `n<Date.now()>`, then opens it (inline or sheet).

- [ ] **Step 1: Write the failing tests** (jsdom, the harness, Task 10's fixtures, wide unless stated):
  - "changes the LED count and confirms the diff": open output 1, set "LED count" to 100 → output 2's start reads "LEDs 100–249"; Save → the dialog "Save LED hardware?" lists "Output 1: 150 → 100 LEDs"; "Keep editing" sends nothing; Save again and "Save outputs" → `PATCH config` with `hw.led.ins[0].len` 100 and `ins[1].start` 100.
  - "checks the output fields": LED count "" → "Enter how many LEDs are on this output."; 2049 → "One output can drive up to 2,048 LEDs."; the header shows "Needs attention"; Skip "300" (open Advanced) → "Enter 0 to 255."; Custom start on and Start LED "-1" → "Enter a whole number, 0 or more."
  - "lists the pins with their owners": the Data pin options include "GPIO 0 · in use by Button" (disabled) and "GPIO 17 · used by Output 2" (disabled); choosing GPIO 2 shows "Strapping pin" with the description "May stop the board from booting if the strip pulls this pin."
  - "switches to a PWM type with free pins": type "PWM RGB" → three pickers "Red", "Green", "Blue", each with a pin; "LED count" is gone.
  - "adds and removes an output": "Add output" → a third header "WS281x RGB" with "GPIO 1" open; "Remove output" → two headers; with one output left, "A device needs at least one output."
  - "edits an output in a sheet on a phone": narrow → click output 1 → a dialog "Output 1" with "Changes apply when you save the section."; Done closes it and the Save bar shows.
- [ ] **Step 2: Run** `pnpm test src/components/settings/outputEditor.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens`. Run the app. Screenshot an open output inline at 1440 px, and the sheet at 375 and 768 px. Change Backyard's output 1 to 100 LEDs and check `curl -s 127.0.0.1:18081/json/cfg` and the Lights tab's strand length.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/outputEditor.tsx src/components/settings/outputEditor.stories.tsx src/components/settings/outputEditor.test.tsx src/components/settings/ledSection.tsx
git commit -m "feat(web): add the LED output editor"
```

### Task 12: Network section form and the scan dialog

review: yes (form with validation, saved-network limits)

Design lines: `AP_BEHAVIORS` 3637-3642, `NetworkSection` 3722-3836, `NetEntry` 3838-3894, `SavedPassword` 3896-3916, field actions 3955-4011, scan 4013-4046, scan dialog 6154-6185.

**Files:**
- Create: `src/components/settings/networkSection.tsx` (with `NetEntry` and `SavedPassword`, + story)
- Modify: `src/components/settings/settingsDialogs.tsx` (`ScanDialog`), `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/networkSection.test.tsx`

**Interfaces:**
- Consumes: `NetDraft`, `NetEntryDraft`, `netErrors`, `netClassify`, `newNetEntry`, `isSavedEntry`, `staticGuess`, `AP_BEHAVIORS`, `formatRssi` (Task 3); `scanNetworks` (Task 6); form parts, `SignalBars`, `ProgressBar` (Task 7); `Badge`, `Button`, `Switch`, `Skeleton`.
- Produces:
  - `NetworkSection({ device, draft: NetDraft, base: NetDraft, info, saving, disabled, onChange, onSave, onDiscard, onScan })`, with `withState("shown", {})` (shown passwords), `withState("apAdvanced", false)`, `withState("scan", null)` (`{ i, nets: WifiNetwork[] | null, error: string | null }`):
    - `SectionHead("Network", "How this controller joins your Wi-Fi, and the backup network it creates when it can't.")`.
    - Card "Current connection" (with a warning badge `radio-tower` "Access point active" when `info.wifi.ap`): "IP address" (mono), "Network" (`ssid` or "—"), "Signal" (`SignalBars`, `formatRssi`, a `ProgressBar` labeled "Signal strength <n>%"), "Band" ("2.4 GHz · channel <n>", from `band.replace("GHz", " GHz")`); four skeletons without info.
    - Card "Wi-Fi networks", "Up to three. The device joins the strongest one it can hear.", action "Add" (outline, small, `plus`; `reason` "This device keeps up to three Wi-Fi networks." at three) → `newNetEntry`.
    - `NetEntry`, a bordered `<fieldset>`: "Network" or "Network <n>"; "Remove" (`destructive-ghost`, `trash-2`) only when there are two or more entries and the entry is not saved (D1). Field "Network name" with `Consequence("reconnects")`, input (`autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck={false}`) and an outline "Scan" button (`search`, text from `sm:`, `aria-label="Scan for networks"`). Typing a name sets `secured: null`. `SavedPassword` (below). "IP address" with `Consequence("reboot")`: a `role="group"` of two `ToggleChip`s "Automatic (DHCP)" and "Static"; Static with no address fills `staticGuess(info?.ip ?? device.lastIp)`; static fields "Address" (placeholder "192.168.1.50"), "Gateway" ("192.168.1.1"), "Subnet mask" ("255.255.255.0"), mono, `inputMode="decimal"`, `sm:grid-cols-3`.
    - `SavedPassword({ id, pskl, psk, error, hint, shown, onChange, onShow })`, label "Password" with `Consequence("reconnects")`. `psk === null`: a dashed box with `circle-check` "Password saved" (`pskl > 0`) or "No password (open)", and a link button "Change" or "Set password" that sets `psk` to `""` and focuses the input. Else a password input (`autoComplete="new-password"`) with an eye button "Show password" / "Hide password", the hint, and "Keep saved password" when `pskl > 0` (sets `psk` back to `null`). Client hints: "This is an open network; no password needed." when `secured === false`, else "Leave empty for an open network.".
    - Card "Hostname", "The name the device answers to on your network.": field "Hostname" with `Consequence("reboot")`, mono input with a ".local" addon; help "Reachable at http://<name>.local" (lower case, mono); empty → the warning "Empty turns off mDNS. Strand may take longer to find this device after its IP address changes."
    - Card "Access point", "The network this device creates when it can't join yours, so you can still reach it.": "Name" with `Consequence("reconnects")`; `SavedPassword` with hint "Leave empty for an open access point."; "Channel" with `Consequence("reconnects")` (`NativeSelect` "Channel 1" … "Channel 13"); "Open access point" (`AP_BEHAVIORS`, plus "Never" when `behav` is 3; disabled when 3). `Disclosure` "Advanced": `SwitchRow` "Never open the access point" with the danger description "If Wi-Fi fails, you won't be able to reach this device at all until you reflash it over USB." (on → `behav` 3, off → 0); `SwitchRow` "Hide the access point name", "It won't show up in Wi-Fi lists; you'd type its name to join."
    - `SaveBar` with the error count and `saveLabel` "Save & reconnect…" when `netClassify(base, draft).reconnect`. Task 13 wires Save.
  - `ScanDialog({ nets, error, onRescan, onPick, onClose })`: "Choose a network", "Networks this device can hear right now."; live text "<n> networks", or "Scanning… this takes a few seconds."; ghost "Scan again" (`rotate-cw`, spins and disabled while scanning); the error in `text-danger`; four skeleton rows while scanning; one button per network sorted by `rssi` descending: `SignalBars`, the SSID, "Channel <c> · <rssi> dBm" or, for channel > 14, "5 GHz · not supported by this chip" (disabled); a `lock` with `aria-label="Secured"` when `enc > 0`, else "Open". Footer: "Hidden network? Close this and type its name."
  - Pick: sets the entry's `ssid`, `secured: enc > 0`, `psk` `""` for an open network, `""` for a new secured name, else unchanged; a secured new name focuses the password input.

- [ ] **Step 1: Write the failing tests** (jsdom, the harness, Backyard config and info):
  - "shows the current connection": "192.168.1.42", "HomeNet", "-52 dBm · Good", "2.4 GHz · channel 6".
  - "adds a network that can be removed, and keeps a saved one": Add → "Network 2" with a "Remove" button; "Network 1" has none (Review Focus 4); Save label "Save & reconnect…".
  - "blocks clearing a saved password": "Change" on Network 1, leave it empty → "Enter a new password, or keep the saved one." and "Fix 1 field to save."; "Keep saved password" → "Password saved" and no error (Review Focus 4).
  - "checks names, passwords and static addresses": empty name → "Enter the network name."; psk "abc" → "Wi-Fi passwords are 8 to 63 characters."; Static → the address is "192.168.1.42", the gateway "192.168.1.1"; gateway "10.0.0.1" → "The gateway must be on the same subnet as the address."
  - "checks the hostname and the access point": hostname "wled_x" → "Use letters, digits and hyphens only."; "" → "Empty turns off mDNS. Strand may take longer to find this device after its IP address changes."; AP name "" → "The access point needs a name."; "Never open the access point" on → the "Open access point" select is disabled and reads "Never".
  - "scans and picks a network": "Scan for networks" with `POST networks/scan` held → "Scanning… this takes a few seconds."; released with the design's `AIRWAVES` → "5 networks"; "Neighbor5G" is disabled with "5 GHz · not supported by this chip"; pick "HomeNet-IoT" on a new entry → the name is "HomeNet-IoT" and the password input has focus. A scan error → its message and "Scan again".
- [ ] **Step 2: Run** `pnpm test src/components/settings/networkSection.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens`. Run the app. Screenshot Network at 375, 768 and 1440 px with two entries, one static, and the scan dialog. Check the DHCP/Static toggles wrap into two columns below `sm:` without overflow, and every `Consequence` badge shows its text on keyboard focus.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/networkSection.tsx src/components/settings/networkSection.stories.tsx src/components/settings/networkSection.test.tsx src/components/settings/settingsDialogs.tsx src/screens/deviceScreen.tsx
git commit -m "feat(web): add the network settings form and the Wi-Fi scan"
```

### Task 13: Network save flows and the reconnect view

review: yes (reconnect flow, reboot after save)

Design lines: `ReconnectView` 3918-3953, `A.saveNetwork` 4027-4034, `doSaveNetwork` 4035-4046, `doReconnect` 4047-4059, `pollReconnect` 4061-4086, `A.reconnectDone` and `A.keepWaiting` 4088-4096, confirm dialogs 6135-6152, actions 6317-6319, `SectionView` reconnect branch 2978.

**Files:**
- Create: `src/components/settings/reconnectView.tsx` (+ story)
- Modify: `src/store/slices/settings.ts` (`startReconnect`, `keepWaiting`), `src/components/settings/settingsDialogs.tsx` (`ConfirmReconnectDialog`, `ConfirmRebootSaveDialog`), `src/components/settings/networkSection.tsx`, `src/components/settings/settingsView.tsx`, `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/reconnectView.test.tsx`

**Interfaces:**
- Consumes: `netClassify`, `netPatch`, `reconnectTarget`, `elapsed` (Task 3); `saveSection`, `reconnectDone` (Task 6); `rebootNow`; `api.getInfo`; `fetchDevices`; `ProgressBar`.
- Produces:
  - Network Save:
    - `reconnect` → `ConfirmReconnectDialog({ apName: base.ap.ssid, onCancel, onSave })`: "Save and reconnect?", "Changing Wi-Fi settings may disconnect this device. If the new settings are wrong, the device opens its own access point (<apName>) so you can fix it.", no close button, Cancel, "Save & reconnect" (D3: no reboot line). Save → `saveSection({ section: "network", label: "Network settings", patch: netPatch(d), after: "reconnect", target: reconnectTarget(base, d), oldIp: info?.ip ?? "" })`.
    - only `reboot` → `ConfirmRebootSaveDialog({ onCancel, onSave, onSaveAndReboot })`: "These changes apply after a reboot", "Save now and reboot later, or reboot right away. Lights turn off for about 10 seconds while it restarts.", no close button, Cancel, "Save" (secondary) → `after: "none"`, "Save & reboot" → `after: "reboot"`.
    - neither → `after: "none"`.
  - `startReconnect({ deviceId, target, oldIp, apName }): Thunk<void>`: `reconnect = { phase: "reconnecting", started: Date.now(), … }`, then a poll every 2000 ms (first at 2000 ms) with `api.getInfo`:
    - more than 45 000 ms since `started` → `phase: "lost"`;
    - an answer with `seenDown`, or more than 6000 ms, or `info.uptime <= ceil((now − started) / 1000)` (decision 4) → `phase: "back"`, `ip = info.ip`, `fetchDevices()`, `loadInfo`, `loadPending`, `loadConfig`;
    - an error → `seenDown = true`.
    - The poll stops when `reconnect` is not the same object any more (Done, Keep waiting, another device).
  - `keepWaiting()`: `phase: "reconnecting"`, `started: Date.now()`, a new poll.
  - `ReconnectView({ device, reconnect, now, onDone, onKeepWaiting })` (in place of the Network section while `reconnect.deviceId === id`; a 1 s tick while reconnecting):
    - reconnecting: `role="status"`, `aria-live="polite"`, a spinner, "Reconnecting to <target>…", "<name> is restarting its Wi-Fi. This usually takes under 30 seconds.", the mono timer `elapsed(secs)`, a `ProgressBar` of `secs / 45`.
    - back: `circle-check`, "Back online at <ip>" (IP mono), then "Its IP address changed from <oldIp>. Strand found it again by its MAC address, so nothing else needs updating." when the IP changed, else "<name> is connected with the new settings."; "Done".
    - lost: `wifi-off` (danger), "<name> hasn't come back.", "It's still listed in Strand as offline. It may not have been able to join <target>."; a numbered list: "Wait a minute. Some routers are slow to hand out an address.", "Check the network name and password you entered.", "Join the device's access point "<apName>" from your phone or laptop, then open http://4.3.2.1 to fix its Wi-Fi settings." (`http://4.3.2.1` mono); "Keep waiting" and "Back to settings" (outline). "Done" and "Back to settings" call `reconnectDone()`.

- [ ] **Step 1: Write the failing tests** (jsdom, the harness, fake timers for the poll):
  - "saves a hostname change and reboots": hostname "porch" → Save → "These changes apply after a reboot"; "Save & reboot" → `PATCH config` with `id.mdns` "porch", then `POST /api/devices/<id>/reboot`; no "Network settings saved" toast.
  - "saves a hostname change for later": the same with "Save" → toast "Network settings saved" and no reboot request; with the stub answering `pending-reboot` with `["hostname"]` after the `PATCH`, the banner "The new hostname takes effect after a reboot." shows.
  - "saves a new network and reconnects": add "HomeNet-IoT" with password "secret-pass" → Save "Save & reconnect…" → "Save and reconnect?" with "(WLED-AP)" and no reboot line; confirm → one `PATCH config`; "Reconnecting to HomeNet-IoT…" and "0:00"; `GET info` fails twice, then answers `ip` "192.168.1.61" → "Back online at 192.168.1.61" and "Its IP address changed from 192.168.1.42."; Done → the Network form.
  - "counts a fast reboot as back" (Review Focus 1): after the save, the first `GET info` answers with `uptime: 1` → "Back online at 192.168.1.42" and "Backyard is connected with the new settings." at the first poll.
  - "gives up after 45 seconds and can keep waiting": every `GET info` fails → after 46 000 ms "Backyard hasn't come back." with "WLED-AP" in the third step; "Keep waiting" → "Reconnecting to HomeNet-IoT…" and the timer from "0:00".
- [ ] **Step 2: Run** `pnpm test src/components/settings/reconnectView.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens src/store`. Run the app. On Backyard: add a second network and save; screenshot the reconnect view at 375, 768 and 1440 px and the "back" state (`curl -s 127.0.0.1:18081/json/info` shows the uptime restarted). Set the fake to `timeout` during a save and screenshot the "lost" state after 45 s.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/reconnectView.tsx src/components/settings/reconnectView.stories.tsx src/components/settings/reconnectView.test.tsx src/components/settings/settingsDialogs.tsx src/components/settings/networkSection.tsx src/components/settings/settingsView.tsx src/store/slices/settings.ts src/screens/deviceScreen.tsx
git commit -m "feat(web): add the network save flows and the reconnect view"
```

### Task 14: Sync section and devices in sync

review: yes (form with validation, other devices' configs)

Design lines: `GROUPS`, `syncToDraft`, `syncPatch` 4102-4108, `SyncSection` 4110-4200, `SyncPreview` 4202-4229, `A.toggleGroup`, `A.saveSync` 4231-4245.

**Files:**
- Create: `src/components/settings/syncSection.tsx` (with `SyncPreview`, + story)
- Modify: `src/screens/deviceScreen.tsx`
- Test: `src/components/settings/syncSection.test.tsx`

**Interfaces:**
- Consumes: `SyncDraft`, `syncPatch`, `syncErrors`, `syncRows`, `GROUPS`, `groupsText` (Task 3); `loadConfig`, `saveSection` (Task 6); form parts (Task 7); `Switch`, `Icon`, `Skeleton`.
- Produces:
  - Opening Sync dispatches `loadConfig(other.id)` once for each other online device whose config is not loaded (the design's 30 s `ttl`, line 4212).
  - `SyncSection({ device, draft, others: { device: Device; config: WledConfig | null }[], saving, disabled, onChange, onSave, onDiscard })`, with `withState("adv", false)`:
    - `SectionHead("Sync", "WLED devices on the same network can mirror each other's changes using sync groups. Changes here apply right away, with no reboot.")`.
    - Card "Send": `SwitchRow` "Send changes to other devices", "This is the setting at boot. The quick sync toggle on the control screen only changes it until the next reboot."; when on: `SwitchRow` "When changed from the app or API", `SwitchRow` "When a button or IR remote is used", and the chips "Send to groups".
    - Chips: a label and a `role="group"` (`aria-labelledby`) of eight `ToggleChip`s "1"…"8" with `aria-label="Group <n>"` (`grid-cols-8` below `sm:`, `sm:w-11` from `sm:`), and the group error.
    - Card "Receive": `SwitchRow` "Receive changes from other devices"; when on: chips "Listen to groups"; a `<fieldset>` with legend "Apply" and four `CheckRow`s "Brightness", "Colors", "Effects", "Palette" (`grid-cols-2 sm:grid-cols-4`); `Disclosure` "Advanced": `SwitchRow` "Apply segment options", "Mirror per-segment settings like effect speed and mirroring."; `SwitchRow` "Apply segment bounds", "Copy where each segment starts and stops. Only useful when the strips match."
    - Receive off keeps the groups in the draft and sends `grp: 0` (`syncPatch`).
    - `SyncPreview`: card "Devices in sync", "Other devices in Strand that share a group with this one, including unsaved changes."; rows from `syncRows` with icons `arrow-left-right` (both), `arrow-right` (out), `arrow-left` (in), `wifi-off` (offline), a skeleton (checking); "<name> · <text>"; none → "No other devices in Strand share a sync group with <name>."
    - `SaveBar` with the error count. Save → `saveSection({ section: "sync", label: "Sync settings", patch: syncPatch(d), after: "none" })`.

- [ ] **Step 1: Write the failing tests** (jsdom, the harness; Backyard, Front Roof online, Desk Lamp offline):
  - "shows who follows whom": "Front Roof · follows Backyard (group 1)", "Desk Lamp · offline, can't check"; one `GET config` for Front Roof, none for Desk Lamp.
  - "updates the preview from the unsaved draft": press "Group 1" in "Send to groups" (off) and "Group 2" (on) → the Front Roof row is gone, and the empty text does not show while Desk Lamp is listed.
  - "requires a group": with every send group off → "Pick at least one group to send to." and Save disabled; Receive with every group off → "Pick at least one group, or turn receiving off."
  - "saves receive off as group 0": turn "Receive changes from other devices" off → Save → `PATCH config` with `if.sync.recv.grp` 0 and `send` unchanged; toast "Sync settings saved"; on again shows the old groups.
  - "toggles what it applies": "Effects" checkbox → `aria-checked="true"`; Save sends `recv.fx: true`.
- [ ] **Step 2: Run** `pnpm test src/components/settings/syncSection.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Gate: `pnpm exec tsc --noEmit && pnpm lint && pnpm test src/components src/screens`. Run the app. Screenshot Sync at 375, 768 and 1440 px with the preview rows. Check the eight chips fit at 375 px and Tab and Space toggle them; save and check `curl -s 127.0.0.1:18081/json/cfg` `if.sync`.
- [ ] **Step 5: Commit.**

```bash
git add src/components/settings/syncSection.tsx src/components/settings/syncSection.stories.tsx src/components/settings/syncSection.test.tsx src/screens/deviceScreen.tsx
git commit -m "feat(web): add the sync settings section"
```

### Task 15: End-to-end seam test

review: no

**Files:**
- Create: `test/seamApp.tsx`, `src/router.test.tsx`
- Modify: `src/screens/deviceScreen.test.tsx` (its `describe("seam")` uses `test/seamApp.tsx`)

**Interfaces:**
- Consumes: `makeTestApp` (`test/testApp.ts`); `startFakeWled`, `seeds`; `routes` (`src/router.tsx`); `makeStore`, `reducers`; every screen of Tasks 4-14.
- Produces:
  - `test/seamApp.tsx`: `bootSeam(opts?: { startupDelayMs?: number }): Promise<{ t: TestApp; renderAt(path: string): void }>`. It moves the `fetch` stub of `deviceScreen.test.tsx`'s seam block unchanged: a URL that starts with `/` goes to `t.inject`; any other URL goes to the real `fetch` with `withLimit`. It stubs `matchMedia` to `matches: true` (wide). The lights seam test uses it and still passes.
  - `src/router.test.tsx` `describe("seam")`, one test, timeout 30 000 ms, with Backyard and Front Roof (`pin: "1234"`) fakes, neither saved:

- [ ] **Step 1: Write the test** "adds a device, opens it, and saves each settings section against the server and a fake":
  - Render `/add`. Type `127.0.0.1:<backyard port>` in "Hostname or IP", Check → "Backyard" with "WLED 0.16.0" (the seed's `ver`); "Add this device Backyard" → the path is `/`, the toast "Added Backyard", the card "Backyard" with "Online".
  - Click the "Backyard" card link → heading "Backyard"; click the "Settings" tab → the list and the Device section.
  - Device: name "Patio" → Save → `fake.cfg.id.name` is "Patio"; toast "Device settings saved".
  - LED Hardware: open output 1, "LED count" 100 → Save → "Save outputs" → `fake.cfg.hw.led.ins[0].len` is 100 and `ins[1].start` 100.
  - Sync: "Receive changes from other devices" off → Save → `fake.cfg.if.sync.recv.grp` is 0.
  - Network, reboot path: hostname "patio" → Save → "Save & reboot" → `fake.requests` has a `POST /json/state` with `rb: true`; the header shows "Rebooting…", then the toast "Patio is back online".
  - Network, reconnect path: Add, name "HomeNet-IoT", password "secret-pass" → "Save & reconnect…" → "Save & reconnect" → "Reconnecting to HomeNet-IoT…", then (the fake restarts without going down, so the uptime rule of decision 4 ends the wait) "Back online at 192.168.1.42" (the seed's `info.ip`) and "Patio is connected with the new settings."; `fake.cfg.nw.ins` has two entries.
  - PIN: add Front Roof by address the same way, open its Device section, rename to "Roof" → the PIN dialog; type "1234" → `frontRoofFake.cfg.id.name` is "Roof"; toast "Device settings saved".
- [ ] **Step 2: Run** `pnpm test src/router.test.tsx src/screens/deviceScreen.test.tsx`. Expected: PASS. A failure here is a defect in an earlier task; fix it there.
- [ ] **Step 3: Drive the real app.** Use "Running the app for screenshots" and the `verify` skill. With a fresh `.tmp-data`: add WLED from discovery and Backyard by address; rename WLED in Settings › Device; set a current limit; add a Wi-Fi network and watch the reconnect view; save a hostname with "Save & reboot"; save Sync; unlock Front Roof from the badge; remove Desk Lamp. After each step, `curl -s 127.0.0.1:<port>/json/cfg` shows the change. Screenshot the Devices page, the Add page and each settings section at 375, 768 and 1440 px.
- [ ] **Step 4: Gate.** `pnpm exec tsc --noEmit && pnpm lint && pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit.**

```bash
git add test/seamApp.tsx src/router.test.tsx src/screens/deviceScreen.test.tsx
git commit -m "test(web): drive add device and every settings section end to end"
```

## Scope coverage

Every screen, state, dialog, flow and toast of the design for these areas, and the task that builds it. "Built" means an earlier plan built it and this plan keeps it.

| Design item (lines) | Task |
|---|---|
| Header: logo link, actions slot (2474-2503) | 4 |
| Header: theme menu System / Dark / Light, `strand.theme` (2486-2518) | 4 |
| Devices: skeleton list (2546-2554) | 4 |
| Devices: empty state "No devices yet", "Find devices" (2555-2560) | 4 |
| Devices: list grid, "Devices" heading, "<n> of <m> online" (2561-2571) | 4 |
| Devices: "Add device" header link when the list is not empty (2543-2545) | 4 |
| Devices: load error (not in design; decision 7) | 4 |
| OnlineCard: lamp glow, name link, lock badge, status, host, switch, brightness slider and % (2574-2597) | 4 |
| OnlineCard: state skeletons (2589, 2594) | 4 |
| OfflineCard: dim lamp, muted link, lock badge, "Offline · last seen", Retry with spinner, chevron (2599-2619) | 4 |
| Power and brightness optimistic writes, rollback toast "Couldn't change the lights" (2621-2644) | 4 |
| Retry toasts "<name> is back online" / "<name> still isn't responding" (2645-2660) | 4 (built thunk) |
| Device list refresh every 15 s (6409) | 4 (Devices page), 7 (device screen while a settings path is open; D11) |
| Add: back link, "Add a device" (2675-2678) | 5 |
| Add: "On your network", "Looking for WLED controllers…" / "<n> found", "Scan again" (2680-2689) | 5 |
| Add: scanning skeletons (2691-2694) | 5 |
| Add: "No devices found" with the VLAN text (2695-2698) | 5 |
| Add: result list; ResultCard with "Added" badge, details line, factory-name hint, Add button and busy state (2699, 2721-2742) | 5 |
| Add: "Add by address" form, "Checking…", "Enter a hostname or IP address.", server error, found card "Add this device" (2702-2717, 2745-2762) | 5 |
| Add: success navigate + toast "Added <name>" (+ "Give it a name in Settings › Device."), error toast "Couldn't add that device" (2763-2777) | 5 |
| Add: discovery fresh on each open (2663-2667) | 5 |
| Discovery of a device on another port; invalid address message | 1 |
| Device page: loading skeleton, "This device isn't in Strand", "Back to devices" (2787-2801) | built (lights plan Task 17) |
| Device page: "Settings locked" badge button with its hint (2817-2822) | 6 |
| Device page: "Rebooting…" status, power switch, offline banner, live-data banner, pending-reboot banner (2823-2875) | built; Task 7 lifts the reboot dialog |
| Reboot dialog "Reboot <name>?" (6104-6111) | built; 7 (shared with System) |
| Reboot watch toasts "<name> is back online" / "<name> hasn't come back after rebooting" (2205-2241) | built (`rebootNow`) |
| PIN dialog: title, description, 4-slot input, auto-submit, error, 3 s cooldown "Try again in N s.", note, Cancel / Unlock (6074-6102, 6321-6351) | 6 |
| PIN: unlock toast "<name> unlocked for 15 minutes" (2877-2883) | 6 |
| PIN: save retried after unlock; cancel toast "Not saved. The device's settings are still locked." (2149-2190) | 6 |
| Save toasts "<label> saved" / "Couldn't save <label>" + "Your changes are still here." (2149-2167) | 6 |
| Settings: section list with icons and summaries (2893-2925, 2947-2973) | 7 |
| Settings: "Unavailable while offline" rows (2953-2955) | 7 |
| Settings: phone list / section with "Settings" back link; desktop split with Device default (2927-2945) | 7 |
| Settings: unknown section "There's no settings section called …" + "Back to settings" (2930-2933) | 7 |
| Settings: OfflineSection, SectionSkeleton (2993-3001) | 7 |
| Settings: config load on section open (3003-3009) | 7 |
| Settings: form kept, disabled, when the device drops mid-edit (2979-2986) | 7 |
| Settings: config load error (not in design; decision 7) | 7 |
| Leave dialog "Leave without saving?" (2105-2121, 6065-6072, 6291-6295) | 7 |
| Form parts: Field, SwitchRow, Consequence badges, Disclosure, SettingsCard, SectionHead, SaveBar (2360-2428) | 7 |
| Advanced section: list of WLED-only settings, "Open WLED Advanced UI", "Opens …", the network note (3164-3186) | 7 (moved from the built SettingsPanel; D7) |
| Device section: name field, counter, errors (3014-3040) | 8 |
| Device section: "When powered on", boot switch, boot brightness (3041-3050) | 8 |
| Device section: Save bar, Discard (3052, 3059-3072) | 8 |
| Device section: "Remove from this app" (3053-3057) | 8 |
| Remove dialog and toasts "Removed <name> from Strand" / "Couldn't remove <name>" (6113-6121, 6301-6315) | 8 (decision 10) |
| Boot preset field | dropped: none in the design; CLAUDE.md and lights spec §4, §6.7 forbid it (D10) |
| System: ten rows, copy IP, storage bar (3084-3135) | 9 |
| System: skeleton rows, OfflineSection, "Rebooting…" card (3104-3112, 3133) | 9 |
| System: "Reboot device", "Copy diagnostics" (3134-3137) | 9 |
| System: 10 s refresh, live uptime (3104, 6414-6418) | 9 |
| Copy toasts "<what> copied"; Copy dialog "Copy this text" (3141-3162, 6203-6208) | 9 |
| LED: stats card (LEDs, Outputs, Current, LED memory with colors) (3246-3278) | 10 |
| LED: memory / total alert (3279-3285) | 10 |
| LED: output headers with "Needs attention", pin warning, range, order, Reversed (3287-3313) | 10 |
| LED: "Add output" (3320-3321) | 10 (button), 11 (action) |
| LED: Power limiter card: switch, Power supply, error, high-current warning, recommended supply, "Use N A" (3323-3352) | 10 |
| LED: Advanced brightness factor (3353-3362) | 10 |
| LED: Save bar with "Too much LED memory" block (3364-3367) | 10 |
| LED: confirm dialog "Save LED hardware?" with diff lines (6123-6133, 3612-3631) | 10 (dialog), 11 (test with an output change) |
| LED: capabilities locked by the PIN (not in design; decision 6) | 10 |
| LED: caps / pins skeleton and offline (3234-3235) | 10 |
| Output editor: LED type groups and disabled reasons (3381-3408) | 11 |
| Output editor: pin pickers, notes, "Boot pin" / "Strapping pin" (3410-3448) | 11 |
| Output editor: LED count, Custom start, Start LED, Color order, Reversed, Power per LED, Custom mA, Skip under Advanced (3450-3511) | 11 |
| Output editor: "Remove output" / "A device needs at least one output." (3512-3519) | 11 |
| Output editor: inline on desktop, sheet "Output N" with Done on phones (3528-3533, 6187-6201) | 11 |
| Output actions: type change fills pins, add output defaults, remove (3534-3587) | 11 |
| Network: "Current connection" with "Access point active" (3733-3753) | 12 |
| Network: "Wi-Fi networks" card, Add, up to three (3760-3765) | 12 |
| NetEntry: label, Remove, name + Scan, password, DHCP / Static, static fields (3838-3894) | 12 (Remove limited, D1) |
| SavedPassword: "Password saved" / "No password (open)", Change / Set password, show / hide, hints, "Keep saved password" (3896-3916) | 12 (D2 rule) |
| Network: Hostname card, ".local", "Reachable at …", empty warning (3766-3786) | 12 |
| Network: Access point card: name, password, channel, open behavior, Advanced never / hide (3787-3830) | 12 |
| Network: Save label "Save & reconnect…" (3833) | 12 |
| Network: field errors (3689-3720) | 3 (rules), 12 (UI) |
| Scan dialog: scanning, count, Scan again, error, rows, 5 GHz disabled, secured / open, hidden note (6154-6185, 4013-4046) | 12 |
| Confirm "Save and reconnect?" (6135-6144) | 13 (D3) |
| Confirm "These changes apply after a reboot" with Save / Save & reboot (6145-6152) | 13 |
| Save then reboot (4035-4046) | 13 |
| Reconnect view: reconnecting with timer and bar; back (same or new IP); lost with three steps; Done / Keep waiting / Back to settings (3918-3953, 4061-4096) | 13 (D4) |
| Sync: Send card, chips, errors (4110-4148) | 14 |
| Sync: Receive card, chips, Apply checkboxes, Advanced segment options / bounds (4149-4196) | 14 |
| Sync: Save bar and toast (4197-4198, 4235-4245) | 14 |
| Devices in sync preview: rows, offline, checking, empty text (4202-4229) | 14 |
| Toaster (6216-6228) | built |
| Prototype controls panel (6232-6403) | dropped: reviewer-only, not product (D9) |
| WLED presets in Settings | dropped: none in the design; CLAUDE.md "WLED presets are not a user feature" |
| End-to-end: add by host, open from list, one save per writing section, reboot and reconnect, PIN | 15 |

## Pipeline State

| Field         | Value                                                     |
|---------------|-----------------------------------------------------------|
| stage         | 3 (implementation)                                        |
| class         | large                                                     |
| profile       | frontend + seam                                           |
| branch        | feat/app-server                                           |
| pr            | #1                                                        |
| design assets | docs/design/strand-wled-spec.html                         |
| gate          | approved 2026-11-28 (user: plan then implement immediately) |
| round         | 0                                                         |
| decisions     | 19                                                        |

### Decisions

One entry per change made during implementation: what the plan said, what was built, and why. The task is in parentheses.

1. **Devices page: a card reads `GET state` again when its device comes back online** (Task 4). The plan said a card reads `GET state` once. Built: once, and again on each offline-to-online change. Why: a device that was power-cycled has a new state; this is a read of a newly reachable device, not a poll.
2. **Settings reads the config only while the device is online** (Task 7). The plan said each settings path reads `GET config`. Built: the read runs while the device is online; an offline device shows the offline card at once. Why: a read of an offline device can only wait out the timeout.
3. **The device screen reads the device list every 15 s while a settings path is open** (Task 7, preflight ruling 7). The plan said the Devices page only (decision 9, D11). Built as ruling 7 says; decision 9, D11 and the Global Constraints now say so. Why: without it the device never drops offline or comes back while Settings is open, so RF3 could not happen.
4. **The Advanced section's device URL wraps with `break-all`** (Task 7). The plan set no wrapping. Why: a long host overflowed the page at 375 px.
5. **An offline device can be removed from Settings › Device** (Task 8). The design disables every row but Advanced while offline. Built: the phone Device row stays a link with "Offline. You can still remove it from Strand.", and the Device section shows the offline card with Remove device (D13). Why: a dead controller would otherwise stay in the list.
6. **Save is blocked while the device is offline** (Task 8). The plan disabled the fields offline. Built: the Save bar also blocks Save with "The device is offline.", in every form section. Why: a save to an offline device can only fail.
7. **The output sheet's fields are disabled while the device is offline** (Task 11). The plan disabled the inline editor's fields. Built: the phone sheet does the same. Why: the two editors behave the same.
8. **A saved Wi-Fi entry renamed to another network with no new password asks for that network's password** (Task 12). The plan's message was "Enter a new password, or keep the saved one." Built: "Enter the password for <ssid>." for a renamed saved entry; the old text stays for the same network. Why: the saved password belongs to the old network, so the old message misleads.
9. **The reconnect view names the saved access point** (Task 13). Preflight ruling 6 passed `base.ap.ssid`, the access point before the save. Built: `apName` is the access point in the saved config. Why: the device restarts with the saved config, so it broadcasts that name.
10. **"Save and reconnect?" names the access point the save leaves** (final review 9, D12). The design and the plan named the access point as it is now. Built: the draft's name, else the saved one. Why: the same reason as entry 9; the dialog and the "lost" view now agree.
11. **Devices in sync: an online device whose config read failed reads "can't check"** (Task 14, final review 10). Task 14 showed it as "offline, can't check". Built: a row of its own, "can't check", with the `wifi-off` icon. Why: the device is online, and the Devices page and its header say so; "offline" was false.
12. **Sync reads each other device's config once** (Task 14). The plan set no re-read. Built: opening Sync reads each online device whose config is not loaded (a failed read is tried again then); a device that comes online while Sync is open is read then; a loaded config is not read again. Why: saves through Strand update the config from the `PATCH` reply, and changes made outside Strand are out of scope (CLAUDE.md).
13. **The Power supply field sets `aria-describedby` only while it has an error** (Task 10). The design always sets it (line 3311). Built: the id of the message, only while the message shows. Why: the message is on the page only with an error, so users hear the same thing.
14. **The Sync group chips carry no `aria-invalid`** (Task 14). The Global Constraints' field rule sets `aria-invalid` on an invalid control. Built: the chip group ties its error with `aria-describedby` only. Why: ARIA 1.2 does not allow `aria-invalid` on a `group`.
15. **A rebooting device's Save bar says to wait** (final review 8). The plan blocked Save with "The device is offline." whenever the device was not online. Built: "Wait for the device to finish restarting." while it reboots. Why: the header shows "Rebooting…", so "offline" was wrong.
16. **A save's `pin_required` opens nothing once its form is closed** (final review 1). Decision 3 said a `pin_required` stores the request and opens the PIN dialog. Built: only while that section's form is still open; closing the form also closes a PIN dialog waiting on its save, and leaving the device screen closes any device's PIN dialog. Why: otherwise a PIN entered later sent a draft the user had discarded.
17. **The PIN dialog gives focus back to the control that opened it** (final review 7). The plan sent focus to the header badge when no save opened the dialog. Built: focus goes to the control that opened it ("Enter PIN" on LED Hardware, or the badge), and to the badge if that control is gone. Why: every other dialog gives focus back to its opener.
18. **Shown-password state follows the Wi-Fi entry, not its position** (final review 13). The plan did not say. Built: it is keyed by the entry's key. Why: removing an entry made the next one show its password without being asked.
19. **Preflight rulings.** All 21 preflight findings were adopted as rulings that amend this plan (`.superpowers/sdd/2026-11-28-devices-settings-ui/rulings.md`, local to the working copy, with the findings in `preflight.md`). Those that change what users see: 7 (entry 3), 16 (the Power supply field parses with `parseFloat`, so clearing it keeps the field and shows the error), 17 (open networks disabled for a saved entry), 18 (reasons on buttons disabled offline, without info, or before the PIN is complete). Ruling 6's `apName` was overridden by entry 9.
