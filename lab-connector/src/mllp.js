// MLLP, the framing of HL7 v2 over TCP: <VT> message <FS><CR>.
import { EventEmitter } from "node:events";

export const VT = 0x0b;
export const FS = 0x1c;
export const CR = 0x0d;

export function encodeMllp(message) {
  return Buffer.concat([Buffer.from([VT]), Buffer.from(message, "utf8"), Buffer.from([FS, CR])]);
}

/** Splits a byte stream into HL7 messages; emits "message". */
export class MllpDecoder extends EventEmitter {
  constructor() {
    super();
    this.buffer = Buffer.alloc(0);
  }

  feed(data) {
    this.buffer = Buffer.concat([this.buffer, data]);
    for (;;) {
      const start = this.buffer.indexOf(VT);
      if (start < 0) {
        this.buffer = Buffer.alloc(0);
        return;
      }
      const end = this.buffer.indexOf(FS, start);
      if (end < 0) {
        this.buffer = this.buffer.subarray(start);
        return;
      }
      const message = this.buffer.subarray(start + 1, end).toString("utf8");
      // Skip the trailing CR when it is there.
      this.buffer = this.buffer.subarray(this.buffer[end + 1] === CR ? end + 2 : end + 1);
      if (message.trim()) this.emit("message", message);
    }
  }
}
