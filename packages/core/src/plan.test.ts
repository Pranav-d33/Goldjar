import { describe, expect, it } from "vitest";
import { glideShare, status, weeklyAmount, worstCase, START_SHARE } from "./plan";

describe("glideShare", () => {
  it("starts at r0", () => expect(glideShare(0.5, 14, 14)).toBe(0.5));
  it("is halfway at the midpoint of the glide", () => expect(glideShare(0.5, 8.5, 14)).toBeCloseTo(0.25));
  it("is 0 in the last 3 weeks", () => {
    expect(glideShare(0.7, 3, 14)).toBe(0);
    expect(glideShare(0.7, 1, 14)).toBe(0);
  });
  it("never exceeds r0", () => expect(glideShare(0.3, 20, 14)).toBe(0.3));
  it("keeps short goals in USDC", () => expect(glideShare(START_SHARE.high, 3.5, 3.5)).toBe(0));
});

describe("weeklyAmount", () => {
  it("splits the remainder evenly", () => expect(weeklyAmount(400, 0, 16)).toBe(25));
  it("drops after a gift", () => expect(weeklyAmount(400, 80, 16)).toBe(20));
  it("is never negative", () => expect(weeklyAmount(400, 450, 5)).toBe(0));
  it("asks for the rest in the final week", () => expect(weeklyAmount(400, 390, 0.5)).toBe(10));
});

describe("status", () => {
  const base = { targetUsdc: 400, weeksElapsed: 7.5, totalWeeks: 16 }; // week 8 of 16 due → 200
  it("on track within 5%", () => expect(status({ ...base, usdc: 195, hbarValueUsdc: 0 }).kind).toBe("on_track"));
  it("ahead above the band", () => expect(status({ ...base, usdc: 230, hbarValueUsdc: 0 })).toEqual({ kind: "ahead", by: 30 }));
  it("behind uses the stress-tested value", () => {
    // 100 USDC + 100 HBAR-value → worst case 170, expected 200
    const s = status({ ...base, usdc: 100, hbarValueUsdc: 100 });
    expect(s.kind).toBe("behind");
    if (s.kind === "behind") expect(s.by).toBeCloseTo(30);
  });
  it("first week's saving counts as on track", () =>
    expect(status({ targetUsdc: 400, weeksElapsed: 0, totalWeeks: 16, usdc: 25, hbarValueUsdc: 0 }).kind).toBe("on_track"));
  it("worst case cuts HBAR by 30%", () => expect(worstCase(100, 200)).toBe(240));
});
