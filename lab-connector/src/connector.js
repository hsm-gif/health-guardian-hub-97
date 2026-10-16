// The connector: one channel per analyzer of config.json, a periodic retry of
// the spooled results, and (optionally) the print agent of shared printers.
import { join } from "node:path";
import { createChannel } from "./channel.js";
import { startTransport } from "./transports.js";

/** Checks a configuration and returns the list of problems (empty when valid). */
export function validateConfig(config) {
  const problems = [];
  if (!config || typeof config !== "object") return ["config: not an object"];
  if (!/^https?:\/\//.test(config.server ?? ""))
    problems.push("server: an http(s) address is required");
  const analyzers = config.analyzers ?? [];
  if (!Array.isArray(analyzers)) problems.push("analyzers: must be a list");
  analyzers.forEach((a, i) => {
    const at = `analyzers[${i}]`;
    if (!a.name) problems.push(`${at}.name: required`);
    if (!["astm", "hl7"].includes(a.protocol)) problems.push(`${at}.protocol: "astm" or "hl7"`);
    if (!/^lab_[A-Za-z0-9]{20,}$/.test(a.key ?? ""))
      problems.push(`${at}.key: the key shown by MediLink (lab_…)`);
    const t = a.transport ?? {};
    if (t.type === "tcp-server" || t.type === "tcp-client") {
      if (!Number.isInteger(t.port) || t.port < 0 || t.port > 65535)
        problems.push(`${at}.transport.port: 0–65535`);
      if (t.type === "tcp-client" && !t.host) problems.push(`${at}.transport.host: required`);
    } else if (t.type === "serial") {
      if (!t.path) problems.push(`${at}.transport.path: e.g. COM3 or /dev/ttyUSB0`);
      if (a.protocol === "hl7")
        problems.push(`${at}: HL7 runs over TCP (MLLP), not over a serial port`);
    } else {
      problems.push(`${at}.transport.type: "tcp-server", "tcp-client" or "serial"`);
    }
  });
  return problems;
}

/** Starts every analyzer; returns { channels, handles, stop() }. */
export async function startConnector(config, { baseDir, fetch, log = () => {} } = {}) {
  const problems = validateConfig(config);
  if (problems.length) throw new Error(`invalid configuration:\n- ${problems.join("\n- ")}`);
  const spoolRoot = join(baseDir ?? process.cwd(), config.spoolDir ?? "spool");
  const handles = [];
  const relays = [];
  for (const analyzer of config.analyzers) {
    const spoolDir = join(spoolRoot, analyzer.name.replace(/[^A-Za-z0-9_-]+/g, "_"));
    let lastRelay = null;
    const handle = await startTransport(
      analyzer.transport,
      (write) => {
        const ch = createChannel(analyzer, write, { server: config.server, spoolDir, fetch, log });
        lastRelay = ch.relay;
        relays.push(ch.relay);
        return ch;
      },
      (e) => log({ ...e, analyzer: analyzer.name }),
    );
    handles.push({ analyzer: analyzer.name, ...handle, relay: () => lastRelay });
  }
  // Spooled results are retried every minute.
  const timer = setInterval(() => relays.forEach((r) => void r.flush()), config.retryMs ?? 60_000);
  timer.unref?.();
  return {
    handles,
    stop: async () => {
      clearInterval(timer);
      await Promise.all(handles.map((h) => h.close()));
    },
  };
}
