import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated/storefronts_/new")({
  component: NewRedirect,
});

function NewRedirect() {
  const nav = useNavigate();
  useEffect(() => {
    nav({ to: "/storefronts/$id/edit", params: { id: "new" }, replace: true });
  }, [nav]);
  return null;
}
