import { createFileRoute } from "@tanstack/react-router";
import { handleComplete } from "@/lib/lab/print-agent.server";

// Print agent of a lab workstation (docs/LABORATOIRE-PLAN.md, L5).
export const Route = createFileRoute("/api/public/lab/print-agent/complete")({
  server: {
    handlers: {
      POST: ({ request }) => handleComplete(request),
    },
  },
});
