import type { ConfigPatch } from "../shared/apiTypes"
import { ESP32_CAPS, ESP32_PINS } from "./fixtures/ledCaps"
import { seeds } from "./fixtures/seeds"
import { info, type Reply, type Route } from "./screenHarness"

export const LED_CONFIG = "/api/devices/d1/config"
export const LED_CAPS = "/api/devices/d1/capabilities"
export const LED_PINS = "/api/devices/d1/pins"
export const LED_PATH = "/devices/d1/settings/led-hardware"

/** The device's reply to a PATCH config: its config with the patch's LED and light keys applied. */
const saved = (patch: ConfigPatch): Reply => {
  const cfg = seeds.backyard.cfg
  const led = patch.hw?.led ?? {}
  return { status: 200, body: { ...cfg, hw: { ...cfg.hw, led: { ...cfg.hw.led, ...led } }, light: { ...cfg.light, ...patch.light } } }
}

/** The LED Hardware routes for Backyard (ESP32 capabilities and pins), with `over` checked first. */
export const ledRoutes =
  (over: Route = () => undefined): Route =>
  (method, path, body) =>
    over(method, path, body) ??
    (method === "GET" && path === LED_CAPS
      ? { status: 200, body: ESP32_CAPS }
      : method === "GET" && path === LED_PINS
        ? { status: 200, body: { pins: ESP32_PINS } }
        : method === "GET" && path === "/api/devices/d1/info"
          ? { status: 200, body: info({ leds: { ...seeds.backyard.info.leds, pwr: 1234 } }) }
          : method === "PATCH" && path === LED_CONFIG
            ? saved(body as ConfigPatch)
            : undefined)
