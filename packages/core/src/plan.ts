export type GrowthLevel = "low" | "medium" | "high";

export const START_SHARE: Record<GrowthLevel, number> = {
  low: 0.3,
  medium: 0.5,
  high: 0.7,
};

/** Weeks before the deadline when the jar must be 100% USDC. */
export const LOCK_WEEKS = 3;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Goals shorter than this start, and stay, in USDC. */
export const MIN_GROWTH_WEEKS = 4;

/**
 * Target HBAR share: falls in a straight line from r0 to 0 at LOCK_WEEKS before the deadline.
 * s(t) = r0 * clamp((W - 3) / (W0 - 3), 0, 1)
 */
export function glideShare(r0: number, weeksLeft: number, weeksAtStart: number): number {
  if (weeksAtStart < MIN_GROWTH_WEEKS) return 0;
  return r0 * clamp((weeksLeft - LOCK_WEEKS) / (weeksAtStart - LOCK_WEEKS), 0, 1);
}

/** (target - current value) / weeks left, never below zero. Gifts lower it automatically. */
export function weeklyAmount(targetUsdc: number, currentValue: number, weeksLeft: number): number {
  const remaining = Math.max(0, targetUsdc - currentValue);
  if (remaining === 0) return 0;
  return weeksLeft <= 1 ? remaining : remaining / weeksLeft;
}

export type Status =
  | { kind: "on_track" }
  | { kind: "ahead"; by: number }
  | { kind: "behind"; by: number };

/** Value if HBAR fell 30% right now. */
export function worstCase(usdc: number, hbarValueUsdc: number): number {
  return usdc + 0.7 * hbarValueUsdc;
}

/**
 * Compare stress-tested value against the expected path. Savings go in at the start of each
 * week, so the current week counts as due. Within ±5% of expected is on track.
 */
export function status(params: {
  targetUsdc: number;
  weeksElapsed: number;
  totalWeeks: number;
  usdc: number;
  hbarValueUsdc: number;
}): Status {
  const { targetUsdc, weeksElapsed, totalWeeks, usdc, hbarValueUsdc } = params;
  const expected = totalWeeks <= 0 ? targetUsdc : targetUsdc * clamp((Math.floor(weeksElapsed) + 1) / Math.ceil(totalWeeks), 0, 1);
  const value = worstCase(usdc, hbarValueUsdc);
  const band = 0.05 * expected;
  if (value > expected + band) return { kind: "ahead", by: value - expected };
  if (value < expected - band) return { kind: "behind", by: expected - value };
  return { kind: "on_track" };
}
