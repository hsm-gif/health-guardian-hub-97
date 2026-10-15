import { createFileRoute } from "@tanstack/react-router";

// Mail gateway mail/v1 (É9 prototype, contract in
// src/modules/mail/contract/mail-v1.openapi.json). The module's code loads on
// demand: the portal's core never imports it.
async function handle({ request, params }: { request: Request; params: { _splat?: string } }) {
  const { handleMailApi } = await import("@/modules/mail/gateway/server.server");
  return handleMailApi(request, params._splat ?? "");
}

export const Route = createFileRoute("/api/mail/v1/$")({
  server: {
    handlers: { GET: handle, POST: handle, PUT: handle, PATCH: handle, DELETE: handle },
  },
});
