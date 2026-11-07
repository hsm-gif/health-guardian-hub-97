// AI calls of the server functions (docs/PLAN-PERFECTIONNEMENT.md, P3 / A1),
// whatever the provider configured in src/lib/ai/config.ts:
// - aiText: a completion (text, or text and images);
// - aiJsonLoose: a JSON answer the caller checks itself;
// - aiObject: a JSON answer validated by a zod schema;
// - gatewayFetch: gateway-only features (audio, embeddings, image generation).
// Errors are message keys (err_ai_*), translated in src/i18n/common.ts.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, Output } from "ai";
import type { z } from "zod";
import {
  aiErrorKey,
  claudeUserContent,
  gatewayChatBody,
  parseJsonText,
  resolveAiConfig,
  type AiInput,
  type GatewayConfig,
} from "./config";

export type { AiInput, AiPart } from "./config";

const config = () => resolveAiConfig(process.env);

/** True when an AI provider is configured (features can hide themselves otherwise). */
export const aiAvailable = () => config().provider !== "disabled";

/** The gateway, for the features only it offers; err_ai_unsupported without it. */
export function aiGateway(): GatewayConfig {
  const { provider, gateway } = config();
  if (!gateway) throw new Error(provider === "disabled" ? "err_ai_disabled" : "err_ai_unsupported");
  return gateway;
}

/** POST to the gateway (path relative to its base URL), errors as message keys. */
export async function gatewayFetch(path: string, body: unknown): Promise<Response> {
  const gateway = aiGateway();
  const res = await fetch(`${gateway.url}/${path.replace(/^\//, "")}`, {
    method: "POST",
    headers: {
      ...gateway.headers,
      Authorization: `Bearer ${gateway.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error(`[ai] gateway ${path} ${res.status}: ${(await res.text()).slice(0, 200)}`);
    throw new Error(aiErrorKey(res.status));
  }
  return res;
}

async function gatewayChat(input: AiInput, json: boolean): Promise<string> {
  const res = await gatewayFetch("chat/completions", gatewayChatBody(input, { json }));
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("err_ai_failed");
  return content;
}

// Server-side fallback on a refusal, for the models that accept the "default" form.
const FALLBACK_MODELS = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-fable-5-1",
  "claude-sonnet-5-5",
]);

function claudeClient() {
  const { anthropic } = config();
  if (!anthropic) throw new Error("err_ai_disabled");
  return { client: new Anthropic({ apiKey: anthropic.apiKey }), model: anthropic.model };
}

function claudeError(e: unknown): Error {
  if (e instanceof Error && e.message.startsWith("err_ai_")) return e;
  if (e instanceof Anthropic.RateLimitError) return new Error("err_ai_rate_limited");
  console.error("[ai] claude", e instanceof Error ? e.message : e);
  return new Error("err_ai_failed");
}

async function claudeText(input: AiInput): Promise<string> {
  const { client, model } = claudeClient();
  try {
    const params = {
      model,
      max_tokens: input.maxTokens ?? 16_000,
      ...(input.system ? { system: input.system } : {}),
      messages: [{ role: "user" as const, content: claudeUserContent(input.user) }],
    };
    const res = FALLBACK_MODELS.has(model)
      ? await client.beta.messages.create({
          ...params,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        })
      : await client.messages.create(params);
    if (res.stop_reason === "refusal") throw new Error("err_ai_refused");
    const text = res.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    if (!text) throw new Error("err_ai_failed");
    return text;
  } catch (e) {
    throw claudeError(e);
  }
}

/** A completion: the model's text. */
export async function aiText(input: AiInput): Promise<string> {
  const { provider } = config();
  if (provider === "gateway") return (await gatewayChat(input, false)).trim();
  if (provider === "anthropic") return claudeText(input);
  throw new Error("err_ai_disabled");
}

/** A JSON answer, parsed but not validated (the caller checks its shape). */
export async function aiJsonLoose(input: AiInput): Promise<unknown> {
  const { provider } = config();
  const text =
    provider === "gateway"
      ? await gatewayChat(input, true)
      : provider === "anthropic"
        ? await claudeText({
            ...input,
            system: `${input.system ?? ""}\n\nAnswer with one JSON object only, no text around it.`,
          })
        : null;
  if (text === null) throw new Error("err_ai_disabled");
  try {
    return parseJsonText(text);
  } catch {
    throw new Error("err_ai_failed");
  }
}

/** A JSON answer validated by a zod schema (structured output on both providers). */
export async function aiObject<S extends z.ZodType>(
  input: AiInput,
  schema: S,
): Promise<z.infer<S>> {
  return (await aiObjectWithUsage(input, schema)).output;
}

export type AiUsage = { model: string; tokensIn: number; tokensOut: number };

/** aiObject, with the model that answered and its token counts (quotas). */
export async function aiObjectWithUsage<S extends z.ZodType>(
  input: AiInput,
  schema: S,
): Promise<{ output: z.infer<S>; usage: AiUsage }> {
  const { provider, gateway } = config();
  if (provider === "gateway" && gateway) {
    const model = createOpenAICompatible({
      name: "gateway",
      baseURL: gateway.url,
      apiKey: gateway.apiKey,
      headers: gateway.headers,
    })(input.gatewayModel);
    try {
      const { output, usage } = await generateText({
        model,
        ...(input.system ? { system: input.system } : {}),
        messages: [
          {
            role: "user",
            content:
              typeof input.user === "string"
                ? input.user
                : input.user.map((p) =>
                    p.type === "text"
                      ? { type: "text" as const, text: p.text }
                      : {
                          type: "image" as const,
                          // data: URLs as given, links as URL objects (a bare string is base64).
                          image: p.url.startsWith("data:") ? p.url : new URL(p.url),
                        },
                  ),
          },
        ],
        output: Output.object({ schema }),
      });
      return {
        output: output as z.infer<S>,
        usage: {
          model: input.gatewayModel,
          tokensIn: usage?.inputTokens ?? 0,
          tokensOut: usage?.outputTokens ?? 0,
        },
      };
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      console.error("[ai] gateway object", e instanceof Error ? e.message : e);
      throw new Error(aiErrorKey(status ?? 500));
    }
  }
  if (provider === "anthropic") {
    const { client, model } = claudeClient();
    try {
      const res = await client.messages.parse({
        model,
        max_tokens: input.maxTokens ?? 16_000,
        ...(input.system ? { system: input.system } : {}),
        messages: [{ role: "user", content: claudeUserContent(input.user) }],
        output_config: { format: zodOutputFormat(schema) },
      });
      if (res.stop_reason === "refusal") throw new Error("err_ai_refused");
      if (res.parsed_output == null) throw new Error("err_ai_failed");
      return {
        output: res.parsed_output as z.infer<S>,
        usage: { model, tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens },
      };
    } catch (e) {
      throw claudeError(e);
    }
  }
  throw new Error("err_ai_disabled");
}
