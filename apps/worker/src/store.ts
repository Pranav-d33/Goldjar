import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { GrowthLevel, Status } from "@goaljar/core";

export type FeedItem = {
  simTs: number;
  realTs: number;
  action: "buy_hbar" | "sell_hbar" | "wait" | "pull" | "lock" | "gift" | "create" | "close";
  usdc?: number;
  sentence: string;
  /** Why the agent held off, for waits blocked by a guard. */
  reason?: string;
  txId?: string;
  url?: string;
  hcsSeq?: number;
  status?: Status;
};

export type Goal = {
  id: string;
  ensName: string;
  label: string;
  targetUsdc: number;
  deadline: number; // ms epoch, sim time
  growth: GrowthLevel;
  r0: number;
  w0: number;
  jarAccount: string;
  topic: string;
  owner: string | null;
  demoSpeed: number;
  createdAt: number; // real ms
  lastRunReal: number;
  lastDepositTs: number;
  /** Recent deposit tx ids, so a deposit is never counted twice. */
  seenDeposits?: string[];
  nextPullSimTs: number;
  locked: boolean;
  closed: boolean;
  feed: FeedItem[];
};

type Data = { goals: Goal[]; keys: Record<string, string> };

/**
 * Single-process JSON store. Jar keys are kept apart from goals and encrypted with
 * JAR_KEY_SECRET (AES-256-GCM). path = null keeps everything in memory (sim mode).
 */
export class Store {
  private data: Data = { goals: [], keys: {} };
  private key: Buffer;

  constructor(private path: string | null, secret = process.env.JAR_KEY_SECRET ?? "dev-only-secret") {
    this.key = scryptSync(secret, "goaljar", 32);
    if (path && existsSync(path)) this.data = JSON.parse(readFileSync(path, "utf8"));
  }

  private save() {
    if (!this.path) return;
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.data, null, 2));
  }

  goals() { return this.data.goals; }
  get(id: string) { return this.data.goals.find((g) => g.id === id); }
  byName(name: string) { return this.data.goals.find((g) => g.ensName === name.toLowerCase()); }

  add(g: Goal, privateKey: string) {
    this.data.goals.push(g);
    this.data.keys[g.jarAccount] = this.encrypt(privateKey);
    this.save();
  }

  update(g: Goal) {
    const i = this.data.goals.findIndex((x) => x.id === g.id);
    this.data.goals[i] = g;
    this.save();
  }

  jarKey(account: string): string {
    return this.decrypt(this.data.keys[account]);
  }

  private encrypt(plain: string) {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.key, iv);
    const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
    return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
  }

  private decrypt(blob: string) {
    const [iv, tag, enc] = blob.split(".").map((s) => Buffer.from(s, "base64"));
    const d = createDecipheriv("aes-256-gcm", this.key, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  }
}
