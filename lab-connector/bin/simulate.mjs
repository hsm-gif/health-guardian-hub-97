#!/usr/bin/env node
// Analyzer simulator, to try the connector without an instrument.
//   node bin/simulate.mjs --port 5001 --specimen SMP-261016-AB12          ASTM results
//   node bin/simulate.mjs --port 5001 --specimen SMP-261016-AB12 --query  ASTM host query
//   node bin/simulate.mjs --port 2575 --protocol hl7 --specimen SMP-…    HL7 ORU^R01
// It connects to the connector's tcp-server port, like a real analyzer.
import net from "node:net";
import { AstmLink } from "../src/astm-link.js";
import { MllpDecoder, encodeMllp } from "../src/mllp.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const port = Number(opt("port", "5001"));
const host = opt("host", "127.0.0.1");
const protocol = opt("protocol", "astm");
const specimen = opt("specimen", "SMP-TEST-0001");
const query = args.includes("--query");

const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);

const socket = net.connect({ host, port }, async () => {
  if (protocol === "hl7") {
    const decoder = new MllpDecoder();
    decoder.on("message", (m) => {
      console.log(`<< ${m.replace(/\r/g, "\n   ")}`);
      socket.end();
    });
    socket.on("data", (d) => decoder.feed(d));
    const msg = query
      ? [
          `MSH|^~\\&|SIMULATOR|LAB|MEDILINK|LAB|${stamp}||QBP^Q11^QBP_Q11|Q${stamp}|P|2.5.1`,
          `QPD|WOS^Work Order Step^IHELAW|Q${stamp}|${specimen}`,
          "RCP|I||R",
        ]
      : [
          `MSH|^~\\&|SIMULATOR|LAB|MEDILINK|LAB|${stamp}||ORU^R01^ORU_R01|M${stamp}|P|2.5.1`,
          `OBR|1||${specimen}|GLU^Glucose`,
          `OBX|1|NM|GLU^Glucose||5.5|mmol/L|3.9-6.1|N|||F|||${stamp}`,
          `OBX|2|NM|CREA^Creatinine||9.8|mg/L|6-12|N|||F|||${stamp}`,
        ];
    console.log(`>> ${msg.join("\n   ")}`);
    socket.write(encodeMllp(msg.join("\r")));
    return;
  }

  const link = new AstmLink((b) => socket.write(b));
  socket.on("data", (d) => link.feed(d));
  link.on("message", (m) => {
    console.log(`<< ${m.replace(/\r/g, "\n   ")}`);
    socket.end();
  });
  const msg = query
    ? ["H|\\^&|||SIMULATOR^1.0", `Q|1|^${specimen}||ALL||||||||O`, "L|1|N"]
    : [
        `H|\\^&|||SIMULATOR^1.0|||||host||P|1|${stamp}`,
        "P|1",
        `O|1|${specimen}||^^^GLU\\^^^CREA|R`,
        `R|1|^^^GLU|5.5|mmol/L|3.9-6.1|N||F||||${stamp}`,
        `R|2|^^^CREA|9.8|mg/L|6-12|N||F||||${stamp}`,
        "L|1|N",
      ];
  console.log(`>> ${msg.join("\n   ")}`);
  await link.send(msg.join("\r"));
  console.log("sent");
  if (!query) setTimeout(() => socket.end(), 500);
});
socket.on("error", (e) => {
  console.error(`connection failed: ${e.message}`);
  process.exit(1);
});
