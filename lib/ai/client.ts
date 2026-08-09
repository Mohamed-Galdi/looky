// OpenRouter client wrapper (Architecture spec §7.3). Free models frequently
// wrap the response in markdown fences or append trailing text, so parsing is
// defensive: try raw JSON, then fenced blocks, then the first {...} span.

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export interface OpenRouterCall {
  model: string;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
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
      messages: [
        { role: "system", content: call.systemPrompt },
        { role: "user", content: call.userPrompt },
      ],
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

  return { raw, latencyMs: Date.now() - started };
}

export function extractJson(raw: string): unknown {
  const trimmed = raw.trim();

  const tryParse = (text: string): unknown | undefined => {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  };

  const direct = tryParse(trimmed);
  if (direct !== undefined) return direct;

  // Strip a single markdown code fence (with or without a language tag).
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) {
    const fromFence = tryParse(fenced[1].trim());
    if (fromFence !== undefined) return fromFence;
  }

  // Last resort: the first balanced-looking object span. A trailing garbage
  // token often breaks JSON.parse; slicing the outer braces usually rescues it.
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const fromSpan = tryParse(trimmed.slice(start, end + 1));
    if (fromSpan !== undefined) return fromSpan;
  }

  throw new Error("AI response was not valid JSON");
}
