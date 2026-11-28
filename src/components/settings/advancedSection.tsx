import type { Device } from "../../../shared/apiTypes"
import { SectionHead } from "@/components/settings/formParts"
import { buttonClass } from "@/components/ui/buttonClass"
import { Icon } from "@/components/ui/icon"
import { CARD } from "@/lib/dialogStyles"
import { wledSettingsUrl } from "@/lib/utils"

const ADVANCED_ONLY = [
  "Time, sunrise and schedules",
  "Buttons and IR remotes",
  "2D matrices",
  "Usermods",
  "MQTT",
  "Home Assistant and other integrations",
  "Firmware updates",
  "Security and the settings PIN",
]

/** The settings Strand doesn't have, and a link to the device's own settings pages. */
export function AdvancedSection({ device }: { device: Device }) {
  const url = wledSettingsUrl(device)
  return (
    <div>
      <SectionHead title="Advanced" description="Some WLED settings aren't in Strand yet. You can change them in WLED's own settings pages." />
      <div className={`${CARD} flex flex-col gap-5 p-4 sm:p-5`}>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Only in the WLED settings for now</h3>
          <ul className="grid gap-x-6 gap-y-1.5 text-sm text-muted-foreground sm:grid-cols-2">
            {ADVANCED_ONLY.map((x) => (
              <li key={x} className="flex gap-2">
                <span aria-hidden="true">·</span>
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3 border-t pt-5">
          <a href={url} target="_blank" rel="noreferrer" className={buttonClass({ className: "self-start" })}>
            <Icon name="external-link" />
            Open WLED Advanced UI
          </a>
          <p className="text-[13px] text-muted-foreground">
            Opens <span className="break-all font-mono text-foreground">{url}</span>
          </p>
          <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            This opens the device directly, so it only works from your home network. Over Tailscale or a remote proxy, WLED may refuse to save changes.
          </p>
        </div>
      </div>
    </div>
  )
}
