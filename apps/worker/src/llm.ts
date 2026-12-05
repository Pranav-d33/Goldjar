import { explain, type CycleRecord } from "@goaljar/core";

const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.LLM_MODEL ?? "claude-haiku-4-5-20251001";

async function ask(system: string, user: string, maxTokens: number): Promise<string | null> {
  if (!KEY) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { content: { type: string; text?: string }[] };
    return body.content.find((c) => c.type === "text")?.text?.trim() ?? null;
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

/** One plain sentence for the feed; the template is the fallback and the facts source. */
export async function sentence(r: CycleRecord): Promise<string> {
  const fallback = explain(r);
  const out = await ask(
    "Rewrite this savings-agent update as one short, friendly sentence for a non-crypto person. Keep every number exactly. Only HBAR and USDC as crypto words. Reply with the sentence only.",
    fallback,
    80,
  );
  return out && out.length < 240 ? out : fallback;
}
