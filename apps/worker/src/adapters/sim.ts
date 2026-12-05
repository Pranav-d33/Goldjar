import type { Swap } from "@goaljar/core";
import { WEEK_MS } from "@goaljar/core";
import type { Balances, Chain, Deposit, GoalRecords, JarKeys, Names, TxRef } from "../ports";

/**
 * In-memory Hedera stand-in: a random-walk HBAR price, balances, allowances and an HCS log.
 * Lets the whole product run with no keys. Every tx id is prefixed "sim-" so it can't be
 * mistaken for a real one.
 */
export class SimChain implements Chain {
  readonly mode = "sim" as const;
  private n = 0;
  private bal = new Map<string, Balances>();
  private deposits = new Map<string, Deposit[]>();
  private history: { ts: number; price: number }[] = [];
  allowance = new Map<string, number>(); // owner -> USDC

  constructor(private p = 0.2, private seed = 42) {
    this.history.push({ ts: Date.now(), price: p });
  }

  private rand() {
    // mulberry32, deterministic so demos are repeatable
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private tx(): TxRef {
    const txId = `sim-${++this.n}`;
    return { txId, url: "" };
  }

  tick(simTs: number) {
    const last = this.history.at(-1)!;
    if (simTs <= last.ts) return;
    const weeks = (simTs - last.ts) / WEEK_MS;
    const shock = (this.rand() - 0.5) * 0.16 * Math.sqrt(Math.max(weeks, 0.01));
    this.p = Math.max(0.02, last.price * (1 + shock));
    this.history.push({ ts: simTs, price: this.p });
    if (this.history.length > 500) this.history.shift();
  }

  async createJar() {
    const id = `0.0.${9000 + ++this.n}`;
    this.bal.set(id, { hbar: 0, usdc: 0 });
    return { account: id, topic: `0.0.${19000 + this.n}`, privateKey: "sim" };
  }

  async balances(account: string) {
    return { ...(this.bal.get(account) ?? { hbar: 0, usdc: 0 }) };
  }

  async price() {
    const last = this.history.at(-1)!;
    const week = this.history.filter((h) => h.ts >= last.ts - WEEK_MS);
    const avg7 = week.reduce((s, h) => s + h.price, 0) / week.length;
    return { price: last.price, avg7 };
  }

  /** Slippage grows with trade size; `depthUsdc` is the trade that costs 1%. */
  depthUsdc = 50;
  async quoteSlippage(swap: Swap) {
    return (0.01 * swap.usdc) / this.depthUsdc;
  }

  async swap(jar: JarKeys, swap: Swap) {
    const b = this.bal.get(jar.account)!;
    if (swap.type === "buy_hbar") { b.usdc -= swap.usdc; b.hbar += swap.usdc / this.p; }
    else { b.usdc += swap.usdc; b.hbar -= swap.usdc / this.p; }
    return this.tx();
  }

  async pull(jar: JarKeys, owner: string, usdc: number) {
    const left = this.allowance.get(owner) ?? 0;
    const amt = Math.min(left, usdc);
    if (amt <= 0) return null;
    this.allowance.set(owner, left - amt);
    this.bal.get(jar.account)!.usdc += amt;
    return { ...this.tx(), usdc: amt };
  }

  /** Sim-only: someone sends money to the jar with a memo. */
  gift(account: string, from: string, usdc: number, memo: string, ts: number) {
    this.bal.get(account)!.usdc += usdc;
    const d: Deposit = { from, token: "USDC", amount: usdc, memo, txId: this.tx().txId, ts };
    this.deposits.set(account, [...(this.deposits.get(account) ?? []), d]);
    return d;
  }

  async depositsSince(account: string, sinceTs: number) {
    return (this.deposits.get(account) ?? []).filter((d) => d.ts > sinceTs);
  }

  async log() {
    return { ...this.tx(), seq: this.n };
  }

  async payOut(jar: JarKeys) {
    this.bal.set(jar.account, { hbar: 0, usdc: 0 });
    return this.tx();
  }
}

export class SimNames implements Names {
  readonly mode = "sim" as const;
  private map = new Map<string, GoalRecords>();
  constructor(private parent = "goaljar.eth") {}
  async register(label: string, records: GoalRecords) {
    const name = `${label}.${this.parent}`;
    this.map.set(name, records);
    return name;
  }
  async resolve(name: string) {
    return this.map.get(name) ?? null;
  }
}
