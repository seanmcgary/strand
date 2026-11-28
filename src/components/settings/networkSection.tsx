import { compose, lifecycle, withHandlers, withState } from "recompose"
import type { Device, WifiNetwork, WledInfo } from "../../../shared/apiTypes"
import { Consequence, Disclosure, Field, NativeSelect, SaveBar, SectionHead, SettingsCard, SignalBars, SwitchRow, ToggleChip } from "@/components/settings/formParts"
import { ConfirmRebootSaveDialog, ConfirmReconnectDialog, ScanDialog } from "@/components/settings/settingsDialogs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { ProgressBar } from "@/components/ui/progressBar"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { FORM_DESCRIPTION, INPUT } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { formatRssi } from "@/settings/format"
import { AP_BEHAVIORS, isSavedEntry, netClassify, netErrors, newNetEntry, staticGuess, type NetDraft, type NetEntryDraft } from "@/settings/netModel"
import type { SaveAfter } from "@/store/slices/settings"

const KV_DT = "text-xs font-medium uppercase tracking-wider text-muted-foreground"
const WARN_MSG = "flex items-start gap-2 text-[13px] text-warning"
/** WLED keeps this many client networks. */
const MAX_NETS = 3
const FULL = "This device keeps up to three Wi-Fi networks."
/** Ruling 17: the device can't clear a saved password, so a saved entry can't switch to an open network. */
const OPEN_BLOCKED = "To join an open network, add it as a new network."
const CHANNELS = Array.from({ length: 13 }, (_, k) => ({ v: k + 1, label: `Channel ${k + 1}` }))

/** The ids of the description and error that exist, for `aria-describedby`. */
const describedBy = (...ids: (string | false | null | undefined)[]) => ids.filter(Boolean).join(" ") || undefined

export interface SavedPasswordProps {
  id: string
  /** The saved password's length; 0 when none is saved. */
  pskl: number
  /** null keeps the saved password; a string replaces it. */
  psk: string | null
  error?: string
  hint: string
  /** The password shows as text. */
  shown: boolean
  onChange: (psk: string | null) => void
  onShow: () => void
}

interface SavedPasswordLocal {
  /** Change was clicked: the input takes focus once it renders. */
  focusNext: boolean
  setFocusNext: (v: boolean) => void
}

function SavedPasswordView({ id, pskl, psk, error, hint, shown, onChange, onShow, setFocusNext }: SavedPasswordProps & SavedPasswordLocal) {
  const control =
    psk === null ? (
      <div className="flex h-10 items-center justify-between gap-3 rounded-md border border-dashed border-input px-3">
        <span className="flex items-center gap-2 text-sm">
          {pskl > 0 ? (
            <>
              <Icon name="circle-check" className="size-4 text-success" />
              Password saved
            </>
          ) : (
            <span className="text-muted-foreground">No password (open)</span>
          )}
        </span>
        <Button
          type="button"
          variant="link"
          size="inline"
          className="text-sm"
          onClick={() => {
            onChange("")
            setFocusNext(true)
          }}
        >
          {pskl > 0 ? "Change" : "Set password"}
        </Button>
      </div>
    ) : (
      <>
        <div className="relative">
          <input
            id={id}
            className={cn(INPUT, "pr-11")}
            type={shown ? "text" : "password"}
            autoComplete="new-password"
            value={psk}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(`${id}-desc`, error && `${id}-msg`)}
            onChange={(e) => onChange(e.target.value)}
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={shown ? "Hide password" : "Show password"}
            onClick={onShow}
          >
            <Icon name={shown ? "eye-off" : "eye"} className="size-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id={`${id}-desc`} className={FORM_DESCRIPTION}>
            {hint}
          </p>
          {pskl > 0 ? (
            <Button type="button" variant="link" size="inline" className="text-[13px]" onClick={() => onChange(null)}>
              Keep saved password
            </Button>
          ) : null}
        </div>
      </>
    )
  return (
    <Field id={id} label="Password" trailing={<Consequence kind="reconnects" />} error={error}>
      {control}
    </Field>
  )
}

/**
 * A password field that can keep the saved password: untouched it shows
 * "Password saved", and Change reveals an empty input to type a new one.
 */
export const SavedPassword = compose<SavedPasswordProps & SavedPasswordLocal, SavedPasswordProps>(
  withState("focusNext", "setFocusNext", false),
  lifecycle<SavedPasswordProps & SavedPasswordLocal, Record<string, never>>({
    componentDidUpdate() {
      if (!this.props.focusNext) return
      this.props.setFocusNext(false)
      document.getElementById(this.props.id)?.focus()
    },
  }),
)(SavedPasswordView)

export interface NetEntryProps {
  n: NetEntryDraft
  i: number
  count: number
  errors: Record<string, string>
  shown: Record<string, boolean>
  onShow: (id: string) => void
  onChange: (patch: Partial<NetEntryDraft>) => void
  onMode: (mode: NetEntryDraft["mode"]) => void
  onRemove: () => void
  onScan: () => void
}

const STATIC_FIELDS = [
  ["ip", "Address", "192.168.1.50"],
  ["gw", "Gateway", "192.168.1.1"],
  ["sn", "Subnet mask", "255.255.255.0"],
] as const

/** One Wi-Fi network: its name, password and IP settings. A saved network can't be removed (the device keeps it). */
export function NetEntry({ n, i, count, errors, shown, onShow, onChange, onMode, onRemove, onScan }: NetEntryProps) {
  const id = (x: string) => `net${i}-${x}`
  const err = (x: string) => errors[`n${i}.${x}`]
  return (
    <fieldset aria-labelledby={id("title")} className="m-0 flex min-w-0 flex-col gap-4 rounded-md border p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span id={id("title")} className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {count > 1 ? `Network ${i + 1}` : "Network"}
        </span>
        {count > 1 && !isSavedEntry(n) ? (
          <Button type="button" variant="destructive-ghost" size="sm" className="-mr-2" leadingIcon="trash-2" onClick={onRemove}>
            Remove
          </Button>
        ) : null}
      </div>
      <Field id={id("ssid")} label="Network name" trailing={<Consequence kind="reconnects" />} error={err("ssid")}>
        <div className="flex gap-2">
          <input
            id={id("ssid")}
            className={INPUT}
            value={n.ssid}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={err("ssid") ? true : undefined}
            aria-describedby={describedBy(err("ssid") && `${id("ssid")}-msg`)}
            onChange={(e) => onChange({ ssid: e.target.value, secured: null })}
          />
          <Button type="button" variant="outline" className="shrink-0" aria-label="Scan for networks" onClick={onScan}>
            <Icon name="search" />
            <span className="hidden sm:inline">Scan</span>
          </Button>
        </div>
      </Field>
      <SavedPassword
        id={id("psk")}
        pskl={n.pskl}
        psk={n.psk}
        error={err("psk")}
        hint={n.secured === false ? "This is an open network; no password needed." : "Leave empty for an open network."}
        shown={!!shown[n.key]}
        onChange={(psk) => onChange({ psk })}
        onShow={() => onShow(n.key)}
      />
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span id={id("mode")} className="text-sm font-medium">
            IP address
          </span>
          <Consequence kind="reboot" />
        </div>
        <div role="group" aria-labelledby={id("mode")} className="grid grid-cols-2 gap-1.5 sm:inline-grid sm:w-auto sm:self-start">
          <ToggleChip pressed={n.mode === "dhcp"} onClick={() => onMode("dhcp")} className="h-10 whitespace-nowrap px-3 text-[13px] sm:text-sm">
            Automatic (DHCP)
          </ToggleChip>
          <ToggleChip pressed={n.mode === "static"} onClick={() => onMode("static")} className="h-10 whitespace-nowrap px-3 text-[13px] sm:text-sm">
            Static
          </ToggleChip>
        </div>
        {n.mode === "static" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {STATIC_FIELDS.map(([f, label, placeholder]) => (
              <Field key={f} id={id(f)} label={label} error={err(f)}>
                <input
                  id={id(f)}
                  className={cn(INPUT, "font-mono")}
                  inputMode="decimal"
                  placeholder={placeholder}
                  value={n[f]}
                  aria-invalid={err(f) ? true : undefined}
                  aria-describedby={describedBy(err(f) && `${id(f)}-msg`)}
                  onChange={(e) => onChange({ [f]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        ) : null}
      </div>
    </fieldset>
  )
}

export interface NetworkSectionProps {
  device: Device
  draft: NetDraft
  /** What the device has: a save compares with it to tell a reconnect from a reboot. */
  base: NetDraft
  info: WledInfo | null
  /** The draft differs from what the device has. */
  dirty: boolean
  saving: boolean
  /** Saving, or the device is offline: the fields are disabled. */
  disabled: boolean
  /** Why Save waits, while the device is offline or rebooting. */
  blockedReason?: string
  onChange: (draft: NetDraft) => void
  /** Sends the draft, then reconnects, reboots or does nothing more. The section asks first when the save drops the device off the network or needs a reboot. */
  onSave: (after: SaveAfter) => void
  onDiscard: () => void
  /** Asks the device which networks it hears. Rejects with the error message. */
  onScan: () => Promise<WifiNetwork[]>
}

/** The scan dialog: the entry it fills, and what the scan found. */
export interface Scan {
  i: number
  nets: WifiNetwork[] | null
  error: string | null
}

interface LocalProps {
  /** The password fields that show their text: a Wi-Fi entry's by its key (it keeps it when an entry above goes), the AP's as `ap-psk`. */
  shown: Record<string, boolean>
  setShown: (v: Record<string, boolean>) => void
  apAdvanced: boolean
  setApAdvanced: (v: boolean) => void
  scan: Scan | null
  setScan: (v: Scan | null | ((prev: Scan | null) => Scan | null)) => void
  /** The Scan button that opened the dialog. */
  scanFrom: HTMLElement | null
  setScanFrom: (v: HTMLElement | null) => void
  /** The password field a pick asks for, which takes focus when the dialog closes. */
  scanFocus: string | null
  setScanFocus: (v: string | null) => void
  /** The confirm dialog that is open: before a reconnect save, or before a save that needs a reboot. */
  confirm: "reconnect" | "reboot" | null
  setConfirm: (v: "reconnect" | "reboot" | null) => void
  /** The Save button that opened the confirm dialog. */
  saveFrom: HTMLElement | null
  setSaveFrom: (v: HTMLElement | null) => void
}

interface HandlerProps {
  onShow: (id: string) => void
  setNet: (i: number, patch: Partial<NetEntryDraft>) => void
  onMode: (i: number, mode: NetEntryDraft["mode"]) => void
  onAdd: () => void
  onRemove: (i: number) => void
  onNever: (on: boolean) => void
  runScan: (i: number) => void
  onOpenScan: (i: number) => void
  onPick: (net: WifiNetwork) => void
  scanReturnFocus: () => HTMLElement | null
  onSaveClick: () => void
  onConfirmed: (after: SaveAfter) => void
}

type Props = NetworkSectionProps & LocalProps & HandlerProps

function CurrentConnection({ info }: { info: WledInfo | null }) {
  return (
    <SettingsCard
      title="Current connection"
      action={
        info?.wifi.ap ? (
          <Badge variant="warning">
            <Icon name="radio-tower" />
            Access point active
          </Badge>
        ) : null
      }
    >
      {info ? (
        <dl className="m-0 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <div className="flex flex-col gap-0.5">
            <dt className={KV_DT}>IP address</dt>
            <dd className="m-0 font-mono text-sm">{info.ip}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className={KV_DT}>Network</dt>
            <dd className="m-0 text-sm">{info.wifi.ssid ?? "—"}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className={KV_DT}>Signal</dt>
            <dd className="m-0 text-sm">
              <span className="flex items-center gap-2">
                <SignalBars rssi={info.wifi.rssi} />
                <span className="tabular-nums">{formatRssi(info.wifi.rssi)}</span>
              </span>
              <ProgressBar pct={info.wifi.signal} className="mt-1.5 h-1" label={`Signal strength ${info.wifi.signal}%`} />
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className={KV_DT}>Band</dt>
            <dd className="m-0 text-sm tabular-nums">
              {info.wifi.band.replace("GHz", " GHz")} · channel {info.wifi.channel}
            </dd>
          </div>
        </dl>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((k) => (
            <Skeleton key={k} className="h-9 w-full" />
          ))}
        </div>
      )}
    </SettingsCard>
  )
}

function NetworkSectionView(props: Props) {
  const { draft: v, base, disabled } = props
  const errors = netErrors(v, base)
  const errorCount = Object.keys(errors).length
  const kinds = netClassify(base, v)
  const mdns = v.mdns.trim()
  const scanEntry = props.scan ? v.nets[props.scan.i] : undefined
  return (
    <div>
      <SectionHead title="Network" description="How this controller joins your Wi-Fi, and the backup network it creates when it can't." />
      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0 disabled:opacity-70">
        <CurrentConnection info={props.info} />
        <SettingsCard
          title="Wi-Fi networks"
          description="Up to three. The device joins the strongest one it can hear."
          action={
            <Button type="button" variant="outline" size="sm" leadingIcon="plus" reason={v.nets.length >= MAX_NETS ? FULL : undefined} onClick={props.onAdd}>
              Add
            </Button>
          }
        >
          {v.nets.map((n, i) => (
            <NetEntry
              key={n.key}
              n={n}
              i={i}
              count={v.nets.length}
              errors={errors}
              shown={props.shown}
              onShow={props.onShow}
              onChange={(patch) => props.setNet(i, patch)}
              onMode={(mode) => props.onMode(i, mode)}
              onRemove={() => props.onRemove(i)}
              onScan={() => props.onOpenScan(i)}
            />
          ))}
        </SettingsCard>
        <SettingsCard title="Hostname" description="The name the device answers to on your network.">
          <Field
            id="mdns"
            label="Hostname"
            trailing={<Consequence kind="reboot" />}
            error={errors.mdns}
            help={
              mdns ? (
                <>
                  Reachable at <span className="font-mono text-foreground">http://{mdns.toLowerCase()}.local</span>
                </>
              ) : null
            }
          >
            <div className="flex items-stretch">
              <input
                id="mdns"
                className={cn(INPUT, "rounded-r-none font-mono")}
                value={v.mdns}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={errors.mdns ? true : undefined}
                aria-describedby={describedBy(mdns ? "mdns-desc" : "mdns-warn", errors.mdns && "mdns-msg")}
                onChange={(e) => props.onChange({ ...v, mdns: e.target.value })}
              />
              <span className="flex items-center rounded-r-md border border-l-0 bg-muted px-3 font-mono text-sm text-muted-foreground">.local</span>
            </div>
          </Field>
          {!mdns ? (
            <p id="mdns-warn" className={cn(WARN_MSG, "-mt-3")}>
              <Icon name="triangle-alert" className="mt-0.5 size-4 shrink-0" />
              Empty turns off mDNS. Strand may take longer to find this device after its IP address changes.
            </p>
          ) : null}
        </SettingsCard>
        <SettingsCard title="Access point" description="The network this device creates when it can't join yours, so you can still reach it.">
          <Field id="ap-ssid" label="Name" trailing={<Consequence kind="reconnects" />} error={errors["ap.ssid"]}>
            <input
              id="ap-ssid"
              className={INPUT}
              value={v.ap.ssid}
              aria-invalid={errors["ap.ssid"] ? true : undefined}
              aria-describedby={describedBy(errors["ap.ssid"] && "ap-ssid-msg")}
              onChange={(e) => props.onChange({ ...v, ap: { ...v.ap, ssid: e.target.value } })}
            />
          </Field>
          <SavedPassword
            id="ap-psk"
            pskl={v.ap.pskl}
            psk={v.ap.psk}
            error={errors["ap.psk"]}
            hint="Leave empty for an open access point."
            shown={!!props.shown["ap-psk"]}
            onChange={(psk) => props.onChange({ ...v, ap: { ...v.ap, psk } })}
            onShow={() => props.onShow("ap-psk")}
          />
          <div className="grid gap-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
            <Field id="ap-chan" label="Channel" trailing={<Consequence kind="reconnects" />}>
              <NativeSelect
                id="ap-chan"
                value={v.ap.chan}
                className="tabular-nums"
                options={CHANNELS}
                onChange={(chan) => props.onChange({ ...v, ap: { ...v.ap, chan: Number(chan) } })}
              />
            </Field>
            <Field id="ap-behav" label="Open access point">
              <NativeSelect
                id="ap-behav"
                value={v.ap.behav}
                disabled={disabled || v.ap.behav === 3}
                options={[...AP_BEHAVIORS, ...(v.ap.behav === 3 ? [{ v: 3, label: "Never" }] : [])]}
                onChange={(behav) => props.onChange({ ...v, ap: { ...v.ap, behav: Number(behav) } })}
              />
            </Field>
          </div>
          <Disclosure open={props.apAdvanced} onToggle={() => props.setApAdvanced(!props.apAdvanced)} label="Advanced">
            <SwitchRow
              id="ap-never"
              label="Never open the access point"
              description={<span className="text-danger">If Wi-Fi fails, you won&apos;t be able to reach this device at all until you reflash it over USB.</span>}
              control={<Switch id="ap-never" checked={v.ap.behav === 3} onCheckedChange={props.onNever} />}
            />
            <SwitchRow
              id="ap-hide"
              label="Hide the access point name"
              description="It won't show up in Wi-Fi lists; you'd type its name to join."
              control={<Switch id="ap-hide" checked={v.ap.hide} onCheckedChange={(hide) => props.onChange({ ...v, ap: { ...v.ap, hide } })} />}
            />
          </Disclosure>
        </SettingsCard>
      </fieldset>
      <SaveBar
        dirty={props.dirty}
        saving={props.saving}
        errorCount={errorCount}
        blocked={props.blockedReason}
        saveLabel={kinds.reconnect ? "Save & reconnect…" : "Save"}
        onSave={props.onSaveClick}
        onDiscard={props.onDiscard}
      />
      {props.confirm === "reconnect" ? (
        <ConfirmReconnectDialog
          apName={v.ap.ssid.trim() || base.ap.ssid}
          onCancel={() => props.setConfirm(null)}
          onSave={() => props.onConfirmed("reconnect")}
          returnFocus={() => props.saveFrom}
        />
      ) : null}
      {props.confirm === "reboot" ? (
        <ConfirmRebootSaveDialog
          onCancel={() => props.setConfirm(null)}
          onSave={() => props.onConfirmed("none")}
          onSaveAndReboot={() => props.onConfirmed("reboot")}
          returnFocus={() => props.saveFrom}
        />
      ) : null}
      {props.scan ? (
        <ScanDialog
          nets={props.scan.nets}
          error={props.scan.error}
          openReason={scanEntry && scanEntry.pskl > 0 ? OPEN_BLOCKED : undefined}
          onRescan={() => props.runScan(props.scan!.i)}
          onPick={props.onPick}
          onClose={() => props.setScan(null)}
          returnFocus={props.scanReturnFocus}
        />
      ) : null}
    </div>
  )
}

/**
 * Settings › Network: the current connection, up to three Wi-Fi networks with
 * a scan to pick from, the hostname and the access point.
 */
export const NetworkSection = compose<Props, NetworkSectionProps>(
  withState("shown", "setShown", {}),
  withState("apAdvanced", "setApAdvanced", false),
  withState("scan", "setScan", null),
  withState("scanFrom", "setScanFrom", null),
  withState("scanFocus", "setScanFocus", null),
  withState("confirm", "setConfirm", null),
  withState("saveFrom", "setSaveFrom", null),
  withHandlers<NetworkSectionProps & LocalProps, Pick<HandlerProps, "onShow" | "setNet" | "runScan">>({
    onShow: (p) => (id: string) => {
      p.setShown({ ...p.shown, [id]: !p.shown[id] })
    },
    setNet: (p) => (i: number, patch: Partial<NetEntryDraft>) => {
      p.onChange({ ...p.draft, nets: p.draft.nets.map((n, k) => (k === i ? { ...n, ...patch } : n)) })
    },
    // A scan whose dialog closed, or that a newer scan replaced, changes nothing.
    runScan: (p) => (i: number) => {
      const run: Scan = { i, nets: null, error: null }
      p.setScan(run)
      p.onScan().then(
        (nets) => p.setScan((cur) => (cur === run ? { ...run, nets: [...nets].sort((a, b) => b.rssi - a.rssi) } : cur)),
        (e: unknown) => p.setScan((cur) => (cur === run ? { ...run, error: e instanceof Error ? e.message : String(e) } : cur)),
      )
    },
  }),
  withHandlers<NetworkSectionProps & LocalProps & Pick<HandlerProps, "onShow" | "setNet" | "runScan">, Omit<HandlerProps, "onShow" | "setNet" | "runScan">>({
    // Static with no address yet starts from the device's own address and `.1` as the router.
    onMode: (p) => (i: number, mode: NetEntryDraft["mode"]) => {
      const n = p.draft.nets[i]!
      p.setNet(i, mode === "static" && !n.ip ? { mode, ...staticGuess(p.info?.ip ?? p.device.lastIp) } : { mode })
    },
    onAdd: (p) => () => {
      if (p.draft.nets.length >= MAX_NETS) return
      p.onChange({ ...p.draft, nets: [...p.draft.nets, newNetEntry(`n${Date.now()}`)] })
    },
    onRemove: (p) => (i: number) => {
      p.onChange({ ...p.draft, nets: p.draft.nets.filter((_, k) => k !== i) })
    },
    onNever: (p) => (on: boolean) => {
      p.onChange({ ...p.draft, ap: { ...p.draft.ap, behav: on ? 3 : 0 } })
    },
    onOpenScan: (p) => (i: number) => {
      p.setScanFrom(document.activeElement instanceof HTMLElement ? document.activeElement : null)
      p.setScanFocus(null)
      p.runScan(i)
    },
    // A secured network with a new name needs its password: that field takes focus when the dialog closes.
    onPick: (p) => (net: WifiNetwork) => {
      const i = p.scan?.i
      const n = i === undefined ? undefined : p.draft.nets[i]
      if (i === undefined || !n) return
      const changed = n.ssid !== net.ssid
      p.setNet(i, { ssid: net.ssid, secured: net.enc > 0, psk: net.enc === 0 ? "" : changed ? "" : n.psk })
      if (net.enc > 0 && changed) p.setScanFocus(`net${i}-psk`)
      p.setScan(null)
    },
    // Called as the dialog closes, so it reads the props of that moment (withHandlers passes the latest).
    scanReturnFocus: (p) => () => (p.scanFocus ? document.getElementById(p.scanFocus) : p.scanFrom),
    // A reconnect wins over a reboot: the reconnect restarts the device, so the reboot changes apply then too (D3).
    onSaveClick: (p) => () => {
      const kinds = netClassify(p.base, p.draft)
      if (!kinds.reconnect && !kinds.reboot) return p.onSave("none")
      p.setSaveFrom(document.activeElement instanceof HTMLElement ? document.activeElement : null)
      p.setConfirm(kinds.reconnect ? "reconnect" : "reboot")
    },
    onConfirmed: (p) => (after: SaveAfter) => {
      p.setConfirm(null)
      p.onSave(after)
    },
  }),
)(NetworkSectionView)
