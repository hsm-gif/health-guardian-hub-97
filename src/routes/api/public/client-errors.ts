import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { buildErrorReport } from "@/lib/monitoring/scrub";
import { storeErrorReport } from "@/lib/monitoring/report.server";
import { ipLimit, rateLimit } from "@/lib/rate-limit.server";

// Errors of the browser (docs/PLAN-PERFECTIONNEMENT.md, P3 / E1): sent by
// src/lib/monitoring/client.ts, cleaned again here (the browser is not
// trusted), rate-limited by address, stored in error_events.
const Body = z.object({
  message: z.string().max(2_000),
  stack: z.string().max(8_000).optional(),
  route: z.string().max(500).optional(),
});

export const Route = createFileRoute("/api/public/client-errors")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = await request.text();
        if (text.length > 12_000) return new Response(null, { status: 413 });
        const parsed = Body.safeParse(
          (() => {
            try {
              return JSON.parse(text);
            } catch {
              return null;
            }
          })(),
        );
        if (!parsed.success) return new Response(null, { status: 400 });
        for (const l of ipLimit("client-errors", 600, 30)) {
          if (!(await rateLimit(l.bucket, l.windowSeconds, l.max))) {
            return new Response(null, { status: 429 });
          }
        }
        const error = new Error(parsed.data.message);
        error.name = "ClientError";
        error.stack = parsed.data.stack ?? "";
        const report = buildErrorReport("client", error, parsed.data.route);
        await storeErrorReport({
          ...report,
          message: report.message.replace(/^ClientError: /, ""),
        });
        return new Response(null, { status: 204 });
      },
    },
  },
});
