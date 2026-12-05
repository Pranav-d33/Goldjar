import {
  decide, guard, simNow, status as goalStatus, weeklyAmount, weeksBetween, worstCase,
  ALLOWED_PAIR, DUST_USDC, LOCK_WEEKS, MAX_SLIPPAGE, WEEK_MS, isDip, type CycleRecord, type Status,
} from "@goaljar/core";
import type { Chain } from "./ports";
import type { FeedItem, Goal, Store } from "./store";
import { dipExtra, sentence } from "./llm";

export type Clock = () => number;

export function goalTime(g: Goal, now: number) {
  const simTs = simNow(g.createdAt, now, g.demoSpeed);
  const weeksLeft = Math.max(0, weeksBetween(simTs, g.deadline));
  return { simTs, weeksLeft, weeksElapsed: g.w0 - weeksLeft };
}

export async function snapshot(chain: Chain, g: Goal, now: number) {
  const { simTs, weeksLeft, weeksElapsed } = goalTime(g, now);
  const [bal, px] = await Promise.all([chain.balances(g.jarAccount), chain.price()]);
  const hbarValue = bal.hbar * px.price;
  const value = bal.usdc + hbarValue;
  const status: Status = goalStatus({
    targetUsdc: g.targetUsdc, weeksElapsed, totalWeeks: g.w0, usdc: bal.usdc, hbarValueUsdc: hbarValue,
  });
  return {
    simTs, weeksLeft, weeksElapsed, ...bal, ...px, hbarValue, value,
    worstCase: worstCase(bal.usdc, hbarValue),
    weekly: weeklyAmount(g.targetUsdc, value, weeksLeft),
    status,
  };
}

/** One agent cycle for one goal: gifts, weekly pull, decide, guard, swap, log, explain. */
export async function runCycle(chain: Chain, store: Store, g: Goal, now: number): Promise<FeedItem[]> {
  if (g.closed) return [];
  const added: FeedItem[] = [];
  const jar = { account: g.jarAccount, privateKey: store.jarKey(g.jarAccount) };
  const t0 = goalTime(g, now);
  chain.tick?.(t0.simTs);

  const record = async (
    rec: Omit<CycleRecord, "status" | "weeksLeft" | "target" | "extra"> & Partial<CycleRecord>,
    hcs: object,
    tx?: { txId: string; url: string },
  ) => {
    const s = await snapshot(chain, g, now);
    const full: CycleRecord = { weeksLeft: s.weeksLeft, target: 0, extra: 0, status: s.status, ...rec };
    const log = await chain.log(g.topic, {
      v: 1, goal: g.ensName, ts: new Date(s.simTs).toISOString(),
      inputs: { price: round(s.price), avg7: round(s.avg7), weeksLeft: round(s.weeksLeft), hbar: round(s.hbar), usdc: round(s.usdc) },
      ...hcs, tx: tx?.txId,
    });
    const item: FeedItem = {
      simTs: s.simTs, realTs: now, action: rec.action, usdc: rec.usdc,
      sentence: await sentence(full), reason: rec.guardReason, txId: tx?.txId ?? log.txId, url: tx?.url || log.url,
      hcsSeq: log.seq, status: s.status,
    };
    g.feed.push(item);
    added.push(item);
  };

  // 1. contributions since last cycle
  for (const d of await chain.depositsSince(g.jarAccount, g.lastDepositTs)) {
    g.lastDepositTs = Math.max(g.lastDepositTs, d.ts);
    if (g.seenDeposits?.includes(d.txId)) continue;
    g.seenDeposits = [...(g.seenDeposits ?? []), d.txId].slice(-100);
    store.update(g); // persist before the slow part, so a failed cycle can't replay it
    const from = d.memo.includes(":") ? d.memo.split(":")[0].trim() : d.from;
    const memo = d.memo.includes(":") ? d.memo.split(":").slice(1).join(":").trim() : d.memo;
    await record({ action: "gift", usdc: d.amount, from, memo }, { action: { type: "gift", usdc: d.amount, from: d.from, memo } }, { txId: d.txId, url: d.url ?? "" });
  }

  // 2. weekly auto-save
  if (g.owner && t0.simTs >= g.nextPullSimTs && t0.weeksLeft > 0) {
    const s = await snapshot(chain, g, now);
    const pulled = s.weekly > 0 ? await chain.pull(jar, g.owner, s.weekly) : null;
    g.nextPullSimTs += WEEK_MS;
    if (pulled) await record({ action: "pull", usdc: pulled.usdc }, { action: { type: "pull", usdc: pulled.usdc } }, pulled);
  }

  // 3. rebalance toward the plan
  const s = await snapshot(chain, g, now);
  const dip = isDip({ price: s.price, avg7: s.avg7, weeksLeft: s.weeksLeft });
  const llmExtra = dip ? await dipExtra({ price: s.price, avg7: s.avg7, vol7: Math.abs(s.price / s.avg7 - 1), weeksLeft: s.weeksLeft }) : 0;
  const d = decide({ price: s.price, avg7: s.avg7, weeksLeft: s.weeksLeft, weeksAtStart: g.w0, r0: g.r0, hbar: s.hbar, usdc: s.usdc, llmExtra });
  const plan = { glide: round(d.glide), extra: round(d.extra), target: round(d.target), actual: round(d.actual) };

  if (d.swap) {
    // Thin pool: halve the trade until it fits under the slippage cap. The guard still decides.
    let slippage = await chain.quoteSlippage(d.swap);
    for (let i = 0; i < 6 && slippage > MAX_SLIPPAGE && d.swap.usdc / 2 >= DUST_USDC; i++) {
      d.swap = { ...d.swap, usdc: d.swap.usdc / 2 };
      slippage = await chain.quoteSlippage(d.swap);
    }
    const gr = guard(d.swap, {
      pair: ALLOWED_PAIR, quotedSlippage: slippage, jarValueUsdc: s.value, weeksLeft: s.weeksLeft,
      swapsThisCycle: 0, destination: g.jarAccount, jarAccount: g.jarAccount,
    });
    if (gr.result === "pass") {
      const tx = await chain.swap(jar, d.swap);
      await record({ action: d.swap.type, usdc: d.swap.usdc, target: d.target, extra: d.extra },
        { plan, action: { type: d.swap.type, usdc: round(d.swap.usdc) }, guard: { result: "pass", slippage: round(slippage) } }, tx);
    } else if (shouldLogWait(g, s.simTs, gr.reason)) {
      await record({ action: "wait", guardReason: gr.reason, target: d.target },
        { plan, action: { type: "wait" }, guard: { result: "block", reason: gr.reason } });
    }
  } else if (s.weeksLeft <= LOCK_WEEKS && s.hbar * s.price < 0.01 && !g.locked) {
    g.locked = true;
    await record({ action: "lock" }, { plan, action: { type: "lock" } });
  } else if (added.length === 0 && shouldLogWait(g, s.simTs)) {
    await record({ action: "wait", target: d.target }, { plan, action: { type: "wait" } });
  }

  g.lastRunReal = now;
  store.update(g);
  return added;
}

/**
 * Log a "wait" at most once per simulated week, or sooner if the reason changed, so the feed
 * stays readable. Every cycle still runs; only the feed line is skipped.
 */
function shouldLogWait(g: Goal, simTs: number, reason = "") {
  const last = [...g.feed].reverse().find((f) => f.action === "wait");
  return !last || simTs - last.simTs >= WEEK_MS || (last.reason ?? "") !== reason;
}

const round = (n: number) => Math.round(n * 1e4) / 1e4;
