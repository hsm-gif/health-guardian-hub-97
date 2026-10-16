import { createFileRoute } from "@tanstack/react-router";
import { handleClaim } from "@/lib/lab/print-agent.server";

// Print agent of a lab workstation (docs/LABORATOIRE-PLAN.md, L5).
export const Route = createFileRoute("/api/public/lab/print-agent/claim")({
  server: {
    handlers: {
      POST: ({ request }) => handleClaim(request),
    },
  },
});
