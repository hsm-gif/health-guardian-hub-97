// Interchangeable AI provider (P3 / A1, src/lib/ai/config.ts): which provider
// the environment selects, and the requests built for each. No network.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";

const ai = await loadTs("src/lib/ai/config.ts");

// ---------- Provider selection ----------
const none = ai.resolveAiConfig({});
check("no key: AI disabled", none.provider === "disabled" && !none.gateway && !none.anthropic);

const lovable = ai.resolveAiConfig({ LOVABLE_API_KEY: "k1" });
check(
  "LOVABLE_API_KEY still selects the gateway, at its default address",
  lovable.provider === "gateway" &&
    lovable.gateway.url === ai.DEFAULT_GATEWAY_URL &&
    lovable.gateway.headers["Lovable-API-Key"] === "k1",
);

const other = ai.resolveAiConfig({
  AI_GATEWAY_API_KEY: "k2",
  AI_GATEWAY_URL: "https://llm.example.dz/v1/",
});
check(
  "another OpenAI-compatible gateway: its address, no Lovable header",
  other.provider === "gateway" &&
    other.gateway.url === "https://llm.example.dz/v1" &&
    !("Lovable-API-Key" in other.gateway.headers),
);

const claude = ai.resolveAiConfig({ ANTHROPIC_API_KEY: "sk" });
check(
  "only ANTHROPIC_API_KEY: Claude, default model",
  claude.provider === "anthropic" && claude.anthropic.model === "claude-opus-5-5",
);
check(
  "AI_PROVIDER=anthropic wins over the gateway key, gateway kept for audio and images",
  (() => {
    const c = ai.resolveAiConfig({
      AI_PROVIDER: "anthropic",
      ANTHROPIC_API_KEY: "sk",
      LOVABLE_API_KEY: "k",
    });
    return c.provider === "anthropic" && c.gateway !== null;
  })(),
);
check(
  "AI_PROVIDER=anthropic without its key: disabled, not a silent fallback",
  ai.resolveAiConfig({ AI_PROVIDER: "anthropic", LOVABLE_API_KEY: "k" }).provider === "disabled",
);
check(
  "AI_PROVIDER=disabled turns AI off even with keys",
  ai.resolveAiConfig({ AI_PROVIDER: "disabled", LOVABLE_API_KEY: "k" }).provider === "disabled",
);
check(
  "AI_MODEL chooses the Claude model",
  ai.resolveAiConfig({ ANTHROPIC_API_KEY: "sk", AI_MODEL: "claude-sonnet-5-5" }).anthropic.model ===
    "claude-sonnet-5-5",
);

// ---------- Requests ----------
const body = ai.gatewayChatBody(
  {
    system: "S",
    user: [
      { type: "text", text: "T" },
      { type: "image", url: "https://x/y.png" },
    ],
    gatewayModel: "google/gemini-2.5-flash",
  },
  { json: true },
);
check(
  "gateway body: model, system, text and image parts, JSON mode",
  body.model === "google/gemini-2.5-flash" &&
    body.messages[0].role === "system" &&
    body.messages[1].content[1].image_url.url === "https://x/y.png" &&
    body.response_format.type === "json_object",
);
check(
  "gateway body: plain text stays a string, no JSON mode by default",
  (() => {
    const b = ai.gatewayChatBody({ user: "bonjour", gatewayModel: "m" });
    return b.messages.length === 1 && b.messages[0].content === "bonjour" && !b.response_format;
  })(),
);

const content = ai.claudeUserContent([
  { type: "text", text: "T" },
  { type: "image", url: "https://x/y.png" },
  { type: "image", url: "data:image/png;base64,QUJD" },
]);
check(
  "Claude content: text block, image by URL, data: URL as base64",
  content[0].type === "text" &&
    content[1].source.type === "url" &&
    content[2].source.type === "base64" &&
    content[2].source.media_type === "image/png" &&
    content[2].source.data === "QUJD",
);

check("JSON in a fence is read", ai.parseJsonText('```json\n{"score": 0.2}\n```').score === 0.2);
check(
  "provider errors become message keys",
  ai.aiErrorKey(429) === "err_ai_rate_limited" &&
    ai.aiErrorKey(402) === "err_ai_credits" &&
    ai.aiErrorKey(500) === "err_ai_failed",
);

// ---------- Server module, gateway path, with a fake fetch ----------
const server = await loadTs("src/lib/ai/provider.server.ts", [
  "@anthropic-ai/sdk",
  "@anthropic-ai/sdk/helpers/zod",
  "@ai-sdk/openai-compatible",
  "ai",
]);
const saved = { ...process.env };
const realFetch = globalThis.fetch;
const sent = [];
globalThis.fetch = async (url, init) => {
  sent.push({ url: String(url), init });
  const content = sent.length === 1 ? "Bonjour" : '```json\n{"ok":true}\n```';
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
};
try {
  for (const k of ["AI_PROVIDER", "AI_GATEWAY_API_KEY", "ANTHROPIC_API_KEY", "AI_GATEWAY_URL"])
    delete process.env[k];
  process.env.LOVABLE_API_KEY = "test-key";
  const text = await server.aiText({ system: "S", user: "Hello", gatewayModel: "google/m" });
  const req = sent[0];
  const reqBody = JSON.parse(req.init.body);
  check(
    "aiText (gateway): chat/completions, bearer key, model kept, answer returned",
    text === "Bonjour" &&
      req.url === "https://ai.gateway.lovable.dev/v1/chat/completions" &&
      req.init.headers.Authorization === "Bearer test-key" &&
      reqBody.model === "google/m",
  );
  const json = await server.aiJsonLoose({ user: "x", gatewayModel: "google/m" });
  check(
    "aiJsonLoose (gateway): JSON mode asked, fenced answer parsed",
    json.ok === true && JSON.parse(sent[1].init.body).response_format.type === "json_object",
  );
  globalThis.fetch = async () => new Response("slow down", { status: 429 });
  let err = "";
  await server.aiText({ user: "x", gatewayModel: "m" }).catch((e) => (err = e.message));
  check("gateway 429 becomes err_ai_rate_limited", err === "err_ai_rate_limited");

  delete process.env.LOVABLE_API_KEY;
  err = "";
  await server.aiText({ user: "x", gatewayModel: "m" }).catch((e) => (err = e.message));
  check(
    "no provider: err_ai_disabled, and the gateway-only features say so too",
    err === "err_ai_disabled" && !server.aiAvailable(),
  );
  process.env.ANTHROPIC_API_KEY = "sk-test";
  err = "";
  try {
    server.aiGateway();
  } catch (e) {
    err = e.message;
  }
  check(
    "Claude without a gateway: audio and images are err_ai_unsupported",
    err === "err_ai_unsupported",
  );

  // Claude through the official SDK (which uses the global fetch).
  const claudeSent = [];
  globalThis.fetch = async (url, init) => {
    claudeSent.push({ url: String(url), init });
    return new Response(
      JSON.stringify({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "claude-opus-5-5",
        content: [{ type: "text", text: "Réponse de Claude" }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 5 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const answer = await server.aiText({
    system: "S",
    user: [
      { type: "text", text: "Lis ceci" },
      { type: "image", url: "data:image/jpeg;base64,QUJD" },
    ],
    gatewayModel: "google/ignored",
  });
  const call = claudeSent[0];
  const sentBody = JSON.parse(call.init.body);
  const headers = new Headers(call.init.headers);
  check(
    "aiText (Claude): Messages API, claude-opus-5-5, refusal fallback, image as base64",
    answer === "Réponse de Claude" &&
      call.url.startsWith("https://api.anthropic.com/v1/messages") &&
      sentBody.model === "claude-opus-5-5" &&
      sentBody.fallbacks === "default" &&
      (headers.get("anthropic-beta") ?? "").includes("server-side-fallback-2026-07-01") &&
      sentBody.system === "S" &&
      sentBody.messages[0].content[1].source.type === "base64",
  );
} finally {
  globalThis.fetch = realFetch;
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
}

// ---------- No vendor address left in the application ----------
const files = [];
const walk = (d) => {
  for (const e of readdirSync(join(ROOT, d))) {
    const p = `${d}/${e}`;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e)) files.push(p);
  }
};
walk("src");
const hardcoded = files.filter(
  (f) =>
    f !== "src/lib/ai/config.ts" &&
    /ai\.gateway\.lovable\.dev|process\.env\.LOVABLE_API_KEY/.test(
      readFileSync(join(ROOT, f), "utf8"),
    ),
);
check(
  `AI calls go through src/lib/ai${hardcoded.length ? ` (still direct: ${hardcoded.join(", ")})` : ""}`,
  hardcoded.length === 0,
);

done();
