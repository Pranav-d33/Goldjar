export const WEEK_MS = 7 * 24 * 3600 * 1000;

/** demoSpeed 1 = real time; 10080 = one simulated week per real minute. */
export function simNow(createdAt: number, now: number, demoSpeed: number): number {
  return createdAt + (now - createdAt) * demoSpeed;
}

export function weeksBetween(from: number, to: number): number {
  return (to - from) / WEEK_MS;
}
