import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listMyTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("support_tickets")
      .select("*")
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        subject: z.string().min(3).max(200),
        category: z.string().max(40).default("general"),
        priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
        body: z.string().min(3).max(5000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: t, error } = await context.supabase
      .from("support_tickets")
      .insert({
        user_id: context.userId,
        subject: data.subject,
        category: data.category,
        priority: data.priority,
      })
      .select("id")
      .single();
    if (error || !t) throw new Error(error?.message ?? "create_failed");
    await context.supabase
      .from("ticket_messages")
      .insert({ ticket_id: t.id, author_id: context.userId, body: data.body });
    return { id: t.id };
  });

export const listTicketMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ ticket_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("ticket_messages")
      .select("*")
      .eq("ticket_id", data.ticket_id)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const replyTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ ticket_id: z.string().uuid(), body: z.string().min(1).max(5000) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("ticket_messages")
      .insert({ ticket_id: data.ticket_id, author_id: context.userId, body: data.body });
    if (error) throw new Error(error.message);
    await context.supabase
      .from("support_tickets")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.ticket_id);
    return { ok: true };
  });
