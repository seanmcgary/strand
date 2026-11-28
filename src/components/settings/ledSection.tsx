import { compose, lifecycle, withHandlers, withState } from "recompose"
import type { Capabilities, Device, PinInfo, WledInfo } from "../../../shared/apiTypes"
import { Disclosure, Field, SaveBar, SectionHead, SettingsCard, SwitchRow } from "@/components/settings/formParts"
import { OutputEditor } from "@/components/settings/outputEditor"
import { ConfirmLedDialog } from "@/components/settings/settingsDialogs"
import { LoadErrorCard, OfflineSection, PANEL_CENTER, SectionSkeleton } from "@/components/settings/settingsView"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { ProgressBar } from "@/components/ui/progressBar"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { CARD, FORM_DESCRIPTION, INPUT } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { pinLabel, rangeLabel } from "@/lights/model"
import { formatAmps } from "@/settings/format"
import {
  BOOT_WARNING,
  COLOR_ORDERS,
  ampsText,
  autoStarts,
  diffLines,
  isDigital,
  ledErrors,
  ledTotals,
  newOutput,
  outputsChanged,
  recommendedSupply,
  type LedDraft,
  type OutputDraft,
} from "@/settings/ledModel"
import type { Load } from "@/store/slices/settings"

const STAT_LABEL = "text-xs font-medium uppercase tracking-wider text-muted-foreground"
const STAT_VALUE = "text-lg font-semibold leading-tight tabular-nums"
const STAT_NOTE = "text-xs text-muted-foreground"
const SUBTLE_BOX = "rounded-md border bg-muted/40 p-3"
const WARN_MSG = "flex items-start gap-2 text-[13px] text-warning"
/** Above this the Power supply field warns about the wiring. */
const HIGH_CURRENT_MA = 7200
/** The limit the switch turns on with when there is no earlier limit and no recommendation. */
const DEFAULT_LIMIT_MA = 5000
const MEMORY_BLOCKED = "Too much LED memory: reduce the LED count to save."
const MEMORY_ALERT = "These outputs need more memory than this chip has. Use fewer LEDs or a type with fewer color channels."
const OFFLINE = "The device is offline."
/** The digits a Power supply value may have: a number with one `.` or `,`. */
const AMPS = /^\s*\d*([.,]\d*)?\s*$/
/** The outputs open inline at this width; below it an output opens in a sheet. */
const WIDE = "(min-width: 900px)"

export interface LedSectionProps {
  draft: LedDraft
  /** What the device has: the saved limit and the outputs a save compares with. */
  base: LedDraft
  caps: Capabilities
  pins: PinInfo[]
  info: WledInfo | null
  /** The draft differs from what the device has. */
  dirty: boolean
  saving: boolean
  /** Saving, or the device is offline: the fields are disabled. */
  disabled: boolean
  /** The device is offline: Save waits for it. */
  offline: boolean
  onChange: (draft: LedDraft) => void
  /** Sends the draft. The section asks first when the outputs changed. */
  onSave: () => void
  onDiscard: () => void
}

interface LocalProps {
  /** The Power supply field's text, which can differ from `draft.maxpwr` while the user types. */
  amps: string
  setAmps: (v: string) => void
  /** The limit the switch turns back on with. */
  lastLimit: number
  setLastLimit: (v: number) => void
  advancedOpen: boolean
  setAdvancedOpen: (v: boolean) => void
  /** The confirm dialog's lines, while it is open. */
  confirm: string[] | null
  setConfirm: (v: string[] | null) => void
  /** The Save button that opened the confirm dialog. */
  saveFrom: HTMLElement | null
  setSaveFrom: (v: HTMLElement | null) => void
  /** At least 900 px wide: outputs open inline, else in a sheet. */
  wide: boolean
  setWide: (v: boolean) => void
  /** The outputs open inline, by key. */
  open: Record<string, boolean>
  setOpen: (v: Record<string, boolean>) => void
  /** The outputs whose Advanced disclosure is open, by key. */
  skipOpen: Record<string, boolean>
  setSkipOpen: (v: Record<string, boolean>) => void
  /** The output the phone sheet edits. */
  sheetKey: string | null
  setSheetKey: (v: string | null) => void
  /** The output header that takes focus once a removed output is gone. */
  focusKey: string | null
  setFocusKey: (v: string | null) => void
}

interface HandlerProps {
  onLimiter: (on: boolean) => void
  onAmps: (text: string) => void
  onUseRecommended: (mA: number) => void
  onSaveClick: () => void
  onConfirmSave: () => void
  onDiscardClick: () => void
  onToggleOutput: (key: string) => void
  onOutputs: (outs: OutputDraft[]) => void
  onSheetCloseFocus: (e: Event) => void
  onAddOutput: () => void
  onSkipToggle: (key: string) => void
}

type Props = LedSectionProps & LocalProps & HandlerProps

const focusHeader = (key: string) => document.querySelector<HTMLElement>(`[data-output-key="${key}"]`)?.focus()

/** Closes every open output, inline and in the sheet, as after a save or Discard. */
function closeOutputs(p: LocalProps) {
  p.setOpen({})
  p.setSkipOpen({})
  p.setSheetKey(null)
}

function LedSectionView(props: Props) {
  const { draft: v, base, caps, pins, info, disabled } = props
  const errors = ledErrors(v, caps)
  const errorCount = Object.values(errors).filter(Boolean).length
  const totals = ledTotals(v, caps)
  const limiterOn = v.maxpwr !== 0
  const supply = recommendedSupply(v.outs, caps.ledTypes)
  const recommendedMa = Math.round(supply.typicalA * 1000)
  const savedLimit = base.maxpwr
  const over = totals.memPct > 100
  const memPct = Math.round(totals.memPct)
  // Memory bar: neutral below 60 %, amber 60–90 %, red above 90 %.
  const memBar = totals.memPct > 90 ? "h-full bg-danger transition-all" : totals.memPct >= 60 ? "h-full bg-warning transition-all" : undefined
  const memText = totals.memPct > 90 ? "text-danger" : totals.memPct >= 60 ? "text-warning" : ""
  const full = totals.leds >= caps.limits.maxLeds
  // The sheet closes when its output is removed: its key is gone from the draft.
  const sheetIndex = props.sheetKey ? v.outs.findIndex((o) => o.key === props.sheetKey) : -1
  const editor = (i: number) => (
    <OutputEditor
      i={i}
      draft={v}
      caps={caps}
      pins={pins}
      errors={errors}
      totals={totals}
      disabled={disabled}
      onChange={props.onOutputs}
      skipOpen={!!props.skipOpen[v.outs[i]!.key]}
      onSkipToggle={() => props.onSkipToggle(v.outs[i]!.key)}
    />
  )
  return (
    <div>
      <SectionHead title="LED Hardware" description="The strips and lights wired to this controller, and how much current they may draw." />
      <div className={cn(CARD, "mb-4 grid grid-cols-2 sm:grid-cols-4")}>
        <div className="flex flex-col gap-1 p-4">
          <span className={STAT_LABEL}>LEDs</span>
          <span className={cn(STAT_VALUE, errors.total && "text-danger")}>{totals.leds.toLocaleString()}</span>
          <span className={STAT_NOTE}>of {caps.limits.maxLeds.toLocaleString()} max</span>
        </div>
        <div className="flex flex-col gap-1 border-l p-4">
          <span className={STAT_LABEL}>Outputs</span>
          <span className={STAT_VALUE}>{v.outs.length}</span>
          <span className={STAT_NOTE}>
            {totals.digital} of {caps.limits.maxDigitalOutputs} digital
          </span>
        </div>
        <div className="flex flex-col gap-1 border-t p-4 sm:border-l sm:border-t-0">
          <span className={STAT_LABEL}>Current</span>
          {!limiterOn || !savedLimit ? (
            <>
              <span className="text-base font-semibold leading-tight text-muted-foreground">Not measured</span>
              <span className={STAT_NOTE}>Turn on the limiter to estimate</span>
            </>
          ) : (
            <>
              <span className={STAT_VALUE}>{info ? `${(info.leds.pwr / 1000).toFixed(1)} A now` : "…"}</span>
              <span className={STAT_NOTE}>of {formatAmps(savedLimit)} limit</span>
            </>
          )}
        </div>
        <div className="flex flex-col gap-2 border-l border-t p-4 sm:border-t-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className={STAT_LABEL}>LED memory</span>
            <span className={cn("text-sm font-medium tabular-nums", memText)}>{memPct}%</span>
          </div>
          <ProgressBar pct={totals.memPct} indicator={memBar} label={`LED memory ${memPct}% used`} />
          <span className="text-xs tabular-nums text-muted-foreground">
            {(totals.mem / 1024).toFixed(1)} of {(caps.limits.ledMemoryBytes / 1024).toFixed(0)} kB
          </span>
        </div>
      </div>
      {over || errors.total ? (
        <p role="alert" className="-mt-2 mb-4 flex items-start gap-2 text-[13px] font-medium text-danger">
          <Icon name="triangle-alert" className="mt-0.5 size-4" />
          {errors.total || MEMORY_ALERT}
        </p>
      ) : null}
      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0 disabled:opacity-70">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h3 id="led-outputs" className="text-sm font-semibold">
              Outputs
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leadingIcon="plus"
              reason={full ? `This chip handles up to ${caps.limits.maxLeds.toLocaleString()} LEDs in total.` : undefined}
              onClick={props.onAddOutput}
            >
              Add output
            </Button>
          </div>
          <ul aria-labelledby="led-outputs" className="flex flex-col gap-2">
            {v.outs.map((o, i) => {
              const t = caps.ledTypes.find((x) => x.i === o.type)
              const hasError = Object.keys(errors).some((k) => k.startsWith(`o${i}.`))
              const warnPin = o.pin.some((p) => pins.some((x) => x.p === p && x.c & 0x18))
              const open = props.wide && !!props.open[o.key]
              return (
                <li key={o.key} className={cn(CARD, open && "border-foreground/25", hasError && "border-danger/50")}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-lg p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-expanded={open}
                    aria-haspopup={props.wide ? undefined : "dialog"}
                    data-output-key={o.key}
                    onClick={() => props.onToggleOutput(o.key)}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-muted text-sm font-semibold tabular-nums">{i + 1}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{t?.n ?? `Type ${o.type}`}</span>
                        {hasError ? <Badge variant="danger">Needs attention</Badge> : null}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] tabular-nums text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-mono text-xs">
                          <span>{pinLabel(o.pin)}</span>
                          {warnPin ? (
                            <span role="img" aria-label={BOOT_WARNING}>
                              <Icon name="triangle-alert" className="size-3.5 text-warning" />
                            </span>
                          ) : null}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{rangeLabel(o)}</span>
                        {isDigital(t) ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{COLOR_ORDERS[o.order & 15]}</span>
                          </>
                        ) : null}
                        {o.rev ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Icon name="arrow-left-right" className="size-3" />
                              <span>Reversed</span>
                            </span>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <Icon name={props.wide ? "chevron-down" : "chevron-right"} className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
                  </button>
                  {open ? <div className="flex flex-col gap-5 border-t p-4 sm:p-5">{editor(i)}</div> : null}
                </li>
              )
            })}
          </ul>
        </div>
        <SettingsCard title="Power limiter" description="Dims the whole device automatically so it never draws more than your power supply can give.">
          <SwitchRow id="limiter" label="Limit current" control={<Switch id="limiter" checked={limiterOn} disabled={disabled} onCheckedChange={props.onLimiter} />} />
          {limiterOn ? (
            <>
              <Field id="maxpwr" label="Power supply" error={errors.maxpwr}>
                <div className="relative max-w-[12rem]">
                  <input
                    id="maxpwr"
                    className={cn(INPUT, "pr-10 tabular-nums")}
                    inputMode="decimal"
                    autoComplete="off"
                    value={props.amps}
                    disabled={disabled}
                    aria-invalid={errors.maxpwr ? true : undefined}
                    aria-describedby={errors.maxpwr ? "maxpwr-msg" : undefined}
                    onChange={(e) => props.onAmps(e.target.value)}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">A</span>
                </div>
                {Number.isFinite(v.maxpwr) && v.maxpwr > HIGH_CURRENT_MA && !errors.maxpwr ? (
                  <p className={WARN_MSG}>
                    <Icon name="triangle-alert" className="mt-0.5 size-4" />
                    Make sure your wiring and power supply can handle this.
                  </p>
                ) : null}
              </Field>
              <div className={cn(SUBTLE_BOX, "flex flex-col gap-3 sm:flex-row sm:items-center")}>
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    Recommended supply: <span className="font-medium tabular-nums">{supply.typicalA} A</span>
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    Enough for typical effects. Full white on every LED needs about <span className="tabular-nums">{supply.fullWhiteA} A</span>.
                  </p>
                </div>
                <Button type="button" variant="secondary" size="sm" disabled={disabled || v.maxpwr === recommendedMa} onClick={() => props.onUseRecommended(recommendedMa)}>
                  Use {supply.typicalA} A
                </Button>
              </div>
            </>
          ) : null}
          <Disclosure open={props.advancedOpen} onToggle={() => props.setAdvancedOpen(!props.advancedOpen)} label="Advanced">
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="scale-bri" className="text-sm font-medium">
                  Brightness factor
                </label>
                <span className="text-sm tabular-nums">{v.scaleBri}%</span>
              </div>
              <Slider id="scale-bri" value={v.scaleBri} aria-label="Brightness factor" disabled={disabled} onValueChange={(scaleBri) => props.onChange({ ...v, scaleBri })} />
              <p className={FORM_DESCRIPTION}>Scales every brightness value on this device. 100% leaves them as set.</p>
            </div>
          </Disclosure>
        </SettingsCard>
      </fieldset>
      <SaveBar
        dirty={props.dirty}
        saving={props.saving}
        errorCount={errorCount}
        blocked={props.offline ? OFFLINE : over ? MEMORY_BLOCKED : undefined}
        onSave={props.onSaveClick}
        onDiscard={props.onDiscardClick}
      />
      {props.confirm ? (
        <ConfirmLedDialog lines={props.confirm} onKeep={() => props.setConfirm(null)} onSave={props.onConfirmSave} returnFocus={() => props.saveFrom} />
      ) : null}
      <Sheet open={sheetIndex >= 0} onOpenChange={(o) => (o ? undefined : props.setSheetKey(null))}>
        {sheetIndex >= 0 ? (
          <SheetContent aria-describedby="output-sheet-sub" onCloseAutoFocus={props.onSheetCloseFocus}>
            <SheetHeader>
              <SheetTitle className="text-base">Output {sheetIndex + 1}</SheetTitle>
              <SheetDescription id="output-sheet-sub">Changes apply when you save the section.</SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto p-4">
              <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
                {editor(sheetIndex)}
              </fieldset>
            </div>
            <SheetFooter>
              <Button type="button" className="flex-1" onClick={() => props.setSheetKey(null)}>
                Done
              </Button>
            </SheetFooter>
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  )
}

/**
 * Settings › LED Hardware: the stats, the outputs, the power limiter and the
 * brightness factor. A save that changes the outputs asks first, because it
 * re-creates them on the device.
 */
export const LedSection = compose<Props, LedSectionProps>(
  withState("amps", "setAmps", (p: LedSectionProps) => ampsText(p.draft.maxpwr)),
  withState("lastLimit", "setLastLimit", (p: LedSectionProps) => p.base.maxpwr),
  withState("advancedOpen", "setAdvancedOpen", false),
  withState("confirm", "setConfirm", null),
  withState("saveFrom", "setSaveFrom", null),
  withState("wide", "setWide", () => !!globalThis.matchMedia?.(WIDE).matches),
  withState("open", "setOpen", {}),
  withState("skipOpen", "setSkipOpen", {}),
  withState("sheetKey", "setSheetKey", null),
  withState("focusKey", "setFocusKey", null),
  withHandlers<LedSectionProps & LocalProps, HandlerProps>({
    // Off keeps the limit to come back to; on uses it, else the recommended supply, else 5 A.
    onLimiter: (p) => (on: boolean) => {
      if (!on) {
        p.setLastLimit(p.draft.maxpwr)
        p.onChange({ ...p.draft, maxpwr: 0 })
        return
      }
      const mA = p.lastLimit || Math.round(recommendedSupply(p.draft.outs, p.caps.ledTypes).typicalA * 1000) || DEFAULT_LIMIT_MA
      p.setAmps(ampsText(mA))
      p.onChange({ ...p.draft, maxpwr: mA })
    },
    // A value that is not a number, or is empty, is NaN: the field stays and shows its error.
    onAmps: (p) => (text: string) => {
      p.setAmps(text)
      const a = parseFloat(text.replace(",", "."))
      p.onChange({ ...p.draft, maxpwr: AMPS.test(text) && Number.isFinite(a) ? Math.round(a * 1000) : NaN })
    },
    onUseRecommended: (p) => (mA: number) => {
      p.setAmps(ampsText(mA))
      p.onChange({ ...p.draft, maxpwr: mA })
    },
    onSaveClick: (p) => () => {
      if (!outputsChanged(p.base, p.draft)) return p.onSave()
      p.setSaveFrom(document.activeElement instanceof HTMLElement ? document.activeElement : null)
      p.setConfirm(diffLines(p.base, p.draft, p.caps.ledTypes))
    },
    onConfirmSave: (p) => () => {
      p.setConfirm(null)
      p.onSave()
    },
    onDiscardClick: (p) => () => {
      p.setAmps(ampsText(p.base.maxpwr))
      closeOutputs(p)
      p.onDiscard()
    },
    // Wide: open or close the output inline. Phone: edit it in the sheet.
    onToggleOutput: (p) => (key: string) => {
      if (p.wide) p.setOpen({ ...p.open, [key]: !p.open[key] })
      else p.setSheetKey(key)
    },
    // Removing an output moves focus to the next output's header, or the previous one when the last goes.
    onOutputs: (p) => (outs: OutputDraft[]) => {
      const gone = p.draft.outs.findIndex((o) => !outs.some((x) => x.key === o.key))
      if (gone >= 0 && outs.length) p.setFocusKey(outs[Math.min(gone, outs.length - 1)]!.key)
      p.onChange({ ...p.draft, outs })
    },
    // The sheet closes because its output was removed: focus goes to a neighbour, not the removed header.
    onSheetCloseFocus: (p) => (e: Event) => {
      if (!p.focusKey) return
      e.preventDefault()
      focusHeader(p.focusKey)
      p.setFocusKey(null)
      p.setSheetKey(null)
    },
    onAddOutput: (p) => () => {
      const key = `n${Date.now()}`
      p.onChange({ ...p.draft, outs: autoStarts([...p.draft.outs, newOutput(p.draft, p.pins, p.caps, key)]) })
      if (p.wide) p.setOpen({ ...p.open, [key]: true })
      else p.setSheetKey(key)
    },
    onSkipToggle: (p) => (key: string) => {
      p.setSkipOpen({ ...p.skipOpen, [key]: !p.skipOpen[key] })
    },
  }),
  lifecycle<Props, Record<string, never>, { stop?: () => void }>({
    componentDidMount() {
      const mq = globalThis.matchMedia?.(WIDE)
      if (!mq) return
      const on = (e: MediaQueryListEvent) => this.props.setWide(e.matches)
      mq.addEventListener("change", on)
      this.stop = () => mq.removeEventListener("change", on)
    },
    componentWillUnmount() {
      this.stop?.()
    },
    // A save gives the form a new base: the field shows the saved limit as the device has it, and the outputs close.
    componentDidUpdate(prev) {
      // Inline, the removed output's header is gone now. The sheet moves focus when it closes.
      if (this.props.focusKey && this.props.sheetKey === null) {
        focusHeader(this.props.focusKey)
        this.props.setFocusKey(null)
      }
      if (prev.base === this.props.base) return
      this.props.setAmps(ampsText(this.props.base.maxpwr))
      closeOutputs(this.props)
    },
  }),
)(LedSectionView)

export interface LedHardwareProps extends Omit<LedSectionProps, "caps" | "pins"> {
  device: Device
  /** Online and not rebooting. */
  online: boolean
  caps: Load<Capabilities>
  pins: Load<PinInfo[]>
  /** Opens the PIN dialog. */
  onUnlock: () => void
  /** Reads the capabilities and pins again, whichever failed. */
  onRetry: () => void
}

/** LED Hardware once its capabilities and pins are in; before that, what is keeping them. */
export function LedHardware({ device, online, caps, pins, onUnlock, onRetry, ...section }: LedHardwareProps) {
  if (caps.data && pins.data) return <LedSection {...section} caps={caps.data} pins={pins.data} />
  if (!online) return <OfflineSection />
  const errors = [caps.error, pins.error].filter((e) => e !== null)
  if (errors.some((e) => e.code === "pin_required")) return <LedLockedCard name={device.name} onUnlock={onUnlock} />
  if (errors.some((e) => e.code === "device_offline")) return <OfflineSection />
  if (errors.length) return <LoadErrorCard message={errors[0]!.message} onRetry={onRetry} />
  return <SectionSkeleton />
}

/** The capabilities read needs the settings PIN, as WLED gates it. */
export function LedLockedCard({ name, onUnlock }: { name: string; onUnlock: () => void }) {
  return (
    <div className={cn(CARD, PANEL_CENTER, "py-12")}>
      <Icon name="lock" className="size-5 text-muted-foreground" />
      <p className="font-medium">LED Hardware is locked</p>
      <p className="max-w-sm text-sm text-muted-foreground">{name} asks for its settings PIN before Strand can read its LED hardware.</p>
      <Button type="button" variant="outline" size="sm" leadingIcon="lock" onClick={onUnlock}>
        Enter PIN
      </Button>
    </div>
  )
}
