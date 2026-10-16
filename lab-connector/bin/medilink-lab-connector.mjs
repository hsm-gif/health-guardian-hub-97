#!/usr/bin/env node
// MediLink lab connector. Usage: node bin/medilink-lab-connector.mjs [config.json]
// Logs one JSON line per event on the standard output (redirect it to a file,
// or run it as a Windows service / systemd unit: see README.md).
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { startConnector } from "../src/connector.js";
import { startPrintAgent } from "../src/print-agent.js";

const configPath = resolve(process.argv[2] ?? "config.json");
const log = (e) => console.log(JSON.stringify({ at: new Date().toISOString(), ...e }));

let config;
try {
  config = JSON.parse(await readFile(configPath, "utf8"));
} catch (e) {
  console.error(`Cannot read ${configPath}: ${e.message}`);
  process.exit(1);
}

try {
  const connector = await startConnector(config, { baseDir: dirname(configPath), log });
  const agent = config.printAgent ? startPrintAgent(config, { log }) : null;
  log({
    level: "info",
    event: "started",
    analyzers: connector.handles.map((h) => h.analyzer),
    printAgent: !!agent,
  });
  const stop = async () => {
    log({ level: "info", event: "stopping" });
    agent?.stop();
    await connector.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
