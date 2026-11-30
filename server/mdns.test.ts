import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Service = { host: string; port: number; addresses?: string[] };

const fake = vi.hoisted(() => ({
  onFind: {} as Record<string, (service: unknown) => void>,
  mdns: undefined as unknown as import("node:events").EventEmitter,
  queries: [] as string[],
}));

vi.mock("bonjour-service", () => ({
  Bonjour: class {
    server = { mdns: fake.mdns };
    find(opts: { type: string }, onUp: (service: unknown) => void) {
      fake.onFind[opts.type] = onUp;
      fake.queries.push(opts.type);
      return { stop: () => undefined, update: () => fake.queries.push(opts.type) };
    }
    destroy() {}
  },
}));

import { browseWled } from "./mdns";

const service = (over: Partial<Service> = {}): Service => ({
  host: "wled.local",
  port: 80,
  addresses: ["192.168.1.5"],
  ...over,
});

describe("browseWled", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fake.mdns = new EventEmitter();
    fake.onFind = {};
    fake.queries = [];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves with the services found so far when the socket errors", async () => {
    // Fails if browseWled stops listening for mdns socket errors.
    const pending = browseWled(5000);
    fake.onFind.wled?.(service());
    fake.mdns.emit("error", new Error("EADDRINUSE"));
    await expect(pending).resolves.toEqual([{ host: "wled.local", port: 80, addresses: ["192.168.1.5"] }]);
  });

  it("caps the result at 128 services and drops one with an invalid port", async () => {
    // Fails if browseWled stops capping replies or validating ports.
    const pending = browseWled(1000);
    fake.onFind.wled?.(service({ port: 0 }));
    for (let i = 0; i < 200; i++) {
      fake.onFind.wled?.(service({ host: `wled-${i}.local` }));
    }
    await vi.advanceTimersByTimeAsync(1000);
    const result = await pending;
    expect(result).toHaveLength(128);
    expect(result.every((s) => s.port === 80)).toBe(true);
  });

  it("also finds a device that announces only _http._tcp, after the _wled ones and once per host", async () => {
    // Fails if browseWled browses only _wled._tcp, which misses devices behind an mDNS reflector that passes only _http.
    const pending = browseWled(1000);
    fake.onFind.http?.(service({ host: "wled-driveway.local", addresses: ["192.168.20.217"] }));
    fake.onFind.http?.(service({ host: "WLED-porch.local" }));
    fake.onFind.wled?.(service({ host: "wled-porch.local" }));
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toEqual([
      { host: "wled-porch.local", port: 80, addresses: ["192.168.1.5"] },
      { host: "wled-driveway.local", port: 80, addresses: ["192.168.20.217"] },
    ]);
  });

  it("sends the query again during the window and stops when it ends", async () => {
    // Fails if browseWled queries only once (one unanswered query then hides a device) or keeps querying after it resolves.
    const pending = browseWled(2500);
    await vi.advanceTimersByTimeAsync(2500);
    await pending;
    expect(fake.queries.filter((q) => q === "wled")).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.queries.filter((q) => q === "wled")).toHaveLength(4);
  });
});
