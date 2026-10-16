// HTTP side of analyzer communication (docs/LABORATOIRE-PLAN.md, L3). The lab
// connector (lab-connector/) speaks ASTM or HL7 with the analyzer over serial
// or TCP, and posts each complete message here with the analyzer's key. The
// answer carries `reply`: the protocol text to send back to the analyzer
// (worklist for a host query, HL7 acknowledgement), or null.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyAnalyzerKey, type AnalyzerIdentity } from "@/lib/lab-analyzer-auth.server";
import { clientIp } from "./net";
import { raiseCriticalAlerts } from "./critical.server";
import { buildAstmOrders, parseAstmMessage } from "./astm";
import { buildAck, buildOml, oruSpecimens, parseHl7Message, queryContainerIds } from "./hl7";
import {
  buildWorklist,
  ingestResults,
  type IncomingSpecimen,
  type SpecimenOutcome,
} from "./ingest";

const MAX_BYTES = 500_000;

type Handled = {
  kind: "results" | "query" | "other";
  outcomes: SpecimenOutcome[];
  reply: string | null;
  replyKind: "worklist" | "ack" | null;
  error: string | null;
};

async function handleAstm(analyzer: AnalyzerIdentity, raw: string): Promise<Handled> {
  const msg = parseAstmMessage(raw);
  if (msg.queries.length) {
    const ids = msg.queries.flatMap((q) => q.specimenIds);
    const list = await buildWorklist(supabaseAdmin, analyzer, ids);
    const found = list.filter((e) => e.found && e.tests.length);
    const reply = buildAstmOrders(
      found.map((e) => ({
        specimenId: e.specimenId,
        patientId: e.patientId,
        lastName: e.lastName,
        firstName: e.firstName,
        birthDate: e.birthDate,
        sex: e.sex,
        priority: e.priority,
        collectedAt: e.collectedAt,
        testCodes: e.tests.map((t) => t.code),
      })),
      { receiver: msg.sender ?? "" },
    );
    return { kind: "query", outcomes: [], reply, replyKind: "worklist", error: null };
  }
  const specimens: IncomingSpecimen[] = msg.patients.flatMap((p) =>
    p.orders.map((o) => ({
      specimenId: o.specimenId,
      altSpecimenId: o.instrumentSpecimenId,
      results: o.results,
    })),
  );
  if (!specimens.some((s) => s.results.length)) {
    return { kind: "other", outcomes: [], reply: null, replyKind: null, error: "no_results" };
  }
  const outcomes = await ingestResults(supabaseAdmin, analyzer, specimens);
  await raiseCriticalAlerts(outcomes.flatMap((o) => o.critical));
  return { kind: "results", outcomes, reply: null, replyKind: null, error: null };
}

async function handleHl7(analyzer: AnalyzerIdentity, raw: string): Promise<Handled> {
  const msg = parseHl7Message(raw);
  const to = { app: msg.sendingApp, facility: msg.sendingFacility };
  if (msg.type.startsWith("QBP")) {
    const ids = queryContainerIds(msg);
    const list = await buildWorklist(supabaseAdmin, analyzer, ids);
    const reply = list
      .map((e, i) =>
        buildOml(
          {
            specimenId: e.specimenId,
            patientId: e.patientId,
            lastName: e.lastName,
            firstName: e.firstName,
            birthDate: e.birthDate,
            sex: e.sex,
            priority: e.priority,
            tests: e.tests.map((t) => ({ code: t.code, name: t.name })),
          },
          to,
          `${msg.controlId}-${i + 1}`.slice(0, 20),
        ),
      )
      .join("\n");
    return {
      kind: "query",
      outcomes: [],
      reply: reply || buildAck(msg, true),
      replyKind: "worklist",
      error: null,
    };
  }
  if (!msg.type.startsWith("ORU")) {
    return {
      kind: "other",
      outcomes: [],
      reply: buildAck(msg, false, "unsupported message"),
      replyKind: "ack",
      error: "unsupported",
    };
  }
  const specimens: IncomingSpecimen[] = oruSpecimens(msg).map((s) => ({
    specimenId: s.specimenId,
    results: s.observations,
  }));
  const outcomes = await ingestResults(supabaseAdmin, analyzer, specimens);
  await raiseCriticalAlerts(outcomes.flatMap((o) => o.critical));
  const failed = outcomes.filter((o) => o.outcome !== "stored");
  const text = failed.map((o) => `${o.specimenId}: ${o.outcome}`).join("; ");
  return {
    kind: "results",
    outcomes,
    reply: buildAck(msg, failed.length === 0, text),
    replyKind: "ack",
    error: null,
  };
}

/** Handles one message posted by the connector (or an analyzer speaking HTTP). */
export async function handleAnalyzerRequest(
  request: Request,
  protocol: "astm" | "hl7",
): Promise<Response> {
  const ip = clientIp(request.headers.get("x-forwarded-for"));
  const analyzer = await verifyAnalyzerKey(request.headers.get("authorization"), ip);
  if (!analyzer || analyzer.protocol !== protocol) {
    return new Response("Unauthorized", { status: 401 });
  }
  const raw = await request.text();
  if (!raw || raw.length > MAX_BYTES) {
    return Response.json({ ok: false, error: "invalid_payload" }, { status: 400 });
  }

  let handled: Handled;
  try {
    handled =
      protocol === "astm" ? await handleAstm(analyzer, raw) : await handleHl7(analyzer, raw);
  } catch (e) {
    handled = {
      kind: "other",
      outcomes: [],
      reply: null,
      replyKind: null,
      error: e instanceof Error ? e.message.slice(0, 300) : "error",
    };
  }

  const stored = handled.outcomes.filter((o) => o.outcome === "stored");
  const status = handled.error
    ? "error"
    : handled.outcomes.some((o) => o.outcome !== "stored")
      ? "partial"
      : "processed";
  await supabaseAdmin.from("lab_analyzer_messages").insert({
    analyzer_id: analyzer.id,
    protocol,
    direction: "in",
    kind: handled.kind,
    raw_payload: raw.slice(0, MAX_BYTES),
    parsed: { outcomes: handled.outcomes },
    status,
    error:
      handled.error ??
      (handled.outcomes
        .filter((o) => o.outcome !== "stored" || o.unmapped.length)
        .map(
          (o) =>
            `${o.specimenId}: ${o.outcome}${o.unmapped.length ? ` (${o.unmapped.join(", ")})` : ""}`,
        )
        .join("; ") ||
        null),
    ip,
  });
  if (handled.reply && handled.replyKind) {
    await supabaseAdmin.from("lab_analyzer_messages").insert({
      analyzer_id: analyzer.id,
      protocol,
      direction: "out",
      kind: handled.replyKind,
      raw_payload: handled.reply,
      status: "sent",
      ip,
    });
  }
  return Response.json(
    {
      ok: !handled.error,
      error: handled.error,
      stored: stored.reduce((n, o) => n + o.stored, 0),
      outcomes: handled.outcomes,
      reply: handled.reply,
    },
    { status: handled.error ? 400 : 200 },
  );
}
