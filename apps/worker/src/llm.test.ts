import { describe, expect, it } from "vitest";
import { keepsFacts, sentence } from "./llm";

describe("keepsFacts", () => {
  const t = "Moved 20 USDC from HBAR to USDC because the goal is 6 weeks away. Behind by 12.5 USDC.";
  it("accepts a rewording with every number", () =>
    expect(keepsFacts(t, "I moved 20 USDC into USDC since your goal is 6 weeks out; you're 12.5 USDC behind.")).toBe(true));
  it("rejects a changed number", () => expect(keepsFacts(t, "Moved 25 USDC, 6 weeks left, behind by 12.5 USDC.")).toBe(false));
  it("rejects a dropped number", () => expect(keepsFacts(t, "Moved 20 USDC to safety. You're a bit behind.")).toBe(false));
});

describe("sentence", () => {
  it("never rephrases a gift", async () => {
    const s = await sentence({ action: "gift", usdc: 10, from: "Mum", memo: "Happy birthday", weeksLeft: 6, target: 0, extra: 0, status: { kind: "on_track" } });
    expect(s).toBe('Mum added 10 USDC: "Happy birthday". On track.');
  });
});
