import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const listTemplates = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await supabaseAdmin
    .from("storefront_templates")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  return { templates: data ?? [] };
});

export const applyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        storefrontId: z.string().uuid(),
        slug: z.string().min(1).max(64),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: tpl } = await supabaseAdmin
      .from("storefront_templates")
      .select("slug, theme, layout")
      .eq("slug", data.slug)
      .eq("is_active", true)
      .maybeSingle();
    if (!tpl) throw new Response("template_not_found", { status: 404 });

    const { data: sf } = await supabaseAdmin
      .from("storefronts")
      .select("id, owner_id, template")
      .eq("id", data.storefrontId)
      .maybeSingle();
    if (!sf || sf.owner_id !== context.userId)
      throw new Response("forbidden", { status: 403 });

    const allowedTemplates = ["classic", "bold", "clinical", "pharma", "minimal"];
    const templateValue = allowedTemplates.includes(tpl.slug) ? tpl.slug : "classic";

    const { data: updated, error } = await supabaseAdmin
      .from("storefronts")
      .update({
        template: templateValue,
        template_slug: tpl.slug,
        theme: tpl.theme as never,
      })
      .eq("id", data.storefrontId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { storefront: updated };
  });
