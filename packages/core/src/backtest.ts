import { decide } from "./decide";
import { weeklyAmount, worstCase, START_SHARE, type GrowthLevel } from "./plan";

export type BacktestPoint = { week: number; withShift: number; withoutShift: number };

/**
 * Replay a goal on a weekly price series. Each week: deposit the weekly amount, then rebalance.
 * "withoutShift" holds the starting share all the way to the end.
 */
export function backtest(params: {
  targetUsdc: number;
  growth: GrowthLevel;
  weeklyPrices: number[]; // one price per week, USDC per HBAR
}): {
  points: BacktestPoint[];
  worstWeekWith: number;
  worstWeekWithout: number;
  /** What the saver had to put in to hit the target. Lower is better. */
  paidWith: number;
  paidWithout: number;
} {
  const { targetUsdc, weeklyPrices } = params;
  const r0 = START_SHARE[params.growth];
  const total = weeklyPrices.length;
  const run = (shift: boolean) => {
    let hbar = 0, usdc = 0, paid = 0;
    const values: number[] = [];
    const drops: number[] = [];
    for (let w = 0; w < total; w++) {
      const price = weeklyPrices[w];
      const weeksLeft = total - w;
      const before = hbar * price + usdc;
      const dep = weeklyAmount(targetUsdc, before, weeksLeft);
      usdc += dep;
      paid += dep;
      const d = decide({
        price, avg7: price, weeksLeft: shift ? weeksLeft : total, weeksAtStart: total,
        r0, hbar, usdc,
      });
      if (d.swap) {
        const amt = d.swap.usdc;
        if (d.swap.type === "buy_hbar") { usdc -= amt; hbar += amt / price; }
        else { usdc += amt; hbar -= amt / price; }
      }
      const value = hbar * price + usdc;
      values.push(value);
      const next = weeklyPrices[w + 1];
      if (next !== undefined) drops.push(hbar * (price - next));
    }
    return { values, paid, worstDrop: Math.max(0, ...drops) };
  };
  const a = run(true), b = run(false);
  return {
    points: a.values.map((v, i) => ({ week: i + 1, withShift: v, withoutShift: b.values[i] })),
    worstWeekWith: a.worstDrop,
    worstWeekWithout: b.worstDrop,
    paidWith: a.paid,
    paidWithout: b.paid,
  };
}

export { worstCase };
