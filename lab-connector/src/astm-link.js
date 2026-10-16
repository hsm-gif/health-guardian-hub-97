// ASTM E1381 / CLSI LIS1-A low-level link, the half-duplex protocol spoken by
// analyzers on a serial line or a TCP socket:
//
//   sender  ENQ ──────────────▶ receiver ACK (or NAK: busy)
//   sender  STX FN text ETB|ETX C1 C2 CR LF ──▶ ACK (NAK: send the frame again)
//   …one frame per record (records over 240 characters are split, ETB)…
//   sender  EOT                 (the link is idle again)
//
// FN is the frame number 1..7 then 0; C1 C2 the checksum, two uppercase hex
// digits of the sum of the bytes from FN to ETB/ETX included, modulo 256.
// The connector receives results and host queries, and sends worklists.
import { EventEmitter } from "node:events";

export const ENQ = 0x05;
export const ACK = 0x06;
export const NAK = 0x15;
export const EOT = 0x04;
export const STX = 0x02;
export const ETX = 0x03;
export const ETB = 0x17;
export const CR = 0x0d;
export const LF = 0x0a;

const MAX_TEXT = 240;
const MAX_RETRIES = 6;

/** Checksum of a frame: sum of FN, text and ETB/ETX, modulo 256, as "0A". */
export function checksum(fn, text, end) {
  let sum = String(fn).charCodeAt(0) + end;
  for (const b of Buffer.from(text, "latin1")) sum += b;
  return (sum % 256).toString(16).toUpperCase().padStart(2, "0");
}

/** One frame, ready to write. */
export function buildFrame(fn, text, last) {
  const end = last ? ETX : ETB;
  return Buffer.concat([
    Buffer.from([STX]),
    Buffer.from(`${fn}${text}`, "latin1"),
    Buffer.from([end]),
    Buffer.from(`${checksum(fn, text, end)}\r\n`, "latin1"),
  ]);
}

/**
 * Frames of a message: one record per frame, CR-terminated; a record longer
 * than 240 characters goes over several frames (ETB, then ETX on the last).
 */
export function messageToFrames(message) {
  const records = message.split(/\r\n|\r|\n/).filter(Boolean);
  const frames = [];
  let fn = 1;
  for (const record of records) {
    const text = `${record}\r`;
    for (let i = 0; i < text.length; i += MAX_TEXT) {
      const part = text.slice(i, i + MAX_TEXT);
      frames.push(buildFrame(fn, part, i + MAX_TEXT >= text.length));
      fn = (fn + 1) % 8;
    }
  }
  return frames;
}

/** Parses one frame (from STX to LF). */
export function parseFrame(buf) {
  if (buf[0] !== STX || buf.length < 7) return null;
  const endIdx = buf.findIndex((b, i) => i > 1 && (b === ETX || b === ETB));
  if (endIdx < 0) return null;
  const fn = Number(String.fromCharCode(buf[1]));
  const text = buf.subarray(2, endIdx).toString("latin1");
  const end = buf[endIdx];
  const given = buf
    .subarray(endIdx + 1, endIdx + 3)
    .toString("latin1")
    .toUpperCase();
  return {
    fn,
    text,
    last: end === ETX,
    ok: Number.isInteger(fn) && given === checksum(fn, text, end),
  };
}

/**
 * One end of the link. `write(buffer)` sends bytes to the analyzer; feed()
 * receives them. Emits "message" (the complete text, records separated by CR)
 * and "log" (events for the connector's log).
 */
export class AstmLink extends EventEmitter {
  constructor(write, { timeoutMs = 15_000 } = {}) {
    super();
    this.write = write;
    this.timeoutMs = timeoutMs;
    this.state = "idle"; // idle | receiving | sending
    this.buffer = Buffer.alloc(0);
    this.records = [];
    this.partial = "";
    this.expectedFn = 1;
    this.queue = [];
    this.waiter = null;
    this.timer = null;
  }

  /** Bytes from the analyzer. */
  feed(data) {
    this.buffer = Buffer.concat([this.buffer, data]);
    while (this.buffer.length) {
      const b = this.buffer[0];
      if (this.state === "sending") {
        // Only ACK, NAK or EOT matter while sending.
        this.buffer = this.buffer.subarray(1);
        if (b === ENQ && this.waiter?.kind === "enq") {
          // Contention: the analyzer has priority; send again later.
          this.resolveWaiter("contention");
          this.startReceiving();
        } else if (b === ACK || b === NAK || b === EOT) {
          this.resolveWaiter(b === ACK ? "ack" : b === NAK ? "nak" : "eot");
        }
        continue;
      }
      if (b === ENQ) {
        this.buffer = this.buffer.subarray(1);
        this.startReceiving();
        continue;
      }
      if (b === EOT) {
        this.buffer = this.buffer.subarray(1);
        if (this.state === "receiving") this.finishReceiving();
        continue;
      }
      if (b === STX) {
        const lf = this.buffer.indexOf(LF);
        if (lf < 0) return; // wait for the rest of the frame
        const frame = parseFrame(this.buffer.subarray(0, lf + 1));
        this.buffer = this.buffer.subarray(lf + 1);
        this.onFrame(frame);
        continue;
      }
      // Noise between frames (stray CR/LF): drop it.
      this.buffer = this.buffer.subarray(1);
    }
  }

  startReceiving() {
    this.state = "receiving";
    this.records = [];
    this.partial = "";
    this.expectedFn = 1;
    this.write(Buffer.from([ACK]));
    this.armTimeout(() => {
      this.emit("log", { level: "warn", event: "receive_timeout" });
      this.state = "idle";
      this.drain();
    });
  }

  onFrame(frame) {
    if (this.state !== "receiving") return;
    if (!frame || !frame.ok) {
      this.emit("log", { level: "warn", event: "bad_frame" });
      this.write(Buffer.from([NAK]));
      return;
    }
    // A repeated frame (our ACK was lost): acknowledge without keeping it twice.
    if (frame.fn === (this.expectedFn + 7) % 8) {
      this.write(Buffer.from([ACK]));
      return;
    }
    if (frame.fn !== this.expectedFn) {
      this.write(Buffer.from([NAK]));
      return;
    }
    this.expectedFn = (this.expectedFn + 1) % 8;
    this.partial += frame.text;
    if (frame.last) {
      this.records.push(this.partial.replace(/\r$/, ""));
      this.partial = "";
    }
    this.write(Buffer.from([ACK]));
    this.armTimeout(() => {
      this.emit("log", { level: "warn", event: "receive_timeout" });
      this.state = "idle";
      this.drain();
    });
  }

  finishReceiving() {
    this.clearTimeout();
    this.state = "idle";
    if (this.partial) this.records.push(this.partial.replace(/\r$/, ""));
    const message = this.records.join("\r");
    this.records = [];
    this.partial = "";
    if (message) this.emit("message", message);
    this.drain();
  }

  /** Queues a message for the analyzer (worklist); resolves once sent. */
  send(message) {
    return new Promise((resolve, reject) => {
      this.queue.push({ message, resolve, reject, attempts: 0 });
      this.drain();
    });
  }

  async drain() {
    if (this.state !== "idle" || !this.queue.length || this.draining) return;
    this.draining = true;
    const job = this.queue[0];
    try {
      const outcome = await this.transmit(job.message);
      if (outcome === "sent") {
        this.queue.shift();
        job.resolve();
      } else if (++job.attempts >= MAX_RETRIES) {
        this.queue.shift();
        job.reject(new Error(`astm: not sent (${outcome})`));
      }
    } finally {
      this.draining = false;
    }
    if (this.queue.length && this.state === "idle") {
      // After a refusal, the standard asks to wait before a new ENQ.
      setTimeout(() => this.drain(), job.attempts ? 1_000 : 0);
    }
  }

  async transmit(message) {
    this.state = "sending";
    this.write(Buffer.from([ENQ]));
    const answer = await this.wait("enq");
    if (answer === "contention") return "contention"; // now receiving
    if (answer !== "ack") {
      this.state = "idle";
      return answer;
    }
    for (const frame of messageToFrames(message)) {
      let tries = 0;
      for (;;) {
        this.write(frame);
        const a = await this.wait("frame");
        if (a === "ack") break;
        if (a === "eot" || a === "timeout" || ++tries >= MAX_RETRIES) {
          this.write(Buffer.from([EOT]));
          this.state = "idle";
          return a === "eot" ? "interrupted" : "failed";
        }
      }
    }
    this.write(Buffer.from([EOT]));
    this.state = "idle";
    return "sent";
  }

  wait(kind) {
    return new Promise((resolve) => {
      this.waiter = { kind, resolve };
      this.armTimeout(() => this.resolveWaiter("timeout"));
    });
  }

  resolveWaiter(value) {
    const w = this.waiter;
    this.waiter = null;
    this.clearTimeout();
    w?.resolve(value);
  }

  armTimeout(fn) {
    this.clearTimeout();
    this.timer = setTimeout(fn, this.timeoutMs);
    this.timer.unref?.();
  }

  clearTimeout() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  close() {
    this.clearTimeout();
    for (const job of this.queue.splice(0)) job.reject(new Error("astm: link closed"));
    this.resolveWaiter("timeout");
  }
}
