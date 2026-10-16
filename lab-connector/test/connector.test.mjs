// Tests of the lab connector, without an analyzer: links talking to each
// other in memory, a real TCP socket, a fake MediLink (fetch) and a fake
// network printer. Run with: npm test (in lab-connector/) or npm run test:connector.
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AstmLink,
  buildFrame,
  checksum,
  messageToFrames,
  parseFrame,
  ETX,
  ETB,
  ACK,
  NAK,
  ENQ,
  EOT,
} from "../src/astm-link.js";
import { MllpDecoder, encodeMllp } from "../src/mllp.js";
import { createChannel, isAstmQuery, isHl7Query, localAck } from "../src/channel.js";
import { startConnector, validateConfig } from "../src/connector.js";
import { printJob, sendRaw, startPrintAgent } from "../src/print-agent.js";

const KEY = "lab_abcdefghijklmnopqrstuvwxyz012345";

/** Two links wired back to back, with an optional hook on the bytes A → B. */
function pair(tamper = (b) => b) {
  let a, b;
  a = new AstmLink((buf) => setImmediate(() => b.feed(tamper(buf))), { timeoutMs: 2_000 });
  b = new AstmLink((buf) => setImmediate(() => a.feed(buf)), { timeoutMs: 2_000 });
  return { a, b };
}

test("checksum: sum of FN, text and ETX modulo 256, two hex digits", () => {
  assert.equal(checksum(1, "A", ETX), "75"); // 0x31 + 0x41 + 0x03
  assert.equal(checksum(0, "", ETB), "47"); // 0x30 + 0x17
});

test("frame: built and parsed back; a damaged frame is detected", () => {
  const f = buildFrame(3, "R|1|^^^GLU|5.5\r", true);
  const p = parseFrame(f);
  assert.deepEqual([p.fn, p.text, p.last, p.ok], [3, "R|1|^^^GLU|5.5\r", true, true]);
  const bad = Buffer.from(f);
  bad[5] = 0x58;
  assert.equal(parseFrame(bad).ok, false);
});

test("frames: one per record, long records split with ETB, numbers 1..7 then 0", () => {
  const long = `R|1|^^^X|${"9".repeat(500)}`;
  const frames = messageToFrames(`H|\\^&\r${long}\rL|1|N`).map(parseFrame);
  assert.equal(frames.length, 5); // H, 3 parts of R, L
  assert.deepEqual(
    frames.map((f) => f.fn),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    frames.map((f) => f.last),
    [true, false, false, true, true],
  );
  const many = messageToFrames(Array.from({ length: 9 }, (_, i) => `C|${i}`).join("\r")).map(
    parseFrame,
  );
  assert.deepEqual(
    many.map((f) => f.fn),
    [1, 2, 3, 4, 5, 6, 7, 0, 1],
  );
});

test("link: a message crosses the link and is rebuilt record by record", async () => {
  const { a, b } = pair();
  const msg = [
    "H|\\^&|||cobas",
    "P|1",
    "O|1|SMP-1||^^^GLU",
    `R|1|^^^GLU|${"5".repeat(300)}`,
    "L|1|N",
  ].join("\r");
  const got = new Promise((ok) => b.once("message", ok));
  await a.send(msg);
  assert.equal(await got, msg);
});

test("link: a corrupted frame is refused (NAK) and sent again", async () => {
  let damaged = false;
  const { a, b } = pair((buf) => {
    if (!damaged && buf[0] === 0x02 && buf.includes(0x52)) {
      damaged = true;
      const copy = Buffer.from(buf);
      copy[4] ^= 0x01;
      return copy;
    }
    return buf;
  });
  const naks = [];
  const origWrite = b.write;
  b.write = (buf) => {
    if (buf[0] === NAK) naks.push(buf);
    origWrite(buf);
  };
  const got = new Promise((ok) => b.once("message", ok));
  await a.send("H|\\^&\rR|1|^^^GLU|5.5\rL|1|N");
  assert.equal(await got, "H|\\^&\rR|1|^^^GLU|5.5\rL|1|N");
  assert.equal(damaged, true);
  assert.equal(naks.length, 1);
});

test("link: receiver answers ENQ with ACK and the frames one by one", () => {
  const out = [];
  const link = new AstmLink((b) => out.push(b[0]));
  const messages = [];
  link.on("message", (m) => messages.push(m));
  link.feed(Buffer.from([ENQ]));
  for (const f of messageToFrames("H|\\^&\rL|1|N")) link.feed(f);
  link.feed(Buffer.from([EOT]));
  assert.deepEqual(out, [ACK, ACK, ACK]);
  assert.deepEqual(messages, ["H|\\^&\rL|1|N"]);
  link.close();
});

test("mllp: messages split across chunks and glued together", () => {
  const d = new MllpDecoder();
  const got = [];
  d.on("message", (m) => got.push(m));
  const both = Buffer.concat([encodeMllp("MSH|1\rPID|1"), encodeMllp("MSH|2")]);
  d.feed(both.subarray(0, 7));
  d.feed(both.subarray(7));
  assert.deepEqual(got, ["MSH|1\rPID|1", "MSH|2"]);
});

test("queries are recognised; the local ACK accepts a spooled HL7 message", () => {
  assert.equal(isAstmQuery("1H|\\^&\r2Q|1|^SMP-1\r3L|1"), true);
  assert.equal(isAstmQuery("H|\\^&\rR|1|^^^GLU|5"), false);
  assert.equal(isHl7Query("MSH|^~\\&|A|B|C|D|2026||QBP^Q11|1|P|2.5.1"), true);
  const ack = localAck("MSH|^~\\&|ANA|LAB|ML|LAB|20261016||ORU^R01|M42|P|2.5.1");
  assert.match(ack, /\|ACK\^R01\^ACK\|/);
  assert.match(ack, /MSA\|AA\|M42/);
});

test("config: problems are listed in plain words", () => {
  assert.deepEqual(
    validateConfig({
      server: "https://x",
      analyzers: [
        { name: "A", protocol: "astm", key: KEY, transport: { type: "tcp-server", port: 5001 } },
      ],
    }),
    [],
  );
  const problems = validateConfig({
    server: "x",
    analyzers: [{ protocol: "hl7", key: "nope", transport: { type: "serial" } }],
  });
  assert.ok(problems.some((p) => p.startsWith("server")));
  assert.ok(problems.some((p) => p.includes(".key")));
  assert.ok(problems.some((p) => p.includes("serial port")));
});

function fakeMediLink(handler) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const { status = 200, body = {} } = await handler(url, init);
    return { status, json: async () => body };
  };
  return { fetch, calls };
}

test("end to end over TCP: results posted with the key, host query answered with the worklist", async () => {
  const worklist = "H|\\^&|||MEDILINK\rP|1|p1|||Benali^Amina\rO|1|SMP-1||^^^GLU|R\rL|1|N";
  const ml = fakeMediLink(async (_url, init) =>
    String(init.body).includes("Q|")
      ? { body: { ok: true, reply: worklist } }
      : { body: { ok: true, stored: 2 } },
  );
  const dir = await mkdtemp(join(tmpdir(), "connector-"));
  const conn = await startConnector(
    {
      server: "https://medilink.test/",
      analyzers: [
        {
          name: "cobas",
          protocol: "astm",
          key: KEY,
          transport: { type: "tcp-server", port: 0, host: "127.0.0.1" },
        },
      ],
    },
    { baseDir: dir, fetch: ml.fetch },
  );
  const port = conn.handles[0].port;
  const socket = net.connect({ port, host: "127.0.0.1" });
  await new Promise((ok) => socket.once("connect", ok));
  const analyzer = new AstmLink((b) => socket.write(b), { timeoutMs: 2_000 });
  socket.on("data", (d) => analyzer.feed(d));

  await analyzer.send("H|\\^&|||cobas\rP|1\rO|1|SMP-1||^^^GLU\rR|1|^^^GLU|5.5|mmol/L\rL|1|N");
  await new Promise((ok) => setTimeout(ok, 100));
  assert.equal(ml.calls[0].url, "https://medilink.test/api/public/lab/astm/message");
  assert.equal(ml.calls[0].init.headers.authorization, `Bearer ${KEY}`);
  assert.match(String(ml.calls[0].init.body), /R\|1\|\^\^\^GLU\|5\.5/);

  const answer = new Promise((ok) => analyzer.once("message", ok));
  await analyzer.send("H|\\^&|||cobas\rQ|1|^SMP-1||ALL\rL|1|N");
  assert.equal(await answer, worklist);

  analyzer.close();
  socket.destroy();
  await conn.stop();
});

test("spool: results kept on disk while MediLink is unreachable, sent later in order", async () => {
  let online = false;
  const ml = fakeMediLink(async () => {
    if (!online) throw new Error("ECONNREFUSED");
    return { body: { ok: true } };
  });
  const dir = await mkdtemp(join(tmpdir(), "spool-"));
  const ch = createChannel({ name: "hl7", protocol: "hl7", key: KEY }, () => {}, {
    server: "https://m.test",
    spoolDir: dir,
    fetch: ml.fetch,
  });
  await ch.relay.deliver("MSH|first");
  await ch.relay.deliver("MSH|second");
  assert.equal((await readdir(dir)).length, 2);
  online = true;
  assert.equal(await ch.relay.flush(), 2);
  assert.equal((await readdir(dir)).length, 0);
  const posted = ml.calls.slice(-2).map((c) => c.init.body);
  assert.deepEqual(posted, ["MSH|first", "MSH|second"]);
});

test("hl7 channel: results acknowledged by the connector when MediLink is down", async () => {
  const ml = fakeMediLink(async () => {
    throw new Error("offline");
  });
  const dir = await mkdtemp(join(tmpdir(), "hl7-"));
  const written = [];
  const ch = createChannel({ name: "h", protocol: "hl7", key: KEY }, (b) => written.push(b), {
    server: "https://m.test",
    spoolDir: dir,
    fetch: ml.fetch,
  });
  ch.feed(
    encodeMllp(
      "MSH|^~\\&|ANA|LAB|ML|LAB|20261016||ORU^R01|M7|P|2.5.1\rOBR|1||SMP-1\rOBX|1|NM|GLU||5",
    ),
  );
  await new Promise((ok) => setTimeout(ok, 50));
  const d = new MllpDecoder();
  const acks = [];
  d.on("message", (m) => acks.push(m));
  written.forEach((b) => d.feed(b));
  assert.match(acks[0], /MSA\|AA\|M7/);
  assert.equal((await readdir(dir)).length, 1);
});

test("print: raw bytes reach a network printer, copies repeated", async () => {
  const received = [];
  const printer = net.createServer((s) => {
    const chunks = [];
    s.on("data", (c) => chunks.push(c));
    s.on("end", () => received.push(Buffer.concat(chunks).toString()));
  });
  await new Promise((ok) => printer.listen(0, "127.0.0.1", ok));
  const port = printer.address().port;
  await printJob({
    payload_base64: Buffer.from("^XA^FDSMP-1^FS^XZ").toString("base64"),
    copies: 2,
    printer: { connection: "network", host: "127.0.0.1", port },
  });
  await new Promise((ok) => setTimeout(ok, 50));
  assert.deepEqual(received, ["^XA^FDSMP-1^FS^XZ", "^XA^FDSMP-1^FS^XZ"]);
  await assert.rejects(sendRaw({ host: "127.0.0.1", port: 1 }, Buffer.from("x"), 500));
  printer.close();
});

test("print agent: claims the jobs, prints them, reports each outcome", async () => {
  const sent = [];
  const ml = fakeMediLink(async (url) => {
    if (url.endsWith("/claim")) {
      return {
        body: {
          jobs: [
            {
              id: "j1",
              copies: 1,
              payload_base64: Buffer.from("ok").toString("base64"),
              printer: { connection: "network", host: "p", port: 9100 },
            },
            {
              id: "j2",
              copies: 1,
              payload_base64: "",
              printer: { connection: "system", name: "HP" },
            },
          ],
        },
      };
    }
    return { body: { ok: true } };
  });
  const agent = startPrintAgent(
    { server: "https://m.test", printAgent: { key: "lpa_x", intervalMs: 60_000 } },
    { fetch: ml.fetch, send: async (target, data) => sent.push([target.host, data.toString()]) },
  );
  await new Promise((ok) => setTimeout(ok, 50));
  agent.stop();
  assert.deepEqual(sent, [["p", "ok"]]);
  const reports = ml.calls
    .filter((c) => c.url.endsWith("/complete"))
    .map((c) => JSON.parse(c.init.body));
  assert.deepEqual(
    reports.map((r) => [r.id, r.ok]),
    [
      ["j1", true],
      ["j2", false],
    ],
  );
  assert.equal(ml.calls[0].init.headers.authorization, "Bearer lpa_x");
});
