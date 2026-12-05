import { describe, expect, it } from "vitest";
import { decide, guard } from "./decide";

const base = { price: 0.2, avg7: 0.2, weeksLeft: 14, weeksAtStart: 14, r0: 0.5, hbar: 0, usdc: 100 };

describe("decide", () => {
  it("buys HBAR toward the glide share, capped at 25%", () => {
    const d = decide(base);
    expect(d.target).toBe(0.5);
    expect(d.swap).toEqual({ type: "buy_hbar", usdc: 25 });
  });
  it("waits inside the 5% band", () => {
    expect(decide({ ...base, hbar: 240, usdc: 52 }).swap).toBeNull(); // 48/100 HBAR
  });
  it("sells HBAR in the lock window", () => {
    const d = decide({ ...base, weeksLeft: 2, hbar: 100, usdc: 80 });
    expect(d.target).toBe(0);
    expect(d.swap?.type).toBe("sell_hbar");
  });
  it("sells a small remainder in the lock window", () => {
    const d = decide({ ...base, weeksLeft: 2, hbar: 50, usdc: 390 }); // 10 USDC of HBAR, 2.5%
    expect(d.swap).toEqual({ type: "sell_hbar", usdc: 10 });
  });
  it("ignores LLM extra when not a dip", () => expect(decide({ ...base, llmExtra: 0.1 }).extra).toBe(0));
  it("clamps LLM extra on a dip", () => {
    const dip = { ...base, price: 0.18, avg7: 0.2 };
    expect(decide({ ...dip, llmExtra: 5 }).extra).toBe(0.1);
    expect(decide({ ...dip, llmExtra: -1 }).extra).toBe(0);
    expect(decide({ ...dip, llmExtra: NaN }).extra).toBe(0);
  });
  it("no dip extra within 4 weeks", () => {
    expect(decide({ ...base, price: 0.18, avg7: 0.2, weeksLeft: 4, llmExtra: 0.1 }).extra).toBe(0);
  });
});

describe("guard", () => {
  const ctx = {
    pair: "HBAR/USDC", quotedSlippage: 0.004, jarValueUsdc: 100, weeksLeft: 10,
    swapsThisCycle: 0, destination: "0.0.1", jarAccount: "0.0.1",
  };
  const buy = { type: "buy_hbar" as const, usdc: 20 };
  it("passes a good swap", () => expect(guard(buy, ctx).result).toBe("pass"));
  it.each([
    ["pair", { pair: "SAUCE/USDC" }],
    ["slippage", { quotedSlippage: 0.02 }],
    ["size", { jarValueUsdc: 50 }],
    ["lock", { weeksLeft: 3 }],
    ["one per cycle", { swapsThisCycle: 1 }],
    ["destination", { destination: "0.0.999" }],
  ])("blocks bad %s", (_, over) => expect(guard(buy, { ...ctx, ...over }).result).toBe("block"));
  it("allows selling in the lock window", () =>
    expect(guard({ type: "sell_hbar", usdc: 20 }, { ...ctx, weeksLeft: 1 }).result).toBe("pass"));
});
