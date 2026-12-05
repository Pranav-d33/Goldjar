import { randomUUID } from "node:crypto";
import { backtest, glideShare, START_SHARE, WEEK_MS, weeksBetween, type GrowthLevel } from "@goaljar/core";
import type { Chain, Names } from "./ports";
import type { Goal, Store } from "./store";
import { snapshot } from "./agent";

export type CreateInput = {
  label: string;
  who?: string;
  targetUsdc: number;
  deadline: string; // YYYY-MM-DD
  growth: GrowthLevel;
  owner?: string; // owner's Hedera account, for auto-save and pay-out
  demo?: boolean;
};

export const DEMO_SPEED = 10080; // one simulated week per real minute

export const slug = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);

export function validate(i: Partial<CreateInput>): string | null {
  if (!i.label || !slug(i.label)) return "Give the goal a name.";
  if (!(Number(i.targetUsdc) >= 1) || Number(i.targetUsdc) > 100_000) return "Amount must be between 1 and 100,000 USDC.";
  if (!i.deadline || Number.isNaN(Date.parse(i.deadline))) return "Pick a date.";
  if (Date.parse(i.deadline) <= Date.now() + 24 * 3600e3) return "The date must be after tomorrow.";
  if (!i.growth || !(i.growth in START_SHARE)) return "Pick a growth level.";
  return null;
}

/** What the saver sees before confirming: weekly amount and the safety-shift schedule. */
export function preview(i: Pick<CreateInput, "targetUsdc" | "deadline" | "growth">, now = Date.now()) {
  const w0 = weeksBetween(now, Date.parse(i.deadline));
  const r0 = START_SHARE[i.growth];
  const weeks = Math.max(1, Math.ceil(w0));
  const schedule = Array.from({ length: weeks }, (_, k) => ({
    week: k + 1,
    date: new Date(now + k * WEEK_MS).toISOString().slice(0, 10),
    hbarShare: Math.round(glideShare(r0, w0 - k, w0) * 100) / 100,
  }));
  const lockDate = new Date(Date.parse(i.deadline) - 3 * WEEK_MS).toISOString().slice(0, 10);
  return { weeks: w0, weekly: Number(i.targetUsdc) / Math.max(1, w0), startShare: w0 < 4 ? 0 : r0, lockDate, schedule };
}

export async function createGoal(chain: Chain, names: Names, store: Store, i: CreateInput, publicUrl: string): Promise<Goal> {
  const now = Date.now();
  const deadline = Date.parse(i.deadline);
  const w0 = weeksBetween(now, deadline);
  const base = [slug(i.label), i.who ? slug(i.who) : randomUUID().slice(0, 4)].join("-");
  let label = base;
  for (let n = 2; store.goals().some((g) => g.ensName.startsWith(`${label}.`)); n++) label = `${base}-${n}`;

  const jar = await chain.createJar(i.label);
  const id = randomUUID().slice(0, 8);
  const pretty = new Date(deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const ensName = await names.register(label, {
    description: `${i.label} by ${pretty}`,
    url: `${publicUrl}/g/${label}`,
    "goal.target": `${i.targetUsdc} USDC`,
    "goal.deadline": i.deadline,
    "hedera.account": jar.account,
    "hedera.topic": jar.topic,
    "agent-context":
      "Goal Jar savings agent. Holds HBAR and USDC only. HBAR share falls from the starting level to 0% three weeks before the deadline. Every swap is capped at 25% of the jar and 1% slippage, and every decision is logged to the hedera.topic HCS topic. Send USDC or HBAR to hedera.account with a memo like 'Name: message' to contribute.",
  });

  const g: Goal = {
    id, ensName, label: i.label, targetUsdc: Number(i.targetUsdc), deadline, growth: i.growth,
    r0: START_SHARE[i.growth], w0, jarAccount: jar.account, topic: jar.topic, owner: i.owner ?? null,
    demoSpeed: i.demo ? DEMO_SPEED : 1, createdAt: now, lastRunReal: 0, lastDepositTs: now,
    nextPullSimTs: now, locked: false, closed: false,
    feed: [{ simTs: now, realTs: now, action: "create", sentence: `Jar created. Name: ${ensName}.` }],
  };
  store.add(g, jar.privateKey);
  return g;
}

export async function view(chain: Chain, g: Goal, now = Date.now()) {
  const s = await snapshot(chain, g, now);
  return {
    id: g.id, ensName: g.ensName, label: g.label, targetUsdc: g.targetUsdc,
    deadline: new Date(g.deadline).toISOString().slice(0, 10), growth: g.growth,
    jarAccount: g.jarAccount, topic: g.topic, owner: g.owner, demo: g.demoSpeed > 1, closed: g.closed,
    mode: chain.mode,
    now: new Date(s.simTs).toISOString(),
    weeksLeft: s.weeksLeft, price: s.price, hbar: s.hbar, usdc: s.usdc, value: s.value,
    progress: Math.min(1, s.value / g.targetUsdc), worstCase: s.worstCase, weekly: s.weekly,
    hbarShare: s.value > 0 ? s.hbarValue / s.value : 0,
    targetShare: glideShare(g.r0, s.weeksLeft, g.w0),
    status: s.status,
    feed: [...g.feed].reverse().slice(0, 50),
  };
}

export async function closeGoal(chain: Chain, store: Store, g: Goal) {
  const jar = { account: g.jarAccount, privateKey: store.jarKey(g.jarAccount) };
  const s = await chain.balances(g.jarAccount);
  const px = await chain.price();
  if (s.hbar * px.price > 0.01) await chain.swap(jar, { type: "sell_hbar", usdc: s.hbar * px.price });
  const after = await chain.balances(g.jarAccount);
  const tx = g.owner ? await chain.payOut(jar, g.owner) : null;
  g.closed = true;
  g.feed.push({
    simTs: Date.now(), realTs: Date.now(), action: "close", usdc: after.usdc,
    sentence: g.owner ? `Jar closed. Sent ${after.usdc.toFixed(2)} USDC to you.` : `Jar closed with ${after.usdc.toFixed(2)} USDC.`,
    txId: tx?.txId, url: tx?.url,
  });
  store.update(g);
}

export function goalBacktest(g: Goal, weeklyPrices: number[]) {
  const weeks = Math.max(4, Math.min(weeklyPrices.length, Math.round(g.w0)));
  return backtest({ targetUsdc: g.targetUsdc, growth: g.growth, weeklyPrices: weeklyPrices.slice(-weeks) });
}
