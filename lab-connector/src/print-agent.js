// Print agent of shared laboratory printers (docs/LABORATOIRE-PLAN.md, L5).
// Any workstation of the lab queues a print job in MediLink (tube labels in
// ZPL, tickets in ESC/POS); the agent of the computer that can reach the
// printer claims the job, sends the raw bytes to the printer and reports the
// outcome. Network printers are reached on their raw port (9100 by default),
// local ones through their device path (/dev/usb/lp0, a shared Windows
// printer \\poste\zebra, or a serial port).
import net from "node:net";
import { open } from "node:fs/promises";

/** Sends raw bytes to a network printer; resolves once the socket is closed. */
export function sendRaw({ host, port = 9100 }, data, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error("printer timeout")));
    socket.on("error", reject);
    socket.on("connect", () => socket.end(data));
    socket.on("close", (hadError) => (hadError ? null : resolve()));
  });
}

/** Writes raw bytes to a local device (USB printer, shared printer path). */
export async function writeDevice(path, data) {
  const fh = await open(path, "a");
  try {
    await fh.write(data);
  } finally {
    await fh.close();
  }
}

export async function printJob(job, { send = sendRaw, write = writeDevice } = {}) {
  const data = Buffer.from(job.payload_base64, "base64");
  const copies = Math.min(Math.max(job.copies ?? 1, 1), 20);
  for (let i = 0; i < copies; i++) {
    if (job.printer.connection === "network")
      await send({ host: job.printer.host, port: job.printer.port ?? 9100 }, data);
    else if (job.printer.connection === "device") await write(job.printer.device, data);
    else
      throw new Error(`printer connection ${job.printer.connection} is not handled by this agent`);
  }
}

/**
 * Polls MediLink for the jobs of this agent's printers. Returns { stop() }.
 * config.printAgent = { key: "lpa_…", intervalMs?: 3000 }.
 */
export function startPrintAgent(
  config,
  { fetch = globalThis.fetch, log = () => {}, send, write } = {},
) {
  const base = `${config.server.replace(/\/$/, "")}/api/public/lab/print-agent`;
  const headers = {
    authorization: `Bearer ${config.printAgent.key}`,
    "content-type": "application/json",
  };
  let stopped = false;
  let timer = null;
  let busy = false;

  const tick = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      const res = await fetch(`${base}/claim`, {
        method: "POST",
        headers,
        body: "{}",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 401) {
        log({ level: "error", event: "print_agent_key_refused" });
        return;
      }
      const { jobs = [] } = await res.json();
      for (const job of jobs) {
        let ok = true;
        let error = null;
        try {
          await printJob(job, { send, write });
        } catch (e) {
          ok = false;
          error = String(e.message ?? e).slice(0, 300);
        }
        log({
          level: ok ? "info" : "warn",
          event: ok ? "printed" : "print_failed",
          job: job.id,
          error,
        });
        await fetch(`${base}/complete`, {
          method: "POST",
          headers,
          body: JSON.stringify({ id: job.id, ok, error }),
          signal: AbortSignal.timeout(15_000),
        }).catch(() => {});
      }
    } catch (e) {
      log({ level: "warn", event: "print_agent_unreachable", error: String(e.message ?? e) });
    } finally {
      busy = false;
      if (!stopped) timer = setTimeout(tick, config.printAgent.intervalMs ?? 3_000);
    }
  };
  void tick();
  return {
    tick,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
