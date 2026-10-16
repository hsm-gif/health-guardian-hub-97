// HTTP side of shared printing (docs/LABORATOIRE-PLAN.md, L5): the print
// agent of a workstation (lab connector, desktop app) takes the queued jobs
// of the printers it serves, then reports each outcome. It authenticates with
// its own key ("lpa_…"), limited to its lab and, when set, to its address.
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sha256Hex } from "@/lib/lab-analyzer-auth.server";
import { clientIp, ipAllowed } from "./net";

type Agent = { id: string; clinic_id: string };

async function verifyAgent(request: Request): Promise<Agent | null> {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^lpa_[A-Za-z0-9]{20,}$/.test(token)) return null;
  const { data } = await supabaseAdmin
    .from("lab_print_agents")
    .select("id,clinic_id,active,allowed_ip")
    .eq("key_hash", await sha256Hex(token))
    .maybeSingle();
  if (!data || !data.active) return null;
  if (
    !ipAllowed(
      clientIp(request.headers.get("x-forwarded-for")),
      (data.allowed_ip as string | null) ?? null,
    )
  ) {
    return null;
  }
  await supabaseAdmin
    .from("lab_print_agents")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", data.id);
  return { id: data.id, clinic_id: data.clinic_id };
}

/** POST /api/public/lab/print-agent/claim → { jobs } */
export async function handleClaim(request: Request): Promise<Response> {
  const agent = await verifyAgent(request);
  if (!agent) return new Response("Unauthorized", { status: 401 });
  const { data: jobs, error } = await supabaseAdmin.rpc("claim_lab_print_jobs", {
    _agent_id: agent.id,
    _limit: 10,
  });
  if (error) return Response.json({ jobs: [], error: "claim_failed" }, { status: 500 });
  const list = (jobs ?? []) as {
    id: string;
    printer_id: string;
    kind: string;
    payload: string;
    copies: number;
  }[];
  if (!list.length) return Response.json({ jobs: [] });
  const { data: printers } = await supabaseAdmin
    .from("lab_printers")
    .select(
      "id,name,kind,language,connection,host,port,device,system_name,label_width_mm,label_height_mm,dpi",
    )
    .in(
      "id",
      list.map((j) => j.printer_id),
    )
    .eq("clinic_id", agent.clinic_id);
  const byId = new Map((printers ?? []).map((p) => [p.id, p]));
  return Response.json({
    jobs: list
      .filter((j) => byId.has(j.printer_id))
      .map((j) => {
        const p = byId.get(j.printer_id)!;
        return {
          id: j.id,
          kind: j.kind,
          copies: j.copies,
          ...(p.language === "html" ? { html: j.payload } : { payload_base64: j.payload }),
          printer: {
            name: p.name,
            language: p.language,
            connection: p.connection,
            host: p.host,
            port: p.port,
            device: p.device,
            system_name: p.system_name,
            width_mm: p.label_width_mm,
            height_mm: p.label_height_mm,
            dpi: p.dpi,
          },
        };
      }),
  });
}

const completeSchema = z.object({
  id: z.string().uuid(),
  ok: z.boolean(),
  error: z.string().max(300).nullable().optional(),
});

/** POST /api/public/lab/print-agent/complete { id, ok, error } */
export async function handleComplete(request: Request): Promise<Response> {
  const agent = await verifyAgent(request);
  if (!agent) return new Response("Unauthorized", { status: 401 });
  const parsed = completeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ ok: false, error: "invalid_payload" }, { status: 400 });
  const { id, ok, error } = parsed.data;
  // Only a job this agent claimed, still in progress.
  await supabaseAdmin
    .from("lab_print_jobs")
    .update({
      status: ok ? "done" : "failed",
      error: ok ? null : (error ?? "failed"),
      done_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("agent_id", agent.id)
    .eq("status", "printing");
  return Response.json({ ok: true });
}
