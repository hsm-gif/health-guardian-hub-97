import { createFileRoute } from "@tanstack/react-router";
import { handleAnalyzerRequest } from "@/lib/lab/analyzer-endpoint.server";

// One ASTM (CLSI LIS2-A2) message from the lab connector: results, or a host
// query answered with the worklist (docs/LABORATOIRE-PLAN.md, L3).
export const Route = createFileRoute("/api/public/lab/astm/message")({
  server: {
    handlers: {
      POST: ({ request }) => handleAnalyzerRequest(request, "astm"),
    },
  },
});
