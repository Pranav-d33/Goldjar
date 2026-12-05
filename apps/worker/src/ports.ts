import type { Swap } from "@goaljar/core";

export type Balances = { hbar: number; usdc: number };
export type Deposit = { from: string; token: "USDC" | "HBAR"; amount: number; memo: string; txId: string; url?: string; ts: number };
export type TxRef = { txId: string; url: string };

/** Everything the agent does on Hedera. Sim and real implementations share this shape. */
export interface Chain {
  readonly mode: "sim" | "hedera";
  createJar(label: string): Promise<{ account: string; topic: string; privateKey: string }>;
  balances(account: string): Promise<Balances>;
  /** USDC per HBAR now, plus the 7-day average. */
  price(): Promise<{ price: number; avg7: number }>;
  quoteSlippage(swap: Swap): Promise<number>;
  swap(jar: JarKeys, swap: Swap): Promise<TxRef>;
  /** Pull up to `usdc` from the owner's allowance. Returns null if no allowance. */
  pull(jar: JarKeys, owner: string, usdc: number): Promise<(TxRef & { usdc: number }) | null>;
  depositsSince(account: string, sinceTs: number): Promise<Deposit[]>;
  log(topic: string, message: object): Promise<TxRef & { seq: number }>;
  payOut(jar: JarKeys, to: string): Promise<TxRef>;
  /** Advance the simulated market (sim only); no-op on a real chain. */
  tick?(simTs: number): void;
}

export type JarKeys = { account: string; privateKey: string };

export type GoalRecords = {
  description: string;
  url: string;
  "goal.target": string;
  "goal.deadline": string;
  "hedera.account": string;
  "hedera.topic": string;
  "agent-context": string;
};

/** ENS: one subname per goal. */
export interface Names {
  readonly mode: "sim" | "ens";
  register(label: string, records: GoalRecords): Promise<string>;
  resolve(name: string): Promise<GoalRecords | null>;
}
