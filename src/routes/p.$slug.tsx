import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { getStorefrontBySlug } from "@/lib/storefronts.functions";
import { StorefrontView } from "@/components/storefronts/StorefrontView";

export const Route = createFileRoute("/p/$slug")({
  component: PublicStorefrontPage,
  head: ({ params }) => ({
    meta: [
      { title: `Boutique — ${params.slug}` },
      { name: "description", content: "Landing page Lovable Santé" },
    ],
  }),
});

type Data = Awaited<ReturnType<typeof getStorefrontBySlug>>;

function PublicStorefrontPage() {
  const { slug } = Route.useParams();
  const get = useServerFn(getStorefrontBySlug);
  const nav = useNavigate();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get({ data: { slug } })
      .then(setData)
      .finally(() => setLoading(false));
  }, [slug, get]);

  if (loading)
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );

  if (!data?.storefront) {
    return (
      <div className="container mx-auto py-20 text-center">
        <h1 className="text-2xl font-bold">Boutique introuvable</h1>
        <p className="mt-2 text-muted-foreground">Cette landing page n'existe pas ou n'est pas publiée.</p>
      </div>
    );
  }

  return (
    <StorefrontView
      storefront={data.storefront}
      owner={data.owner}
      reviews={data.reviews}
    />
  );
}
