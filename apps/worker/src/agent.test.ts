import { describe, expect, it } from "vitest";
import { SimChain, SimNames } from "./adapters/sim";
import { Store } from "./store";
import { createGoal, view, closeGoal } from "./goals";
import { runCycle } from "./agent";

describe("goal lifecycle on the sim chain", () => {
  it("saves, de-risks, takes a gift, locks and closes", async () => {
    const chain = new SimChain();
    const names = new SimNames();
    const store = new Store(null);
    const deadline = new Date(Date.now() + 16 * 7 * 864e5).toISOString().slice(0, 10);
    const g = await createGoal(chain, names, store, {
      label: "Laptop", who: "Riya", targetUsdc: 400, deadline, growth: "medium", demo: true,
    }, "http://localhost:3000");
    expect(g.ensName).toBe("laptop-riya.goaljar.eth");
    expect((await names.resolve(g.ensName))?.["hedera.account"]).toBe(g.jarAccount);

    g.owner = "0.0.owner";
    chain.allowance.set("0.0.owner", 1000);
    const start = g.createdAt;
    const minute = 60_000; // one simulated week
    let giftDone = false;
    for (let t = 0; t <= 16 * minute; t += 10_000) {
      if (!giftDone && t >= 5 * minute) {
        chain.gift(g.jarAccount, "0.0.mum", 10, "Mum: Happy birthday", start + t);
        giftDone = true;
      }
      if (giftDone) g.lastDepositTs = 0; // the mirror node may return the same deposit again
      await runCycle(chain, store, g, start + t);
      if (t === 6 * minute) {
        const v = await view(chain, g, start + t);
        expect(v.hbarShare).toBeGreaterThan(0.2); // still growing mid-way
      }
    }
    const v = await view(chain, g, start + 16 * minute);
    expect(v.hbar).toBeCloseTo(0, 4); // all USDC by the end
    expect(g.locked).toBe(true);
    expect(g.feed.filter((f) => f.action === "gift" && f.sentence.includes("Mum added 10 USDC"))).toHaveLength(1);
    expect(g.feed.filter((f) => f.action === "pull").length).toBeGreaterThanOrEqual(14);
    expect(v.value).toBeGreaterThan(380);

    await closeGoal(chain, store, g);
    expect(g.closed).toBe(true);
  });

  it("splits a trade that would move a thin pool too much", async () => {
    const chain = new SimChain();
    chain.depthUsdc = 10; // 1% slippage at 10 USDC
    const store = new Store(null);
    const deadline = new Date(Date.now() + 16 * 7 * 864e5).toISOString().slice(0, 10);
    const g = await createGoal(chain, new SimNames(), store, { label: "Bike", targetUsdc: 400, deadline, growth: "high", demo: true }, "");
    chain.gift(g.jarAccount, "0.0.dad", 200, "Dad: go", g.createdAt + 1);
    await runCycle(chain, store, g, g.createdAt + 10_000);
    const buy = g.feed.find((f) => f.action === "buy_hbar");
    expect(buy?.usdc).toBeLessThanOrEqual(10);
    expect(buy?.usdc).toBeGreaterThan(5);
  });
});
