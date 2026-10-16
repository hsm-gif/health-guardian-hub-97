// Relay between the analyzer and MediLink: each complete message is posted to
// /api/public/lab/<protocol>/message with the analyzer's key. When MediLink
// cannot be reached, results are written to a local spool and sent again
// later, oldest first: nothing is lost if the network or the server is down.
// Host queries are not spooled (the analyzer is waiting for the answer).
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

export class Relay {
  /**
   * @param {{ server: string, protocol: "astm"|"hl7", key: string, name: string,
   *           spoolDir: string, fetch?: typeof fetch, log?: (e: object) => void }} opts
   */
  constructor(opts) {
    this.url = `${opts.server.replace(/\/$/, "")}/api/public/lab/${opts.protocol}/message`;
    this.key = opts.key;
    this.name = opts.name;
    this.spoolDir = opts.spoolDir;
    this.fetch = opts.fetch ?? globalThis.fetch;
    this.log = opts.log ?? (() => {});
    this.flushing = false;
  }

  /** Posts a message; returns MediLink's answer ({ ok, reply, outcomes … }). */
  async post(message) {
    const res = await this.fetch(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.key}`, "content-type": "text/plain; charset=utf-8" },
      body: message,
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401) throw Object.assign(new Error("unauthorized"), { permanent: true });
    const body = await res.json().catch(() => ({}));
    if (res.status >= 500) throw new Error(`server ${res.status}`);
    return body;
  }

  /**
   * Delivers a message. Results that cannot be delivered now are spooled;
   * a refused key is reported and never retried in a loop.
   */
  async deliver(message, { spool = true } = {}) {
    try {
      const answer = await this.post(message);
      this.log({
        level: answer.ok ? "info" : "warn",
        event: "delivered",
        analyzer: this.name,
        stored: answer.stored,
        error: answer.error,
      });
      void this.flush();
      return answer;
    } catch (e) {
      if (e.permanent) {
        this.log({ level: "error", event: "key_refused", analyzer: this.name });
        if (spool) await this.spool(message);
        return null;
      }
      this.log({
        level: "warn",
        event: "server_unreachable",
        analyzer: this.name,
        error: String(e.message ?? e),
      });
      if (spool) await this.spool(message);
      return null;
    }
  }

  async spool(message) {
    await mkdir(this.spoolDir, { recursive: true });
    const file = join(this.spoolDir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.msg`);
    await writeFile(`${file}.tmp`, message, "utf8");
    await rename(`${file}.tmp`, file);
    this.log({ level: "info", event: "spooled", analyzer: this.name });
  }

  /** Sends the spooled messages again, oldest first; stops at the first failure. */
  async flush() {
    if (this.flushing) return 0;
    this.flushing = true;
    let sent = 0;
    try {
      const files = (await readdir(this.spoolDir).catch(() => []))
        .filter((f) => f.endsWith(".msg"))
        .sort();
      for (const f of files) {
        const path = join(this.spoolDir, f);
        const message = await readFile(path, "utf8");
        try {
          await this.post(message);
        } catch {
          break;
        }
        await unlink(path);
        sent++;
      }
    } finally {
      this.flushing = false;
    }
    if (sent) this.log({ level: "info", event: "spool_flushed", analyzer: this.name, sent });
    return sent;
  }
}
