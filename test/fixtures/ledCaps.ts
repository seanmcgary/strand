import type { Capabilities, PinInfo } from "../../shared/apiTypes"
import { seeds } from "./seeds"

/** The design's `capabilitiesFor("esp32")`: what an ESP32 supports for LED hardware. */
export const ESP32_CAPS: Capabilities = {
  ledTypes: [
    { i: 22, n: "WS281x RGB", t: "D", c: 1 },
    { i: 30, n: "SK6812/WS2814 RGBW", t: "D", c: 3 },
    { i: 28, n: "FW1906/WS2811 RGBCCT", t: "D", c: 7 },
    { i: 19, n: "WS2811 White", t: "D", c: 2 },
    { i: 21, n: "WS281x WWA", t: "D", c: 6 },
    { i: 50, n: "WS2801 RGB", t: "2P", c: 1 },
    { i: 51, n: "APA102 RGB", t: "2P", c: 1 },
    { i: 40, n: "On/Off", t: "", c: 0 },
    { i: 41, n: "PWM White", t: "A", c: 2 },
    { i: 42, n: "PWM CCT", t: "AA", c: 6 },
    { i: 43, n: "PWM RGB", t: "AAA", c: 1 },
    { i: 44, n: "PWM RGBW", t: "AAAA", c: 3 },
    { i: 45, n: "PWM RGBCCT", t: "AAAAA", c: 7 },
    { i: 80, n: "DDP RGB network", t: "N", c: 1 },
  ],
  limits: { maxLedsPerOutput: 2048, maxLeds: 16384, maxDigitalOutputs: 16, maxPwmPins: 16, ledMemoryBytes: 87040 },
  reservedPins: [6, 7, 8, 9, 10, 11],
  inputOnlyPins: [34, 35, 36, 37, 38, 39],
}

/** The pins of the Backyard seed: GPIO 0 is a button, 16 and 17 carry its LEDs. */
export const ESP32_PINS: PinInfo[] = seeds.backyard.pins
