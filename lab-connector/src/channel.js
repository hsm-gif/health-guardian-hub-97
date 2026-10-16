// One analyzer: its transport (serial or TCP), its protocol (ASTM or HL7) and
// its relay to MediLink. Results go up; worklists and acknowledgements come
// back down to the analyzer.
import { AstmLink } from "./astm-link.js";
import { MllpDecoder, encodeMllp } from "./mllp.js";
import { Relay } from "./relay.js";

/** An ASTM message containing a host query (Q record). */
export function isAstmQuery(message) {
  return /(^|\r)\d?Q\|/.test(message);
}

/** HL7 query (QBP). */
export function isHl7Query(message) {
  const msh = message.split(/\r|\n/).find((l) => l.startsWith("MSH"));
  return Boolean(msh && /\|QBP\^/.test(msh));
}

function hl7Stamp(date = new Date()) {
  const t = new Date(date.getTime() + 60 * 60_000); // Algeria, UTC+1
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(t.getUTCMinutes())}${p(t.getUTCSeconds())}`;
}

/**
 * Acknowledgement given by the connector itself when MediLink is unreachable
 * and the results were spooled: the analyzer must not resend them forever.
 */
export function localAck(message, now = new Date()) {
  const msh = (message.split(/\r|\n/).find((l) => l.startsWith("MSH")) ?? "MSH|^~\\&").split("|");
  const trigger = (msh[8] ?? "").split("^")[1] ?? "";
  return [
    `MSH|^~\\&|MEDILINK|LAB|${msh[2] ?? ""}|${msh[3] ?? ""}|${hl7Stamp(now)}||ACK^${trigger}^ACK|ACK${msh[9] ?? ""}|P|2.5.1`,
    `MSA|AA|${msh[9] ?? ""}`,
  ].join("\r");
}

/**
 * Wires a connection (anything with write(buffer)) to MediLink. Returns
 * { feed(data), close() } for the transport to call.
 */
export function createChannel(analyzer, write, { server, spoolDir, fetch, log = () => {} }) {
  const relay = new Relay({
    server,
    protocol: analyzer.protocol,
    key: analyzer.key,
    name: analyzer.name,
    spoolDir,
    fetch,
    log,
  });

  if (analyzer.protocol === "astm") {
    const link = new AstmLink(write, { timeoutMs: analyzer.timeoutMs ?? 15_000 });
    link.on("log", (e) => log({ ...e, analyzer: analyzer.name }));
    link.on("message", async (message) => {
      const query = isAstmQuery(message);
      log({
        level: "info",
        event: query ? "query_received" : "results_received",
        analyzer: analyzer.name,
      });
      const answer = await relay.deliver(message, { spool: !query });
      if (answer?.reply) {
        try {
          await link.send(answer.reply);
          log({ level: "info", event: "worklist_sent", analyzer: analyzer.name });
        } catch (e) {
          log({
            level: "warn",
            event: "worklist_not_sent",
            analyzer: analyzer.name,
            error: String(e.message ?? e),
          });
        }
      }
    });
    return {
      relay,
      feed: (d) => link.feed(d),
      send: (m) => link.send(m),
      close: () => link.close(),
    };
  }

  const decoder = new MllpDecoder();
  decoder.on("message", async (message) => {
    const query = isHl7Query(message);
    log({
      level: "info",
      event: query ? "query_received" : "results_received",
      analyzer: analyzer.name,
    });
    const answer = await relay.deliver(message, { spool: !query });
    const replies = answer?.reply
      ? String(answer.reply).split("\n").filter(Boolean)
      : query
        ? []
        : [localAck(message)];
    for (const r of replies) write(encodeMllp(r));
  });
  return {
    relay,
    feed: (d) => decoder.feed(d),
    send: async (m) => write(encodeMllp(m)),
    close: () => {},
  };
}
