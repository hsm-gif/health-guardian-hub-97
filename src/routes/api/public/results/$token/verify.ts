import { createFileRoute } from "@tanstack/react-router";
import { setCookie } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hashPin } from "@/lib/lab-analyzer-auth.server";
import { loadMicroReport } from "@/lib/lab/micro";
import { LAB_SECTIONS } from "@/lib/lab/catalog-defaults";

export const Route = createFileRoute("/api/public/results/$token/verify")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const token = params.token;
        if (!token || token.length > 64) return new Response("Bad token", { status: 400 });

        let body: { pin?: string } = {};
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid body", { status: 400 });
        }
        const pin = (body.pin || "").trim();
        if (!/^\d{6}$/.test(pin)) return new Response("Invalid PIN format", { status: 400 });

        const { data: access } = await supabaseAdmin
          .from("lab_result_access")
          .select(
            "id,sample_id,pin_hash,pin_attempts,locked_until,expires_at,revoked_at,view_count",
          )
          .eq("access_token", token)
          .maybeSingle();
        if (!access || access.revoked_at) return new Response("Not found", { status: 404 });

        const now = new Date();
        if (new Date(access.expires_at) < now) return new Response("Expired", { status: 410 });
        if (access.locked_until && new Date(access.locked_until) > now)
          return new Response("Too many attempts", { status: 429 });

        const expected = await hashPin(pin, token);
        if (expected !== access.pin_hash) {
          const attempts = (access.pin_attempts ?? 0) + 1;
          const lockedUntil =
            attempts >= 5 ? new Date(now.getTime() + 30 * 60 * 1000).toISOString() : null;
          await supabaseAdmin
            .from("lab_result_access")
            .update({ pin_attempts: attempts, locked_until: lockedUntil })
            .eq("id", access.id);
          return new Response(
            JSON.stringify({ ok: false, attemptsLeft: Math.max(0, 5 - attempts) }),
            {
              status: 401,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        // Success
        await supabaseAdmin
          .from("lab_result_access")
          .update({
            pin_attempts: 0,
            locked_until: null,
            last_viewed_at: now.toISOString(),
            view_count: (access.view_count ?? 0) + 1,
          })
          .eq("id", access.id);

        // Session cookie valid 15 minutes — token+pinHash signature
        setCookie(`lr_${token}`, expected, {
          httpOnly: true,
          secure: true,
          sameSite: "strict",
          maxAge: 15 * 60,
          path: `/`,
        });

        const { data: sample } = await supabaseAdmin
          .from("lab_samples")
          .select("id,patient_name,collected_at,test_type,validated_at")
          .eq("id", access.sample_id)
          .maybeSingle();
        const { data: results } = await supabaseAdmin
          .from("lab_results")
          .select(
            "analyte,value,unit,ref_low,ref_high,ref_text,flag,status,observed_at,referral_id,test_id",
          )
          .eq("sample_id", access.sample_id)
          .eq("status", "final")
          .order("created_at", { ascending: true });

        // Results of a partner lab carry its name; the signed microbiology
        // report comes with them (L9).
        const referralIds = [
          ...new Set((results ?? []).map((r) => r.referral_id).filter((v): v is string => !!v)),
        ];
        const { data: referrals } = referralIds.length
          ? await supabaseAdmin
              .from("lab_referrals")
              .select("id,partner_name")
              .in("id", referralIds)
          : { data: [] };
        const partner = new Map((referrals ?? []).map((r) => [r.id, r.partner_name]));
        const micro = await loadMicroReport(supabaseAdmin, access.sample_id);
        // Family and order of each parameter, as on the lab's report (L11).
        const testIds = [
          ...new Set((results ?? []).map((r) => r.test_id).filter((v): v is string => !!v)),
        ];
        const { data: tests } = testIds.length
          ? await supabaseAdmin.from("lab_tests").select("id,section,position").in("id", testIds)
          : { data: [] };
        const place = new Map((tests ?? []).map((x) => [x.id, x]));
        const rank = (id: string | null) => {
          const x = id ? place.get(id) : undefined;
          const i = x ? LAB_SECTIONS.indexOf(x.section as (typeof LAB_SECTIONS)[number]) : -1;
          return (i < 0 ? LAB_SECTIONS.length : i) * 100000 + (x?.position ?? 0);
        };

        return Response.json({
          ok: true,
          sample,
          results: [...(results ?? [])]
            .sort((a, b) => rank(a.test_id) - rank(b.test_id))
            .map(({ referral_id, test_id, ...r }) => ({
              ...r,
              section: (test_id && place.get(test_id)?.section) || null,
              performed_by: referral_id ? (partner.get(referral_id) ?? null) : null,
            })),
          micro: micro
            ? { report: micro.report, isolates: micro.isolates.map(({ id: _id, ...i }) => i) }
            : null,
        });
      },
    },
  },
});
