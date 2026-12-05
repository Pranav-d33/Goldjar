import { explain, type CycleRecord } from "@goaljar/core";

/**
 * Any OpenAI-compatible chat endpoint. Groq is used if GROQ_API_KEY is set, else OpenRouter.
 * No key means template sentences and dip extra = 0.
 */
const PROVIDER = process.env.GROQ_API_KEY
  ? { key: process.env.GROQ_API_KEY, url: "https://api.groq.com/openai/v1/chat/completions", model: "openai/gpt-oss-20b" }
  : process.env.OPENROUTER_API_KEY
    ? { key: process.env.OPENROUTER_API_KEY, url: "https://openrouter.ai/api/v1/chat/completions", model: "openai/gpt-oss-20b" }
    : null;
const MODEL = process.env.LLM_MODEL ?? PROVIDER?.model;

async function ask(system: string, user: string, maxTokens: number): Promise<string | null> {
  if (!PROVIDER) return null;
  try {
    const res = await fetch(PROVIDER.url, {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: { authorization: `Bearer ${PROVIDER.key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        // gpt-oss reasons before answering, so leave room for that and keep it short.
        max_tokens: maxTokens + 400,
        reasoning_effort: "low",
        temperature: 0.2,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { choices: { message: { content?: string } }[] };
    return body.choices[0]?.message?.content?.trim() ?? null;
  } catch {
    return null;
  }
}

/**
 * The one bounded number the LLM chooses: extra HBAR share on a dip, in [0, 0.10].
 * The caller clamps it again; any failure means 0.
 */
export async function dipExtra(i: { price: number; avg7: number; vol7: number; weeksLeft: number }): Promise<number> {
  const out = await ask(
    "You size dip buys for a savings jar. Reply with only a number between 0 and 0.10: the extra share of the jar to hold in HBAR. Be more cautious with fewer weeks left or higher volatility.",
    JSON.stringify(i),
    10,
  );
  const n = out === null ? NaN : parseFloat(out);
  return Number.isFinite(n) ? n : 0;
}

/** Only trade decisions are worth rephrasing; gifts and savings must stay word-exact. */
const REPHRASE = new Set<CycleRecord["action"]>(["buy_hbar", "sell_hbar", "wait"]);

/** The LLM may reword, never change facts: every number in the template must survive. */
export function keepsFacts(template: string, out: string): boolean {
  const nums = template.match(/\d+(?:\.\d+)?/g) ?? [];
  return out.length < 240 && nums.every((n) => out.includes(n));
}

/** One plain sentence for the feed; the template is the fallback and the facts source. */
export async function sentence(r: CycleRecord): Promise<string> {
  const fallback = explain(r);
  if (!REPHRASE.has(r.action)) return fallback;
  const out = await ask(
    "Rewrite this savings-agent update as one short, friendly sentence for a non-crypto person. You are the agent; the reader is the saver, so their goal status is \"you're on track / ahead / behind\". Keep every number exactly. Only HBAR and USDC as crypto words. Reply with the sentence only.",
    fallback,
    80,
  );
  return out && keepsFacts(fallback, out) ? out : fallback;
}
