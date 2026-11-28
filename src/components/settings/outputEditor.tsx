import type { Capabilities, PinInfo } from "../../../shared/apiTypes"
import { Disclosure, Field, NativeSelect, SwitchRow, type SelectGroup } from "@/components/settings/formParts"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { INPUT } from "@/lib/dialogStyles"
import { cn } from "@/lib/utils"
import {
  BOOT_WARNING,
  COLOR_ORDERS,
  LEDMA_PRESETS,
  TYPE_GROUPS,
  autoStarts,
  changeType,
  isDigital,
  kindOf,
  pinOptions,
  pinSlots,
  typeReason,
  type LedDraft,
  type OutputDraft,
  type ledTotals,
} from "@/settings/ledModel"

const SUFFIX = "pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
/** WLED stores 12 mA per LED as 255; Custom starts from the milliamps it means. */
const WS2815_MA = 12

/** A whole number field's value: the number, or NaN for anything else (empty included), which the checks flag. */
const readInt = (text: string): number => (/^\s*\d+\s*$/.test(text) ? Number(text) : NaN)
const intText = (n: number): string => (Number.isFinite(n) ? String(n) : "")
/** The ids of a control's description and error, for `aria-describedby`. */
const describedBy = (id: string, help: boolean, error: string): string | undefined => [help && `${id}-desc`, error && `${id}-msg`].filter(Boolean).join(" ") || undefined

export interface OutputEditorProps {
  /** The output's index in `draft.outs`. */
  i: number
  draft: LedDraft
  caps: Capabilities
  pins: PinInfo[]
  /** `ledErrors` of the draft. */
  errors: Record<string, string>
  /** `ledTotals` of the draft. */
  totals: ReturnType<typeof ledTotals>
  disabled: boolean
  /** The new outputs, with the starts already worked out. */
  onChange: (outs: OutputDraft[]) => void
  /** The Advanced disclosure is open. */
  skipOpen: boolean
  onSkipToggle: () => void
}

/** The fields for one LED output. The LED Hardware section shows it inline on wide screens and in a sheet on phones. */
export function OutputEditor({ i, draft, caps, pins, errors, totals, disabled, onChange, skipOpen, onSkipToggle }: OutputEditorProps) {
  const all = draft.outs
  const o = all[i]!
  const t = caps.ledTypes.find((x) => x.i === o.type)
  const kind = kindOf(t)
  const digital = isDigital(t)
  const slots = pinSlots(t)
  const id = (x: string) => `out${i}-${x}`
  const err = (x: string) => errors[`o${i}.${x}`] ?? ""
  const prev = all[i - 1]
  const prevEnd = prev ? prev.start + (Number.isFinite(prev.len) ? prev.len : 0) : 0
  const setOuts = (fn: (outs: OutputDraft[]) => OutputDraft[]) => onChange(autoStarts(fn(all)))
  const setOut = (patch: Partial<OutputDraft>) => setOuts((outs) => outs.map((x, k) => (k === i ? { ...x, ...patch } : x)))

  const types: SelectGroup[] = TYPE_GROUPS.map(([group, k]) => ({
    group,
    options: caps.ledTypes
      .filter((lt) => kindOf(lt) === k)
      .map((lt) => {
        const why = typeReason(lt, o, totals, caps)
        return { v: lt.i, label: lt.n + why, disabled: !!why }
      }),
  })).filter((g) => g.options.length)

  const onType = (value: string) => {
    const nt = caps.ledTypes.find((x) => x.i === Number(value))
    if (nt) setOut(changeType(o, nt, pins, caps, all.filter((_, k) => k !== i)))
  }

  const numberInput = (field: "len" | "start" | "skip", value: number, help: boolean, label?: string) => (
    <input
      id={id(field)}
      className={cn(INPUT, "max-w-[10rem] tabular-nums")}
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      value={intText(value)}
      disabled={disabled}
      aria-invalid={err(field) ? true : undefined}
      aria-describedby={describedBy(id(field), help, err(field))}
      onChange={(e) => setOut({ [field]: readInt(e.target.value) })}
    />
  )

  return (
    <>
      <Field id={id("type")} label="LED type">
        <NativeSelect id={id("type")} value={o.type} options={types} disabled={disabled} onChange={onType} />
      </Field>
      <div className={cn("grid gap-4", slots.length > 1 && "sm:grid-cols-2")}>
        {slots.map((slot, j) => {
          const opts = pinOptions(pins, caps, all, i, j, slots)
          const chosen = opts.find((x) => x.p === o.pin[j])
          const pinId = id(`pin${j}`)
          const error = err(`pin${j}`)
          return (
            <Field
              key={slot}
              id={pinId}
              label={slots.length === 1 ? (kind === "relay" ? "Relay pin" : "Data pin") : slot}
              trailing={chosen?.warn ? <PinWarning id={`${pinId}-warn`} boot={chosen.warn === "boot"} /> : null}
              error={error}
            >
              <NativeSelect
                id={pinId}
                value={o.pin[j] ?? -1}
                mono
                placeholder="Choose a pin"
                invalid={!!error}
                disabled={disabled}
                describedBy={describedBy(pinId, false, error)}
                options={opts.map((x) => ({
                  v: x.p,
                  label: `GPIO ${x.p}${x.note ? ` · ${x.note}` : x.warn ? ` · ${x.warn} pin ⚠` : ""}`,
                  disabled: x.disabled,
                }))}
                onChange={(value) => {
                  const pin = [...o.pin]
                  pin[j] = Number(value)
                  setOut({ pin })
                }}
              />
            </Field>
          )
        })}
      </div>
      {digital ? (
        <Field
          id={id("len")}
          label="LED count"
          help={
            <span className="tabular-nums">
              {totals.leds.toLocaleString()} of {caps.limits.maxLeds.toLocaleString()} LEDs on this device
            </span>
          }
          error={err("len")}
        >
          {numberInput("len", o.len, true)}
        </Field>
      ) : null}
      <div className="flex flex-col gap-3">
        <SwitchRow
          id={id("cstart")}
          label="Custom start"
          description={o.customStart ? "Set where this output begins in the LED index." : `Starts at LED ${prevEnd}${i > 0 ? `, right after Output ${i}` : ""}.`}
          control={<Switch id={id("cstart")} checked={o.customStart} disabled={disabled} onCheckedChange={(customStart) => setOut({ customStart })} />}
        />
        {o.customStart ? (
          <Field id={id("start")} label="Start LED" srLabel error={err("start")}>
            {numberInput("start", o.start, false)}
          </Field>
        ) : null}
      </div>
      {digital ? (
        <Field id={id("order")} label="Color order" help="Not sure? Set to RGB and light it red; if it shows green, pick GRB.">
          <NativeSelect
            id={id("order")}
            value={o.order & 15}
            className="max-w-[12rem]"
            disabled={disabled}
            describedBy={`${id("order")}-desc`}
            options={COLOR_ORDERS.map((c, k) => ({ v: k, label: c }))}
            onChange={(value) => setOut({ order: (o.order & 0xf0) | Number(value) })}
          />
        </Field>
      ) : null}
      <SwitchRow
        id={id("rev")}
        label="Reversed"
        description="Run effects from the far end of the strip."
        control={<Switch id={id("rev")} checked={o.rev} disabled={disabled} onCheckedChange={(rev) => setOut({ rev })} />}
      />
      {digital && draft.maxpwr !== 0 ? (
        <Field id={id("ledma")} label="Power per LED" help="Used to estimate current. Check your strip's datasheet for full-white draw." error={err("ledma")}>
          <NativeSelect
            id={id("ledma")}
            value={o.ledmaCustom ? "custom" : o.ledma}
            disabled={disabled}
            describedBy={`${id("ledma")}-desc`}
            options={[...LEDMA_PRESETS.map((p) => ({ v: p.v, label: p.label })), { v: "custom", label: "Custom" }]}
            onChange={(value) =>
              value === "custom" ? setOut({ ledmaCustom: true, ledma: o.ledma === 255 ? WS2815_MA : o.ledma }) : setOut({ ledmaCustom: false, ledma: Number(value) })
            }
          />
          {o.ledmaCustom ? (
            <div className="relative max-w-[10rem]">
              <input
                className={cn(INPUT, "pr-12 tabular-nums")}
                aria-label="Custom milliamps per LED"
                inputMode="numeric"
                autoComplete="off"
                value={intText(o.ledma)}
                disabled={disabled}
                aria-invalid={err("ledma") ? true : undefined}
                aria-describedby={describedBy(id("ledma"), true, err("ledma"))}
                onChange={(e) => setOut({ ledma: readInt(e.target.value) })}
              />
              <span className={SUFFIX}>mA</span>
            </div>
          ) : null}
        </Field>
      ) : null}
      <Disclosure open={skipOpen} onToggle={onSkipToggle} label="Advanced">
        <Field id={id("skip")} label="Skip first LEDs" help="Leaves the first LEDs dark, for example ones hidden inside an enclosure." error={err("skip")}>
          {numberInput("skip", o.skip, true)}
        </Field>
      </Disclosure>
      <div className="flex justify-end border-t pt-4">
        {all.length > 1 ? (
          <Button type="button" variant="destructive-ghost" size="sm" leadingIcon="trash-2" disabled={disabled} onClick={() => setOuts((outs) => outs.filter((_, k) => k !== i))}>
            Remove output
          </Button>
        ) : (
          <p className="text-[13px] text-muted-foreground">A device needs at least one output.</p>
        )}
      </div>
    </>
  )
}

/** The chip next to a pin picker when the chosen pin is a boot or strapping pin. */
function PinWarning({ id, boot }: { id: string; boot: boolean }) {
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            aria-describedby={id}
            className="inline-flex cursor-help items-center gap-1 rounded text-xs text-warning focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon name="triangle-alert" className="size-3.5" />
            {boot ? "Boot pin" : "Strapping pin"}
          </span>
        </TooltipTrigger>
        <TooltipContent>{BOOT_WARNING}</TooltipContent>
      </Tooltip>
      <span id={id} className="sr-only">
        {BOOT_WARNING}
      </span>
    </>
  )
}
