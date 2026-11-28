// `compose(...)` runs at module-eval and touches `React.createFactory` under
// React 19 -- this shim must run first.
import "@/lib/reactCompat"
import type { FormEvent } from "react"
import { connect } from "react-redux"
import { Link } from "react-router-dom"
import { compose, lifecycle, withHandlers, withState } from "recompose"
import type { Device, DiscoveredDevice } from "../../shared/apiTypes"
import { AppHeader } from "@/components/appHeader"
import { ResultCard } from "@/components/devices/resultCard"
import { Button } from "@/components/ui/button"
import { buttonClass } from "@/components/ui/buttonClass"
import { Icon } from "@/components/ui/icon"
import { Skeleton } from "@/components/ui/skeleton"
import { CARD, FORM_MESSAGE, INPUT, LABEL } from "@/lib/dialogStyles"
import { page } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"
import { withActions } from "@/lib/withActions"
import { withRouter, type RouterProps } from "@/lib/withRouter"
import type { RootState } from "@/store"
import type { ThunkError } from "@/store/createApiThunk"
import { addDevice, discover, fetchDevices, probeHost } from "@/store/slices/devices"
import { toast, type ToastItem } from "@/store/slices/toasts"

interface StateProps {
  discovery: RootState["devices"]["discovery"]
  toasts: ToastItem[]
}

const actions = { discover, probeHost, addDevice, fetchDevices, toast }
type ActionProps = {
  discover: () => unknown
  probeHost: (host: string) => { unwrap: () => Promise<DiscoveredDevice> }
  addDevice: (host: string) => { unwrap: () => Promise<Device> }
  fetchDevices: () => unknown
  toast: (kind: "success" | "error", title: string, desc?: string) => unknown
}

interface Manual {
  host: string
  busy: boolean
  error: string | null
  /** The device the last probe found. */
  found: DiscoveredDevice | null
  /** The trimmed address that probe used; the add posts this string, so a typed port survives. */
  probed: string
}

interface LocalProps {
  manual: Manual
  setManual: (m: Manual) => void
  /** The MAC of the device being added. */
  adding: string | null
  setAdding: (mac: string | null) => void
}

interface HandlerProps {
  onHostInput: (e: FormEvent<HTMLInputElement>) => void
  onProbe: (e: FormEvent) => void
  onAddFound: (found: DiscoveredDevice) => void
  onAddProbed: (found: DiscoveredDevice) => void
  onScan: () => void
}

type BaseProps = StateProps & ActionProps & LocalProps & RouterProps
type Props = BaseProps & HandlerProps

const BACK_LINK = buttonClass({ variant: "ghost", size: "sm", className: "-ml-3 self-start text-muted-foreground" })

function ScanSkeletons() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${CARD} flex items-center gap-3 p-4`}>
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="h-9 w-16" />
        </div>
      ))}
    </div>
  )
}

function NoneFound() {
  return (
    <div className={`${CARD} flex gap-3 p-4`}>
      <Icon name="wifi-off" size={20} className="mt-0.5 text-muted-foreground" />
      <div className="flex flex-col gap-1">
        <p className="font-medium">No devices found</p>
        <p className="text-[13px] text-muted-foreground">
          Discovery only finds controllers on the same network as the Strand server. If your device is on another network or VLAN, add it by address below.
        </p>
      </div>
    </div>
  )
}

export function AddScreenView(props: Props) {
  const { discovery, manual: m, adding } = props
  // "idle" is the instant before the mount effect starts the scan.
  const scanning = discovery.status === "loading" || discovery.status === "idle"
  const results = discovery.list
  let found
  if (scanning) found = <ScanSkeletons />
  else if (results.length === 0) found = <NoneFound />
  else
    found = (
      <ul className="flex flex-col gap-2">
        {results.map((d) => (
          <li key={d.mac}>
            <ResultCard found={d} label="Add" adding={adding} onAdd={props.onAddFound} />
          </li>
        ))}
      </ul>
    )
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader toasts={props.toasts} />
      <main className={page("pt-4", "max-w-3xl flex flex-col gap-8")}>
        <div className="flex flex-col gap-3">
          <Link to="/" className={BACK_LINK}>
            <Icon name="arrow-left" />
            Devices
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">Add a device</h1>
        </div>

        <section aria-labelledby="found-h" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 id="found-h" className="text-sm font-semibold">On your network</h2>
              <p className="text-[13px] text-muted-foreground" aria-live="polite">
                {scanning ? "Looking for WLED controllers…" : `${results.length} found`}
              </p>
            </div>
            <Button variant="outline" size="sm" disabled={scanning} onClick={props.onScan}>
              <Icon name="rotate-cw" className={cn(scanning && "motion-safe:animate-spin")} />
              Scan again
            </Button>
          </div>
          {found}
        </section>

        <section className={CARD}>
          <div className="flex flex-col gap-1 p-4 sm:p-5">
            <h2 className="text-sm font-semibold leading-tight tracking-tight">Add by address</h2>
            <p className="text-sm text-muted-foreground">An IP address or hostname like wled-porch.local, for devices discovery can't see.</p>
          </div>
          <div className="flex flex-col gap-3 p-4 pt-0 sm:p-5 sm:pt-0">
            <form className="flex flex-col gap-2" noValidate onSubmit={props.onProbe}>
              <label htmlFor="manual-host" className={LABEL}>Hostname or IP</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="manual-host"
                  className={`${INPUT} font-mono`}
                  value={m.host}
                  placeholder="192.168.1.90"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  inputMode="url"
                  aria-describedby="manual-host-msg"
                  aria-invalid={m.error ? true : undefined}
                  disabled={m.busy}
                  onChange={props.onHostInput}
                />
                <Button type="submit" variant="secondary" className="sm:w-32" disabled={m.busy}>
                  {m.busy ? (
                    <>
                      <Icon name="loader-circle" className="motion-safe:animate-spin" />
                      Checking…
                    </>
                  ) : (
                    "Check"
                  )}
                </Button>
              </div>
              <p id="manual-host-msg" role="alert" className={FORM_MESSAGE}>
                {m.error ?? ""}
              </p>
            </form>
            {m.found ? <ResultCard found={m.found} label="Add this device" adding={adding} onAdd={props.onAddProbed} /> : null}
          </div>
        </section>
      </main>
    </div>
  )
}

const mapState = (state: RootState): StateProps => ({ discovery: state.devices.discovery, toasts: state.toasts.items })

const message = (e: unknown) => (e as ThunkError).message

export default compose<Props, Record<string, never>>(
  withRouter,
  connect(mapState),
  withActions(actions),
  withState("manual", "setManual", { host: "", busy: false, error: null, found: null, probed: "" } as Manual),
  withState("adding", "setAdding", null as string | null),
  withHandlers<BaseProps, HandlerProps>({
    onScan: (p) => () => {
      p.discover()
    },
    onHostInput: (p) => (e: FormEvent<HTMLInputElement>) => {
      p.setManual({ ...p.manual, host: e.currentTarget.value, error: null })
    },
    onProbe: (p) => async (e: FormEvent) => {
      e.preventDefault()
      const host = p.manual.host.trim()
      if (!host) {
        p.setManual({ ...p.manual, error: "Enter a hostname or IP address." })
        return
      }
      p.setManual({ ...p.manual, busy: true, error: null, found: null })
      try {
        const found = await p.probeHost(host).unwrap()
        p.setManual({ ...p.manual, busy: false, error: null, found, probed: host })
      } catch (err) {
        p.setManual({ ...p.manual, busy: false, error: message(err), found: null })
      }
    },
    onAddFound: (p) => async (found: DiscoveredDevice) => {
      await add(p, found.host, found.mac)
    },
    onAddProbed: (p) => async (found: DiscoveredDevice) => {
      await add(p, p.manual.probed, found.mac)
    },
  }),
  lifecycle<Props, Record<string, never>>({
    // Each visit scans fresh.
    componentDidMount() {
      this.props.discover()
    },
  }),
)(AddScreenView)

async function add(p: BaseProps, host: string, mac: string) {
  p.setAdding(mac)
  try {
    const dev = await p.addDevice(host).unwrap()
    p.navigate("/")
    p.toast("success", `Added ${dev.name}`, dev.name === "WLED" ? "Give it a name in Settings › Device." : "")
    p.fetchDevices()
  } catch (err) {
    p.toast("error", "Couldn't add that device", message(err))
  }
  p.setAdding(null)
}
