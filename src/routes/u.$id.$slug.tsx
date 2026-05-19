import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/u/$id/$slug")({
  component: AliasRedirect,
});

function AliasRedirect() {
  const { slug } = Route.useParams();
  const nav = useNavigate();
  useEffect(() => {
    nav({ to: "/p/$slug", params: { slug }, replace: true });
  }, [slug, nav]);
  return null;
}
