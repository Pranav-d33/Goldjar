import type { Status } from "@goaljar/core";

export const WORKER = process.env.NEXT_PUBLIC_WORKER_URL ?? "http://localhost:8787";

export type FeedItem = {
  simTs: number;
  action: string;
  usdc?: number;
  sentence: string;
  txId?: string;
  url?: string;
  hcsSeq?: number;
};

export type GoalView = {
  id: string;
  ensName: string;
  label: string;
  targetUsdc: number;
  deadline: string;
  growth: "low" | "medium" | "high";
  jarAccount: string;
  topic: string;
  owner: string | null;
  demo: boolean;
  closed: boolean;
  mode: "sim" | "hedera";
  now: string;
  weeksLeft: number;
  price: number;
  hbar: number;
  usdc: number;
  value: number;
  progress: number;
  worstCase: number;
  weekly: number;
  hbarShare: number;
  targetShare: number;
  status: Status;
  feed: FeedItem[];
};

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(WORKER + path, {
      method: init?.method ?? "GET",
      headers: init?.body ? { "content-type": "application/json" } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("The agent is offline right now. Jars and their history are safe on Hedera; try again in a bit.");
  }
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
  return body as T;
}

export const usd = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: n < 100 ? 2 : 0 })} USDC`;
export const pct = (n: number) => `${Math.round(n * 100)}%`;
