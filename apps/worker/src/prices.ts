import { readFileSync } from "node:fs";

/** Weekly HBAR/USD closes for the backtest: live from CoinGecko, falling back to a bundled snapshot. */
export async function weeklyHbarPrices(days = 90): Promise<{ prices: number[]; source: string }> {
  try {
    const res = await fetch(
      `https://api.coingecko.com/api/v3/coins/hedera-hashgraph/market_chart?vs_currency=usd&days=${days}&interval=daily`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (res.ok) {
      const body = (await res.json()) as { prices: [number, number][] };
      const daily = body.prices.map((p) => p[1]);
      const weekly = daily.filter((_, i) => (daily.length - 1 - i) % 7 === 0);
      if (weekly.length >= 4) return { prices: weekly, source: `CoinGecko, last ${days} days` };
    }
  } catch {}
  const snap = JSON.parse(readFileSync(new URL("../data/hbar-weekly.json", import.meta.url), "utf8"));
  return { prices: snap.prices, source: snap.source };
}
