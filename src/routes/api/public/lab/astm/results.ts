import { createFileRoute } from "@tanstack/react-router";
import { handleAnalyzerRequest } from "@/lib/lab/analyzer-endpoint.server";

// Kept for analyzers configured before the connector: same handling as
// /api/public/lab/astm/message (results, host queries, acknowledgements).
export const Route = createFileRoute("/api/public/lab/astm/results")({
  server: {
    handlers: {
      POST: ({ request }) => handleAnalyzerRequest(request, "astm"),
    },
  },
});
