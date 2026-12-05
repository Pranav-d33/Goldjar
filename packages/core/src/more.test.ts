import { describe, expect, it } from "vitest";
import { backtest } from "./backtest";
import { explain } from "./explain";
import { simNow, WEEK_MS } from "./clock";

describe("clock", () => {
  it("runs a week per minute at 10080x", () => expect(simNow(0, 60_000, 10080)).toBe(WEEK_MS));
});

describe("explain", () => {
  it("writes the sell sentence", () =>
    expect(explain({ action: "sell_hbar", usdc: 20, weeksLeft: 6, target: 0.2, extra: 0, status: { kind: "on_track" } }))
      .toBe("Moved 20 USDC from HBAR to USDC because the goal is 6 weeks away. On track."));
  it("attributes gifts", () =>
    expect(explain({ action: "gift", usdc: 10, from: "Mum", memo: "Happy birthday", weeksLeft: 6, target: 0, extra: 0, status: { kind: "ahead", by: 4 } }))
      .toContain('Mum added 10 USDC: "Happy birthday"'));
});

describe("backtest", () => {
  it("shift cuts the worst late drop", () => {
    // flat, then a crash in the last two weeks
    const prices = [...Array(10).fill(0.2), 0.14, 0.1];
    const r = backtest({ targetUsdc: 400, growth: "high", weeklyPrices: prices });
    expect(r.points).toHaveLength(12);
    expect(r.worstWeekWith).toBeLessThan(r.worstWeekWithout);
    expect(r.points.at(-1)!.withShift).toBeGreaterThan(r.points.at(-1)!.withoutShift);
  });
});
