// OpenRouter client wrapper. Pipeline v2 generates proposals on demand from
// the job page as a conversation, so the call takes a full multi-turn message
// array instead of a fixed system/user pair. Responses are plain text — no
// JSON extraction needed anymore.

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export interface OpenRouterMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenRouterCall {
  model: string;
  apiKey: string;
  messages: OpenRouterMessage[];
  temperature: number;
  maxTokens: number;
}

export interface OpenRouterResult {
  raw: string;
  latencyMs: number;
}

export async function callOpenRouter(call: OpenRouterCall): Promise<OpenRouterResult> {
  const started = Date.now();

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${call.apiKey}`,
    },
    body: JSON.stringify({
      model: call.model,
      messages: call.messages,
      temperature: call.temperature,
      max_tokens: call.maxTokens,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`OpenRouter ${response.status}${body ? `: ${body.slice(0, 300)}` : ""}`);
  }

  const data = await response.json().catch(() => null);
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("OpenRouter returned an empty response");
  }

  return { raw: raw.trim(), latencyMs: Date.now() - started };
}
