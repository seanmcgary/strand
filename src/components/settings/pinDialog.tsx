import type { ChangeEvent, FormEvent } from "react"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import { CancelButton, DialogShell, Spinner } from "@/components/dialogShell"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export const PIN_INPUT_ID = "pin-input"
const SLOTS = [0, 1, 2, 3]

export interface PinDialogProps {
  name: string
  busy: boolean
  error: string | null
  /** No submit before this time (ms since the epoch); set after a wrong PIN. */
  cooldownUntil: number
  onSubmit: (pin: string) => void
  onCancel: () => void
  /** The user typed; the last attempt's error should go, as a new attempt has begun. */
  onType: () => void
  /** The control that gets focus back when the dialog closes; null for the one that had focus when it opened. */
  returnFocus: () => HTMLElement | null
}

interface LocalProps {
  /** What had focus when the dialog first rendered, before the dialog moved it. */
  opener: Element | null
  pin: string
  setPin: (v: string) => void
  now: number
  setNow: (v: number) => void
}

interface HandlerProps {
  onInput: (e: ChangeEvent<HTMLInputElement>) => void
  onForm: (e: FormEvent) => void
}

type BaseProps = PinDialogProps & LocalProps
type Props = BaseProps & HandlerProps

const cooling = (p: Pick<Props, "now" | "cooldownUntil">) => p.now < p.cooldownUntil

function send(p: BaseProps, pin: string) {
  if (pin.length !== 4 || p.busy || Date.now() < p.cooldownUntil) return
  p.onSubmit(pin)
}

function PinDialogView(p: Props) {
  const wait = cooling(p)
  const blocked = p.busy || wait
  const error = p.error
  const slot = (i: number) =>
    cn(
      "relative flex h-12 w-12 items-center justify-center rounded-md border border-input font-mono text-lg shadow-sm transition-all",
      i === Math.min(p.pin.length, 3) && "group-focus-within:z-10 group-focus-within:ring-2 group-focus-within:ring-ring",
      error && "border-danger",
    )
  return (
    <DialogShell
      onClose={p.onCancel}
      title="Enter the settings PIN"
      icon="lock"
      width="max-w-sm"
      description={`${p.name} asks for its 4-digit PIN before settings can change.`}
      returnFocus={() => p.returnFocus() ?? (p.opener instanceof HTMLElement && p.opener.isConnected ? p.opener : null)}
      initialFocus={() => document.getElementById(PIN_INPUT_ID)}
    >
      <form className="flex flex-col items-center gap-3" noValidate onSubmit={p.onForm}>
        {/* One real input laid over four display slots. */}
        <div className="group relative">
          <input
            id={PIN_INPUT_ID}
            className="absolute inset-0 h-full w-full cursor-text opacity-0 [caret-color:transparent] disabled:cursor-not-allowed"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={4}
            pattern="[0-9]*"
            aria-label="PIN"
            value={p.pin}
            disabled={blocked}
            onChange={p.onInput}
          />
          <div className="flex items-center gap-2" aria-hidden="true">
            {SLOTS.map((i) => (
              <div key={i} className={slot(i)}>
                {p.pin[i] ? "•" : ""}
              </div>
            ))}
          </div>
        </div>
        <p role="alert" className="min-h-5 text-center text-[13px] font-medium text-danger">
          {error ?? ""}
          {wait ? ` Try again in ${Math.ceil((p.cooldownUntil - p.now) / 1000)} s.` : ""}
        </p>
        <p className="text-center text-[13px] text-muted-foreground">Unlocking applies to the whole device for 15 minutes, for anyone on your network.</p>
        <DialogFooter className="w-full">
          <CancelButton />
          <Button type="submit" disabled={blocked} reason={!blocked && p.pin.length !== 4 ? "Enter all four digits." : undefined}>
            {p.busy ? <Spinner /> : null}
            Unlock
          </Button>
        </DialogFooter>
      </form>
    </DialogShell>
  )
}

interface Timer {
  timer?: ReturnType<typeof setTimeout>
  tick?: () => void
}

/** The asking dialog for a device's settings PIN, with the wait after a wrong PIN. */
export const PinDialog = compose<Props, PinDialogProps>(
  withState("opener", "setOpener", () => document.activeElement),
  withState("pin", "setPin", ""),
  withState("now", "setNow", () => Date.now()),
  withHandlers<BaseProps, HandlerProps>({
    onInput: (p) => (e: ChangeEvent<HTMLInputElement>) => {
      const pin = e.target.value.replace(/\D/g, "").slice(0, 4)
      p.setPin(pin)
      if (p.error) p.onType()
      send(p, pin)
    },
    onForm: (p) => (e: FormEvent) => {
      e.preventDefault()
      send(p, p.pin)
    },
  }),
  lifecycle<Props, object, Timer>({
    componentDidMount() {
      // Counts the wait down once a second, and once more when it ends.
      this.tick = () => {
        const now = Date.now()
        this.props.setNow(now)
        const left = this.props.cooldownUntil - now
        this.timer = left > 0 ? setTimeout(() => this.tick?.(), Math.min(1000, left)) : undefined
      }
      this.tick()
    },
    componentDidUpdate(prev) {
      if (this.props.error && this.props.error !== prev.error) this.props.setPin("")
      if (this.props.cooldownUntil !== prev.cooldownUntil) {
        clearTimeout(this.timer)
        this.tick?.()
      }
      if (cooling(prev) && !cooling(this.props)) document.getElementById(PIN_INPUT_ID)?.focus()
    },
    componentWillUnmount() {
      clearTimeout(this.timer)
    },
  }),
)(PinDialogView)
