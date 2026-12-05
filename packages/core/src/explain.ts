import type { Status } from "./plan";

export type CycleRecord = {
  action: "buy_hbar" | "sell_hbar" | "wait" | "pull" | "lock" | "gift";
  usdc?: number;
  weeksLeft: number;
  target: number;
  extra: number;
  guardReason?: string;
  from?: string;
  memo?: string;
  status: Status;
  projectedDate?: string;
};

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();
const weeks = (w: number) => (w >= 1.5 ? `${Math.round(w)} weeks` : w >= 0.5 ? "1 week" : "days");

export function statusLine(s: Status): string {
  if (s.kind === "on_track") return "On track.";
  if (s.kind === "ahead") return `Ahead by ${fmt(s.by)} USDC.`;
  return `Behind by ${fmt(s.by)} USDC.`;
}

/** Template sentence. Used directly, or as the fallback when the LLM call fails. */
export function explain(r: CycleRecord): string {
  const tail = statusLine(r.status);
  switch (r.action) {
    case "buy_hbar":
      return r.extra > 0
        ? `HBAR is below its weekly average, so I bought ${fmt(r.usdc!)} USDC of HBAR while the goal is ${weeks(r.weeksLeft)} away. ${tail}`
        : `Bought ${fmt(r.usdc!)} USDC of HBAR to keep ${Math.round(r.target * 100)}% in growth. ${tail}`;
    case "sell_hbar":
      return `Moved ${fmt(r.usdc!)} USDC from HBAR to USDC because the goal is ${weeks(r.weeksLeft)} away. ${tail}`;
    case "pull":
      return `Saved ${fmt(r.usdc!)} USDC from your weekly auto-save. ${tail}`;
    case "gift":
      return `${r.from ?? "Someone"} added ${fmt(r.usdc!)} USDC${r.memo ? `: "${r.memo}"` : ""}. ${tail}`;
    case "lock":
      return `Everything is in USDC now. The amount is locked in. ${tail}`;
    case "wait":
    default:
      return r.guardReason ? `Held off: ${r.guardReason}. ${tail}` : `Plan is on target; nothing to move. ${tail}`;
  }
}
