import { WEEK_MS, weeksBetween } from "./clock";
import { glideShare, MIN_GROWTH_WEEKS, START_SHARE, type GrowthLevel } from "./plan";

/** What the saver sees before confirming: weekly amount and the safety-shift schedule. */
export function preview(i: { targetUsdc: number; deadline: string; growth: GrowthLevel }, now = Date.now()) {
  const w0 = weeksBetween(now, Date.parse(i.deadline));
  const r0 = START_SHARE[i.growth];
  const weeks = Math.max(1, Math.ceil(w0));
  const schedule = Array.from({ length: weeks }, (_, k) => ({
    week: k + 1,
    date: new Date(now + k * WEEK_MS).toISOString().slice(0, 10),
    hbarShare: Math.round(glideShare(r0, w0 - k, w0) * 100) / 100,
  }));
  const lockDate = new Date(Date.parse(i.deadline) - 3 * WEEK_MS).toISOString().slice(0, 10);
  return {
    weeks: w0,
    weekly: Number(i.targetUsdc) / Math.max(1, w0),
    startShare: w0 < MIN_GROWTH_WEEKS ? 0 : r0,
    lockDate,
    schedule,
  };
}
