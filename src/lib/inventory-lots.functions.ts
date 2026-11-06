import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const addLot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        inventory_id: z.string().uuid(),
        clinic_id: z.string().uuid(),
        lot_number: z.string().min(1).max(120),
        expiry_date: z.string().optional().nullable(),
        quantity: z.number().positive(),
        unit_cost: z.number().min(0).default(0),
        supplier_id: z.string().uuid().optional().nullable(),
        purchase_order_id: z.string().uuid().optional().nullable(),
        notes: z.string().max(500).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: lot, error } = await supabase
      .from("inventory_lots")
      .insert({
        inventory_id: data.inventory_id,
        clinic_id: data.clinic_id,
        lot_number: data.lot_number,
        expiry_date: data.expiry_date ?? null,
        quantity: data.quantity,
        unit_cost: data.unit_cost,
        supplier_id: data.supplier_id ?? null,
        purchase_order_id: data.purchase_order_id ?? null,
        notes: data.notes ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("inventory_movements").insert({
      inventory_id: data.inventory_id,
      lot_id: lot!.id,
      clinic_id: data.clinic_id,
      movement_type: "in",
      quantity: data.quantity,
      reason: "Réception lot",
      created_by: userId,
    });
    return { id: lot!.id };
  });

export const consumeLot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        inventory_id: z.string().uuid(),
        clinic_id: z.string().uuid(),
        quantity: z.number().positive(),
        reason: z.string().max(255).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // FIFO by expiry then received_at
    const { data: lots } = await supabase
      .from("inventory_lots")
      .select("id, quantity, expiry_date, lot_number")
      .eq("inventory_id", data.inventory_id)
      .gt("quantity", 0)
      .order("expiry_date", { ascending: true, nullsFirst: false })
      .order("received_at", { ascending: true });

    let remaining = data.quantity;
    const moves: any[] = [];
    for (const l of (lots ?? []) as any[]) {
      if (remaining <= 0) break;
      const take = Math.min(Number(l.quantity), remaining);
      const { error: upErr } = await supabase
        .from("inventory_lots")
        .update({ quantity: Number(l.quantity) - take })
        .eq("id", l.id);
      if (upErr) throw new Error(upErr.message);
      moves.push({
        inventory_id: data.inventory_id,
        lot_id: l.id,
        clinic_id: data.clinic_id,
        movement_type: "out",
        quantity: take,
        reason: data.reason ?? "Sortie stock",
        created_by: userId,
      });
      remaining -= take;
    }
    if (remaining > 0) throw new Error(`Stock insuffisant (manque ${remaining})`);
    if (moves.length) await supabase.from("inventory_movements").insert(moves);
    return { ok: true, consumed: data.quantity };
  });

export const adjustLot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        lot_id: z.string().uuid(),
        new_quantity: z.number().min(0),
        reason: z.string().max(255).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: lot } = await supabase
      .from("inventory_lots")
      .select("inventory_id, clinic_id, quantity")
      .eq("id", data.lot_id)
      .single();
    if (!lot) throw new Error("Lot introuvable");
    const delta = data.new_quantity - Number((lot as any).quantity);
    await supabase
      .from("inventory_lots")
      .update({ quantity: data.new_quantity })
      .eq("id", data.lot_id);
    await supabase.from("inventory_movements").insert({
      inventory_id: (lot as any).inventory_id,
      lot_id: data.lot_id,
      clinic_id: (lot as any).clinic_id,
      movement_type: "adjust",
      quantity: delta,
      reason: data.reason ?? "Ajustement",
      created_by: userId,
    });
    return { ok: true };
  });

export const listLots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        inventory_id: z.string().uuid().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let q = supabase
      .from("inventory_lots")
      .select("*, clinic_inventory(name, unit), suppliers(name)")
      .eq("clinic_id", data.clinic_id)
      .order("expiry_date", { ascending: true, nullsFirst: false });
    if (data.inventory_id) q = q.eq("inventory_id", data.inventory_id);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listMovements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        inventory_id: z.string().uuid().optional(),
        limit: z.number().int().min(1).max(500).default(100),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let q = supabase
      .from("inventory_movements")
      .select("*, clinic_inventory(name, unit), inventory_lots(lot_number, expiry_date)")
      .eq("clinic_id", data.clinic_id)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.inventory_id) q = q.eq("inventory_id", data.inventory_id);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const scanExpiry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("scan_inventory_expiry" as any);
    if (error) throw new Error(error.message);
    return { generated: data ?? 0 };
  });
