import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const quoteSchema = z.object({
  total: z.number().min(0),
  currency: z.string().max(8).default("DZD"),
  valid_until: z.string().optional().nullable(),
  delivery_days: z.number().int().min(0).max(365).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  items: z
    .array(
      z.object({
        rfq_item_id: z.string().uuid(),
        unit_price: z.number().min(0),
        line_total: z.number().min(0),
        lead_time_days: z.number().int().min(0).max(365).optional().nullable(),
        notes: z.string().max(500).optional().nullable(),
      }),
    )
    .min(1),
});

export const Route = createFileRoute("/api/public/rfq/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const token = params.token;
        const { data: inv } = await supabaseAdmin
          .from("rfq_invitations")
          .select("*, rfq_requests(*), suppliers(id,name)")
          .eq("access_token", token)
          .maybeSingle();
        if (!inv) return new Response("Not found", { status: 404 });
        const rfq = (inv as any).rfq_requests;
        if (!rfq || rfq.status === "cancelled" || rfq.status === "closed") {
          return new Response("RFQ closed", { status: 410 });
        }
        const { data: items } = await supabaseAdmin
          .from("rfq_items")
          .select("*")
          .eq("rfq_id", rfq.id);
        if (!(inv as any).viewed_at) {
          await supabaseAdmin
            .from("rfq_invitations")
            .update({ viewed_at: new Date().toISOString(), status: "viewed" })
            .eq("id", (inv as any).id);
        }
        return Response.json({
          rfq: {
            id: rfq.id,
            title: rfq.title,
            rfq_number: rfq.rfq_number,
            deadline: rfq.deadline,
            currency: rfq.currency,
            notes: rfq.notes,
          },
          supplier: (inv as any).suppliers,
          items: items ?? [],
        });
      },
      POST: async ({ params, request }) => {
        const token = params.token;
        const body = quoteSchema.parse(await request.json());
        const { data: inv } = await supabaseAdmin
          .from("rfq_invitations")
          .select("id, rfq_id, supplier_id, status")
          .eq("access_token", token)
          .maybeSingle();
        if (!inv) return new Response("Not found", { status: 404 });
        if ((inv as any).status === "submitted")
          return new Response("Already submitted", { status: 409 });

        const { data: quote, error } = await supabaseAdmin
          .from("rfq_quotes")
          .upsert(
            {
              rfq_id: (inv as any).rfq_id,
              supplier_id: (inv as any).supplier_id,
              invitation_id: (inv as any).id,
              total: body.total,
              currency: body.currency,
              valid_until: body.valid_until ?? null,
              delivery_days: body.delivery_days ?? null,
              notes: body.notes ?? null,
              status: "submitted",
            },
            { onConflict: "rfq_id,supplier_id" },
          )
          .select("id")
          .single();
        if (error) return new Response(error.message, { status: 400 });

        await supabaseAdmin
          .from("rfq_quote_items")
          .delete()
          .eq("quote_id", (quote as any).id);
        await supabaseAdmin.from("rfq_quote_items").insert(
          body.items.map((i) => ({
            quote_id: (quote as any).id,
            ...i,
          })),
        );
        await supabaseAdmin
          .from("rfq_invitations")
          .update({
            status: "submitted",
            responded_at: new Date().toISOString(),
          })
          .eq("id", (inv as any).id);
        return Response.json({ ok: true, quote_id: (quote as any).id });
      },
    },
  },
});
