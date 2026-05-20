import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const compareProducts = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({ ids: z.array(z.string().uuid()).min(1).max(4) })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { data: products, error } = await supabaseAdmin
      .from("supplier_products")
      .select(
        `id, name, description, unit_price, currency, stock, images,
         category, shop_category, sku, active, supplier_id,
         supplier:suppliers(name, city)`,
      )
      .in("id", data.ids)
      .eq("active", true);
    if (error) throw new Error(error.message);
    return { products: products ?? [] };
  });
