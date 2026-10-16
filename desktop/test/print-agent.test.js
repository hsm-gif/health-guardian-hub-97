"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { DesktopPrintAgent, printJob, isAgentKey } = require("../src/core/print-agent");

function fakeServer(jobs) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("/claim"))
      return { status: 200, json: async () => ({ jobs: jobs.splice(0) }) };
    return { status: 200, json: async () => ({ ok: true }) };
  };
  return { fetch, calls };
}

test("driver printer: the HTML is printed silently on the named printer, card size kept", async () => {
  const printed = [];
  await printJob(
    {
      kind: "blood_card",
      copies: 2,
      html: "<p>A+</p>",
      printer: {
        connection: "system",
        system_name: "Evolis Primacy",
        kind: "card",
        width_mm: 85.6,
        height_mm: 54,
      },
    },
    { printHtml: async (html, opts) => printed.push([html, opts]) },
  );
  assert.equal(printed.length, 2);
  assert.deepEqual(printed[0][1], { deviceName: "Evolis Primacy", widthMm: 85.6, heightMm: 54 });
});

test("network printer: raw bytes sent to its port", async () => {
  const sent = [];
  await printJob(
    {
      copies: 1,
      payload_base64: Buffer.from("^XA^XZ").toString("base64"),
      printer: { connection: "network", host: "10.0.0.9", port: 9100 },
    },
    {
      printHtml: async () => {},
      send: async (target, data) => sent.push([target, data.toString()]),
    },
  );
  assert.deepEqual(sent, [[{ host: "10.0.0.9", port: 9100 }, "^XA^XZ"]]);
});

test("agent: claims, prints, reports each outcome, then stops", async () => {
  const jobs = [
    {
      id: "j1",
      kind: "document",
      html: "<p>x</p>",
      printer: { connection: "system", system_name: "HP" },
    },
    { id: "j2", kind: "test", printer: { connection: "device", device: "/dev/usb/lp0" } },
  ];
  const server = fakeServer(jobs);
  const statuses = [];
  const agent = new DesktopPrintAgent({
    server: "https://m.test/",
    key: "lpa_abcdefghijklmnopqrstuvwxyz",
    fetch: server.fetch,
    printHtml: async () => {},
    intervalMs: 60_000,
    onStatus: (s) => statuses.push(s),
  });
  agent.start();
  await new Promise((ok) => setTimeout(ok, 30));
  agent.stop();
  const reports = server.calls
    .filter((c) => c.url.endsWith("/complete"))
    .map((c) => JSON.parse(c.init.body));
  assert.deepEqual(
    reports.map((r) => [r.id, r.ok]),
    [
      ["j1", true],
      ["j2", false],
    ],
  );
  assert.equal(server.calls[0].url, "https://m.test/api/public/lab/print-agent/claim");
  assert.equal(server.calls[0].init.headers.authorization, "Bearer lpa_abcdefghijklmnopqrstuvwxyz");
  assert.equal(statuses.at(-1).state, "stopped");
  assert.equal(statuses.find((s) => s.printed === 1)?.printed, 1);
});

test("agent: a refused key is reported, not retried in a tight loop", async () => {
  const statuses = [];
  const agent = new DesktopPrintAgent({
    server: "https://m.test",
    key: "lpa_x",
    fetch: async () => ({ status: 401, json: async () => ({}) }),
    printHtml: async () => {},
    intervalMs: 60_000,
    onStatus: (s) => statuses.push(s.state),
  });
  agent.start();
  await new Promise((ok) => setTimeout(ok, 20));
  agent.stop();
  assert.ok(statuses.includes("key_refused"));
});

test("agent keys are recognised", () => {
  assert.equal(isAgentKey("lpa_abcdefghijklmnopqrstuvwxyz012345"), true);
  assert.equal(isAgentKey("lab_abcdefghijklmnopqrstuvwxyz012345"), false);
  assert.equal(isAgentKey(""), false);
});
