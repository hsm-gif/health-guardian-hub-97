import { createFileRoute } from "@tanstack/react-router";
import { handleAnalyzerRequest } from "@/lib/lab/analyzer-endpoint.server";

// One HL7 v2.5.1 message from the lab connector: results, or a host
// query answered with the worklist (docs/LABORATOIRE-PLAN.md, L3).
export const Route = createFileRoute("/api/public/lab/hl7/message")({
  server: {
    handlers: {
      POST: ({ request }) => handleAnalyzerRequest(request, "hl7"),
    },
  },
});
