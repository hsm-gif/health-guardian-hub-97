// Print agent of the desktop app (docs/LABORATOIRE-PLAN.md, L5): this computer
// prints, for every workstation of the lab, the jobs of the printers it hosts:
// driver printers (blood group cards, A4/A5 documents, labels through the
// driver) by a silent print of the HTML, and raw network printers (ZPL,
// ESC/POS) on their port 9100. Same API as the lab connector's agent.
"use strict";

const net = require("node:net");

/** Raw bytes to a network printer. */
function sendRaw({ host, port = 9100 }, data, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error("printer timeout")));
    socket.on("error", reject);
    socket.on("connect", () => socket.end(data));
    socket.on("close", (hadError) => (hadError ? null : resolve()));
  });
}

/**
 * Prints one job. `printHtml(html, { deviceName, widthMm, heightMm })` is the
 * Electron silent print (main.js); injected so that this module is testable.
 */
async function printJob(job, { printHtml, send = sendRaw }) {
  const copies = Math.min(Math.max(job.copies ?? 1, 1), 20);
  const p = job.printer ?? {};
  for (let i = 0; i < copies; i++) {
    if (p.connection === "system" && typeof job.html === "string") {
      const sized =
        ["card", "label"].includes(p.kind) ||
        job.kind === "blood_card" ||
        job.kind === "tube_label";
      await printHtml(job.html, {
        deviceName: p.system_name,
        widthMm: sized ? p.width_mm : null,
        heightMm: sized ? p.height_mm : null,
      });
    } else if (p.connection === "network" && job.payload_base64) {
      await send({ host: p.host, port: p.port ?? 9100 }, Buffer.from(job.payload_base64, "base64"));
    } else {
      throw new Error(`printer connection ${p.connection} is not handled by the desktop agent`);
    }
  }
}

class DesktopPrintAgent {
  /**
   * @param {{ server: string, key: string, fetch?: typeof fetch,
   *           printHtml: Function, send?: Function, intervalMs?: number,
   *           onStatus?: (s: object) => void }} opts
   */
  constructor(opts) {
    this.base = `${opts.server.replace(/\/$/, "")}/api/public/lab/print-agent`;
    this.key = opts.key;
    this.fetch = opts.fetch ?? globalThis.fetch;
    this.printHtml = opts.printHtml;
    this.send = opts.send ?? sendRaw;
    this.intervalMs = opts.intervalMs ?? 4_000;
    this.onStatus = opts.onStatus ?? (() => {});
    this.timer = null;
    this.busy = false;
    this.stopped = true;
    this.status = { state: "stopped", printed: 0, failed: 0, lastError: null, lastSeen: null };
  }

  headers() {
    return { authorization: `Bearer ${this.key}`, "content-type": "application/json" };
  }

  setStatus(patch) {
    this.status = { ...this.status, ...patch };
    this.onStatus(this.status);
  }

  start() {
    this.stopped = false;
    this.setStatus({ state: "running" });
    void this.tick();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.setStatus({ state: "stopped" });
  }

  async tick() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const res = await this.fetch(`${this.base}/claim`, {
        method: "POST",
        headers: this.headers(),
        body: "{}",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 401) {
        this.setStatus({ state: "key_refused" });
        return;
      }
      const { jobs = [] } = await res.json();
      this.setStatus({ state: "running", lastSeen: new Date().toISOString() });
      for (const job of jobs) {
        let ok = true;
        let error = null;
        try {
          await printJob(job, { printHtml: this.printHtml, send: this.send });
        } catch (e) {
          ok = false;
          error = String(e?.message ?? e).slice(0, 300);
        }
        this.setStatus(
          ok
            ? { printed: this.status.printed + 1 }
            : { failed: this.status.failed + 1, lastError: error },
        );
        await this.fetch(`${this.base}/complete`, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify({ id: job.id, ok, error }),
          signal: AbortSignal.timeout(15_000),
        }).catch(() => {});
      }
    } catch (e) {
      this.setStatus({ state: "unreachable", lastError: String(e?.message ?? e) });
    } finally {
      this.busy = false;
      if (!this.stopped) {
        this.timer = setTimeout(() => this.tick(), this.intervalMs);
        this.timer.unref?.();
      }
    }
  }
}

/** A print agent key as created in MediLink (Laboratoire › Imprimantes). */
function isAgentKey(key) {
  return typeof key === "string" && /^lpa_[A-Za-z0-9]{20,}$/.test(key.trim());
}

module.exports = { DesktopPrintAgent, printJob, sendRaw, isAgentKey };
