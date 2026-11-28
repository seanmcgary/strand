import type { KeyboardEvent, ReactNode } from "react"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import { Spinner } from "@/components/dialogShell"
import { badgeClass } from "@/components/ui/badgeClass"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CARD, FORM_DESCRIPTION, FORM_MESSAGE, LABEL, PRESSED } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import { rssiBars, rssiQuality } from "@/settings/format"

/** Why Save waits while the device can't be reached. */
export const OFFLINE_REASON = "The device is offline."
/** Why Save waits while the device restarts. */
export const REBOOTING_REASON = "Wait for the device to finish restarting."
/** A warning line under a field: an icon and amber text. */
export const WARN_MSG = "flex items-start gap-2 text-[13px] text-warning"

const CARD_HEADER = "flex flex-row items-start justify-between gap-3 p-4 sm:p-5"
const CARD_TITLE = "text-[15px] font-semibold leading-tight tracking-tight"
const CARD_DESCRIPTION = "text-sm text-muted-foreground"
const CARD_CONTENT = "flex flex-col gap-5 p-4 pt-0 sm:p-5 sm:pt-0"
const SELECT_TRIGGER =
  "flex h-10 w-full appearance-none items-center justify-between whitespace-nowrap rounded-md border border-input bg-background py-2 pl-3 pr-9 text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger"
const TOGGLE_OUTLINE = cn(
  "inline-flex items-center justify-center gap-2 rounded-md border border-input bg-transparent text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  PRESSED,
)
const CHECKBOX =
  "peer relative flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-input shadow-sm before:absolute before:-inset-3 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground"

export interface FieldProps {
  id: string
  label: ReactNode
  /** Shown after the label, such as a `Consequence` badge. */
  trailing?: ReactNode
  /** The description under the control, `<id>-desc`. */
  help?: ReactNode
  /** The field's error, `<id>-msg`. The control sets `aria-invalid` and `aria-describedby` itself. */
  error?: string
  /** Keeps the label for screen readers only. */
  srLabel?: boolean
  children: ReactNode
}

/** A label, the control, its description and its error. */
export function Field({ id, label, trailing, help, error, srLabel, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className={srLabel ? "sr-only" : LABEL}>
          {label}
        </label>
        {trailing}
      </div>
      {children}
      {help ? (
        <p id={`${id}-desc`} className={FORM_DESCRIPTION}>
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-msg`} role="alert" className={FORM_MESSAGE}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

export interface SwitchRowProps {
  /** The control's id, which the label points at. */
  id: string
  label: ReactNode
  description?: ReactNode
  trailing?: ReactNode
  control: ReactNode
}

/** A label and description on the left, a switch on the right. */
export function SwitchRow({ id, label, description, trailing, control }: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="text-sm font-medium leading-snug">
            {label}
          </label>
          {trailing}
        </div>
        {description ? <p className={FORM_DESCRIPTION}>{description}</p> : null}
      </div>
      <div className="pt-0.5">{control}</div>
    </div>
  )
}

const CONSEQUENCES = {
  reconnects: {
    variant: "warning",
    icon: "refresh-cw",
    label: "Reconnects",
    tip: "Saving a change here makes the device drop off Wi-Fi and reconnect right away.",
  },
  reboot: { variant: "info", icon: "rotate-cw", label: "After reboot", tip: "Saved now, but only takes effect the next time the device restarts." },
} as const

let tipCount = 0
/** The event Radix sends on `document` when any tooltip opens; every other open tooltip closes. */
const TOOLTIP_OPEN = "tooltip.open"

export interface TipBadgeProps {
  /** What the badge means: the tooltip, and the screen reader's description. */
  tip: string
  className: string
  children: ReactNode
  /** A button that does something on click; else a focusable span that only explains. */
  asButton?: boolean
  onClick?: () => void
  /** The badge's id. Its description's id is `<id>-tip`. */
  id?: string
}

interface TipBadgeState {
  tipId: string
  open: boolean
  setOpen: (v: boolean) => void
}

interface TipBadgeHandlers {
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
  onOpenChange: (open: boolean) => void
}

function TipBadgeView({ tip, className, children, asButton, onClick, id, tipId, open, onKeyDown, onOpenChange }: TipBadgeProps & TipBadgeState & TipBadgeHandlers) {
  return (
    <>
      <Tooltip open={open} onOpenChange={onOpenChange}>
        <TooltipTrigger asChild>
          {asButton ? (
            <button type="button" id={id} aria-describedby={tipId} className={className} onKeyDown={onKeyDown} onClick={onClick}>
              {children}
            </button>
          ) : (
            <span id={id} tabIndex={0} aria-describedby={tipId} className={className} onKeyDown={onKeyDown}>
              {children}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent>{tip}</TooltipContent>
      </Tooltip>
      <span id={tipId} className="sr-only">
        {tip}
      </span>
    </>
  )
}

/**
 * A badge whose tooltip says what it means. Hover or focus shows the tip.
 * The tip stays open while the badge has focus: Tab onto a badge below the fold scrolls the page
 * (smoothly, for up to a second), and Radix closes a tooltip whose trigger scrolls. Escape, blur
 * and another tooltip opening close it, so one tip shows at a time.
 */
export const TipBadge = compose<TipBadgeProps & TipBadgeState & TipBadgeHandlers, TipBadgeProps>(
  withState("tipId", "setTipId", (p: TipBadgeProps) => (p.id ? `${p.id}-tip` : `tip-badge-${++tipCount}`)),
  withState("open", "setOpen", false),
  withHandlers<TipBadgeProps & TipBadgeState, TipBadgeHandlers>({
    onKeyDown: (p) => (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === "Escape" && p.open) p.setOpen(false)
    },
    onOpenChange: (p) => (open: boolean) => {
      // Radix adds its content's id to the trigger's `aria-describedby` while the tip is open.
      const focused = !!document.activeElement?.getAttribute("aria-describedby")?.split(" ").includes(p.tipId)
      if (!open && focused) return
      p.setOpen(open)
    },
  }),
  lifecycle<TipBadgeProps & TipBadgeState & TipBadgeHandlers, Record<string, never>, { onOtherOpen?: () => void }>({
    // This badge's own open sends the event too, before it opens, so the close here does not undo it.
    componentDidMount() {
      this.onOtherOpen = () => this.props.setOpen(false)
      document.addEventListener(TOOLTIP_OPEN, this.onOtherOpen)
    },
    componentWillUnmount() {
      if (this.onOtherOpen) document.removeEventListener(TOOLTIP_OPEN, this.onOtherOpen)
    },
  }),
)(TipBadgeView)

/** The "Reconnects" or "After reboot" badge next to a field's label. */
export function Consequence({ kind }: { kind: keyof typeof CONSEQUENCES }) {
  const c = CONSEQUENCES[kind]
  return (
    <TipBadge tip={c.tip} className={badgeClass(c.variant, "cursor-help")}>
      <Icon name={c.icon} />
      {c.label}
    </TipBadge>
  )
}

export interface DisclosureProps {
  open: boolean
  onToggle: () => void
  label: ReactNode
  children: ReactNode
}

/** A button that shows or hides more fields under it. */
export function Disclosure({ open, onToggle, label, children }: DisclosureProps) {
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="-mx-2 flex items-center gap-1.5 rounded-md px-2 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon name="chevron-down" className={cn("size-4 transition-transform", open && "rotate-180")} />
        {label}
      </button>
      {open ? <div className="flex flex-col gap-5 pb-1 pt-3">{children}</div> : null}
    </div>
  )
}

export interface SettingsCardProps {
  title?: ReactNode
  description?: ReactNode
  /** A control at the right of the title. */
  action?: ReactNode
  children: ReactNode
}

/** A card of fields, with an optional title. */
export function SettingsCard({ title, description, action, children }: SettingsCardProps) {
  return (
    <section className={CARD}>
      {title ? (
        <div className={CARD_HEADER}>
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className={CARD_TITLE}>{title}</h3>
            {description ? <p className={CARD_DESCRIPTION}>{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={title ? CARD_CONTENT : "flex flex-col gap-5 p-4 sm:p-5"}>{children}</div>
    </section>
  )
}

/** A section's title and the sentence under it. */
export function SectionHead({ title, description }: { title: string; description: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-1">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

export interface SaveBarProps {
  dirty: boolean
  saving: boolean
  /** The number of fields with an error. */
  errorCount?: number
  /** Why the section can't be saved, besides field errors. It wins over `errorCount`. */
  blocked?: string
  saveLabel?: string
  onSave: () => void
  onDiscard: () => void
}

/** The room `html` keeps below a focused control while a save bar shows, so the bar does not cover it (`scroll-padding-bottom` in index.css). */
const SAVE_BAR_ROOM = "--save-bar-room"
const SAVE_BAR_ID = "save-bar"

/** Sets `SAVE_BAR_ROOM` to the bar's height, its 12 px offset and 8 px of room, while the bar is on screen. */
const SaveBarRoom = lifecycle<{ children: ReactNode }, Record<string, never>, { stop?: () => void }>({
  componentDidMount() {
    const root = document.documentElement
    const bar = document.getElementById(SAVE_BAR_ID)
    const set = () => root.style.setProperty(SAVE_BAR_ROOM, `calc(env(safe-area-inset-bottom, 0px) + ${(bar?.offsetHeight ?? 0) + 20}px)`)
    set()
    const ro = bar && typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null
    if (bar) ro?.observe(bar)
    this.stop = () => {
      ro?.disconnect()
      root.style.removeProperty(SAVE_BAR_ROOM)
    }
  },
  componentWillUnmount() {
    this.stop?.()
  },
})(({ children }: { children: ReactNode }) => <>{children}</>)

/** The bar at the bottom of a section with unsaved changes. Nothing while the draft matches the device. */
export function SaveBar({ dirty, saving, errorCount = 0, blocked, saveLabel = "Save", onSave, onDiscard }: SaveBarProps) {
  if (!dirty) return null
  const msg = blocked || (errorCount ? `Fix ${errorCount} ${errorCount === 1 ? "field" : "fields"} to save.` : "")
  return (
    <SaveBarRoom>
      <div id={SAVE_BAR_ID} className="sticky bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] z-30 mt-6 motion-safe:animate-rise">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-popover/95 p-3 shadow-lg backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Unsaved changes</p>
            {msg ? (
              <p role="status" className="text-[13px] text-danger">
                {msg}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={onDiscard}>
              Discard
            </Button>
            <Button type="button" disabled={saving || !!msg} onClick={onSave}>
              {saving ? (
                <>
                  <Spinner />
                  Saving…
                </>
              ) : (
                saveLabel
              )}
            </Button>
          </div>
        </div>
      </div>
    </SaveBarRoom>
  )
}

export type SelectOption = { v: string | number; label: string; disabled?: boolean }
export type SelectGroup = { group: string; options: SelectOption[] }

export interface NativeSelectProps {
  id: string
  value: string | number | null
  options: (SelectOption | SelectGroup)[]
  /** The chosen option's `v`, as the string the `<select>` holds. */
  onChange: (value: string) => void
  /** Hosts, pins and other values set in Geist Mono. */
  mono?: boolean
  invalid?: boolean
  /** A disabled first option, chosen while `value` is null, "" or -1. */
  placeholder?: string
  disabled?: boolean
  /** The ids of the description and error, for `aria-describedby`. */
  describedBy?: string
  className?: string
}

const optionOf = (o: SelectOption) => (
  <option key={String(o.v)} value={String(o.v)} disabled={o.disabled}>
    {o.label}
  </option>
)

/**
 * A native `<select>` styled as shadcn's trigger. Native, not Radix: it needs
 * `<optgroup>`, disabled options with their reason in the label, and the phone's own picker.
 */
export function NativeSelect({ id, value, options, onChange, mono, invalid, placeholder, disabled, describedBy, className }: NativeSelectProps) {
  const empty = value === null || value === "" || value === -1
  return (
    <div className={cn("relative w-full", className)}>
      <select
        id={id}
        value={empty && placeholder ? "" : String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(SELECT_TRIGGER, mono && "font-mono")}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((o) =>
          "group" in o ? (
            <optgroup key={o.group} label={o.group}>
              {o.options.map(optionOf)}
            </optgroup>
          ) : (
            optionOf(o)
          ),
        )}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 opacity-60" />
    </div>
  )
}

export interface ToggleChipProps {
  pressed: boolean
  onClick: () => void
  /** The accessible name, when the visible content is not enough. */
  label?: string
  children: ReactNode
  className?: string
}

/** One button of a toggle group (DHCP/Static, sync groups). */
export function ToggleChip({ pressed, onClick, label, children, className }: ToggleChipProps) {
  return (
    <button type="button" aria-pressed={pressed} aria-label={label} onClick={onClick} className={cn(TOGGLE_OUTLINE, className)}>
      {children}
    </button>
  )
}

export interface CheckRowProps {
  id: string
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
}

/** A checkbox and its label. */
export function CheckRow({ id, label, checked, onChange }: CheckRowProps) {
  return (
    <label htmlFor={id} className="flex min-h-6 cursor-pointer items-center gap-2.5 text-sm">
      <button type="button" role="checkbox" id={id} aria-checked={checked} onClick={() => onChange(!checked)} className={CHECKBOX}>
        {checked ? <Icon name="check" className="size-3.5 [stroke-width:3]" /> : null}
      </button>
      {label}
    </label>
  )
}

/** Four bars for a Wi-Fi signal strength. */
export function SignalBars({ rssi }: { rssi: number }) {
  const n = rssiBars(rssi)
  return (
    <span role="img" aria-label={`Signal ${rssiQuality(rssi)}`} className="inline-flex h-3.5 items-end gap-[2px]">
      {[1, 2, 3, 4].map((b) => (
        <span key={b} className={cn("w-[3px] rounded-sm", b <= n ? "bg-foreground" : "bg-muted-foreground/30")} style={{ height: `${b * 25}%` }} />
      ))}
    </span>
  )
}
