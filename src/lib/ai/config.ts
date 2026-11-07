// AI provider configuration (docs/PLAN-PERFECTIONNEMENT.md, P3 / A1). The
// platform no longer depends on one vendor: the provider is chosen by
// environment variables, server side only.
//
//   AI_PROVIDER         gateway | anthropic | disabled. Default: gateway when a
//                       gateway key is set, else anthropic when ANTHROPIC_API_KEY
//                       is set, else disabled (local development).
//   AI_GATEWAY_URL      OpenAI-compatible endpoint (default: the Lovable gateway).
//   AI_GATEWAY_API_KEY  its key (LOVABLE_API_KEY is still read).
//   ANTHROPIC_API_KEY   Claude, through the official SDK.
//   AI_MODEL            Claude model (default claude-opus-5-5).
//
// Audio transcription, embeddings and image generation exist only on the
// gateway; with Claude for text, they still use the gateway when its key is
// set, and are unavailable otherwise. Pure: no network, unit-tested.

export type AiProviderId = "gateway" | "anthropic" | "disabled";

export const DEFAULT_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

export type GatewayConfig = { url: string; apiKey: string; headers: Record<string, string> };

export type AiConfig = {
  provider: AiProviderId;
  gateway: GatewayConfig | null;
  anthropic: { apiKey: string; model: string } | null;
};

type Env = Record<string, string | undefined>;

export function resolveAiConfig(env: Env): AiConfig {
  const gatewayKey = env.AI_GATEWAY_API_KEY || env.LOVABLE_API_KEY || "";
  const url = (env.AI_GATEWAY_URL || DEFAULT_GATEWAY_URL).replace(/\/+$/, "");
  const gateway: GatewayConfig | null = gatewayKey
    ? {
        url,
        apiKey: gatewayKey,
        // The Lovable gateway also identifies the key by this header.
        headers: url.includes("lovable.dev") ? { "Lovable-API-Key": gatewayKey } : {},
      }
    : null;
  const anthropic = env.ANTHROPIC_API_KEY
    ? { apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL || DEFAULT_CLAUDE_MODEL }
    : null;

  const wanted = env.AI_PROVIDER as AiProviderId | undefined;
  let provider: AiProviderId;
  if (wanted === "disabled") provider = "disabled";
  else if (wanted === "anthropic") provider = anthropic ? "anthropic" : "disabled";
  else if (wanted === "gateway") provider = gateway ? "gateway" : "disabled";
  else provider = gateway ? "gateway" : anthropic ? "anthropic" : "disabled";
  return { provider, gateway, anthropic };
}

export type AiPart = { type: "text"; text: string } | { type: "image"; url: string };

export type AiInput = {
  system?: string;
  user: string | AiPart[];
  /** Model used on the gateway (each feature keeps its own); Claude uses AI_MODEL. */
  gatewayModel: string;
  maxTokens?: number;
};

const partsOf = (user: AiInput["user"]): AiPart[] =>
  typeof user === "string" ? [{ type: "text", text: user }] : user;

/** Body of an OpenAI-compatible chat/completions request. */
export function gatewayChatBody(input: AiInput, opts: { json?: boolean } = {}) {
  const parts = partsOf(input.user);
  const content =
    typeof input.user === "string"
      ? input.user
      : parts.map((p) =>
          p.type === "text"
            ? { type: "text", text: p.text }
            : { type: "image_url", image_url: { url: p.url } },
        );
  return {
    model: input.gatewayModel,
    messages: [
      ...(input.system ? [{ role: "system", content: input.system }] : []),
      { role: "user", content },
    ],
    ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    ...(input.maxTokens ? { max_tokens: input.maxTokens } : {}),
  };
}

type ClaudeImageType = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

/** User content of a Claude request: text, and images by URL or as data: URLs. */
export function claudeUserContent(user: AiInput["user"]) {
  return partsOf(user).map((p) => {
    if (p.type === "text") return { type: "text" as const, text: p.text };
    const data = /^data:([^;,]+);base64,(.*)$/s.exec(p.url);
    return data
      ? {
          type: "image" as const,
          source: {
            type: "base64" as const,
            media_type: data[1] as ClaudeImageType,
            data: data[2],
          },
        }
      : { type: "image" as const, source: { type: "url" as const, url: p.url } };
  });
}

/** JSON written by a model, possibly inside a ```json fence. */
export function parseJsonText(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(cleaned);
}

/** Error keys (translated in src/i18n/common.ts) for an HTTP status of the provider. */
export function aiErrorKey(status: number): string {
  if (status === 429) return "err_ai_rate_limited";
  if (status === 402) return "err_ai_credits";
  return "err_ai_failed";
}
