import { Bonjour } from "bonjour-service";
import mdns from "multicast-dns";

const isIpv4 = (address: string): boolean => /^\d{1,3}(\.\d{1,3}){3}$/.test(address);

const MAX_SERVICES = 128;

/** How often a browse sends its query again. One query can go unanswered, mostly through an mDNS reflector. */
const REQUERY_MS = 700;

type Found = { host: string; port: number; addresses: string[] };

/**
 * Some WLED devices, or the mDNS reflector between two networks, announce only
 * `_http._tcp` and not `_wled._tcp`. Browse both: the caller checks each address
 * with `/json/info`, so a device that is not WLED is never listed. `_wled`
 * results come first, so many `_http` devices cannot push them past a cap.
 */
const SERVICE_TYPES = ["wled", "http"] as const;

export const browseWled = (windowMs: number): Promise<Found[]> =>
  new Promise((resolve) => {
    const byType: Record<(typeof SERVICE_TYPES)[number], Found[]> = { wled: [], http: [] };
    let count = 0;
    let bonjour: Bonjour | undefined;
    const browsers: { stop: () => void; update: () => void }[] = [];
    let timer: NodeJS.Timeout | undefined;
    let requery: NodeJS.Timeout | undefined;
    let done = false;
    const finish = () => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(timer);
      clearInterval(requery);
      for (const browser of browsers) {
        try {
          browser.stop();
        } catch {
          // The browser is already stopped.
        }
      }
      try {
        bonjour?.destroy();
      } catch {
        // The socket is already gone.
      }
      const seen = new Set<string>();
      resolve(
        [...byType.wled, ...byType.http].filter((s) => {
          const key = `${s.host.toLowerCase()}:${s.port}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      );
    };
    try {
      bonjour = new Bonjour({}, () => finish());
      (bonjour as unknown as { server: { mdns: NodeJS.EventEmitter } }).server.mdns.on("error", () => finish());
      for (const type of SERVICE_TYPES) {
        browsers.push(
          bonjour.find({ type }, (service) => {
            if (
              count >= MAX_SERVICES ||
              !(Number.isInteger(service.port) && service.port >= 1 && service.port <= 65535) ||
              typeof service.host !== "string" ||
              service.host.length > 253
            ) {
              return;
            }
            count++;
            byType[type].push({
              host: service.host,
              port: service.port,
              addresses: (service.addresses ?? []).filter(isIpv4).slice(0, 8),
            });
          }),
        );
      }
      requery = setInterval(() => {
        for (const browser of browsers) browser.update();
      }, REQUERY_MS);
      timer = setTimeout(finish, windowMs);
    } catch {
      byType.wled.length = 0;
      byType.http.length = 0;
      finish();
    }
  });

export const resolveA = (host: string, timeoutMs: number): Promise<string | null> =>
  new Promise((resolve) => {
    let socket: ReturnType<typeof mdns> | undefined;
    let timer: NodeJS.Timeout | undefined;
    const finish = (value: string | null) => {
      clearTimeout(timer);
      try {
        socket?.destroy();
      } catch {
        // The socket is already gone.
      }
      resolve(value);
    };
    try {
      const wanted = host.toLowerCase();
      socket = mdns();
      socket.on("error", () => finish(null));
      socket.on("response", (packet) => {
        for (const a of packet.answers) {
          if (a.type === "A" && a.name.toLowerCase() === wanted && isIpv4(a.data)) {
            finish(a.data);
            return;
          }
        }
      });
      timer = setTimeout(() => finish(null), timeoutMs);
      socket.query({ questions: [{ name: host, type: "A" }] });
    } catch {
      finish(null);
    }
  });
