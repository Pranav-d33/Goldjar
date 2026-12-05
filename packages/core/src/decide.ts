import { LOCK_WEEKS, glideShare } from "./plan";

/** Below this USDC value, leftover HBAR is ignored. */
export const DUST_USDC = 0.01;

export const REBALANCE_BAND = 0.05;
export const MAX_DIP_EXTRA = 0.1;
export const DIP_MIN_WEEKS = 4;
export const DIP_PRICE_RATIO = 0.95;
export const MAX_SLIPPAGE = 0.01;
export const MAX_SWAP_SHARE = 0.25;

export type Swap = { type: "buy_hbar" | "sell_hbar"; usdc: number };

export type CycleInputs = {
  price: number; // USDC per HBAR
  avg7: number;
  weeksLeft: number;
  weeksAtStart: number;
  r0: number;
  hbar: number; // HBAR units held
  usdc: number;
  llmExtra?: number; // untrusted, clamped here
};

export type Decision = {
  glide: number;
  extra: number;
  target: number;
  actual: number;
  swap: Swap | null;
};

export const isDip = (i: Pick<CycleInputs, "price" | "avg7" | "weeksLeft">) =>
  i.weeksLeft > DIP_MIN_WEEKS && i.price < DIP_PRICE_RATIO * i.avg7;

/** Pure: given balances and price, what share should be HBAR and which swap closes the gap. */
export function decide(i: CycleInputs): Decision {
  const glide = glideShare(i.r0, i.weeksLeft, i.weeksAtStart);
  const raw = Number.isFinite(i.llmExtra) ? (i.llmExtra as number) : 0;
  const extra = isDip(i) ? Math.min(MAX_DIP_EXTRA, Math.max(0, raw)) : 0;
  const target = glide + extra;

  const hbarValue = i.hbar * i.price;
  const jarValue = hbarValue + i.usdc;
  const actual = jarValue > 0 ? hbarValue / jarValue : 0;

  let swap: Swap | null = null;
  // In the lock window any HBAR left over is sold, even inside the band.
  const mustExit = i.weeksLeft <= LOCK_WEEKS && hbarValue >= DUST_USDC;
  if (jarValue > 0 && (mustExit || Math.abs(actual - target) > REBALANCE_BAND)) {
    const gap = mustExit ? hbarValue : Math.abs(actual - target) * jarValue;
    const usdc = Math.min(gap, MAX_SWAP_SHARE * jarValue);
    swap = { type: actual < target ? "buy_hbar" : "sell_hbar", usdc };
  }
  return { glide, extra, target, actual, swap };
}

export type GuardResult = { result: "pass" } | { result: "block"; reason: string };

export const ALLOWED_PAIR = "HBAR/USDC";

/** Hard limits checked before every swap. Independent of decide() so a bad plan still can't pass. */
export function guard(
  swap: Swap,
  ctx: {
    pair: string;
    quotedSlippage: number;
    jarValueUsdc: number;
    weeksLeft: number;
    swapsThisCycle: number;
    destination: string;
    jarAccount: string;
  },
): GuardResult {
  if (ctx.pair !== ALLOWED_PAIR) return { result: "block", reason: `pair ${ctx.pair} not allowed` };
  if (!(swap.usdc > 0)) return { result: "block", reason: "swap amount must be positive" };
  if (ctx.quotedSlippage > MAX_SLIPPAGE) return { result: "block", reason: "slippage above 1%, waiting a cycle" };
  if (swap.usdc > MAX_SWAP_SHARE * ctx.jarValueUsdc + 1e-9)
    return { result: "block", reason: "swap above 25% of jar value" };
  if (swap.type === "buy_hbar" && ctx.weeksLeft <= LOCK_WEEKS)
    return { result: "block", reason: "no HBAR buys in the last 3 weeks" };
  if (ctx.swapsThisCycle >= 1) return { result: "block", reason: "one swap per cycle" };
  if (ctx.destination !== ctx.jarAccount) return { result: "block", reason: "destination must be the jar" };
  return { result: "pass" };
}
