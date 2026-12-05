"use client";
import type { Status } from "@goaljar/core";
import { pct, usd, type FeedItem } from "../lib/api";

export function StatusLine({ status, big = false }: { status: Status; big?: boolean }) {
  const text = status.kind === "on_track" ? "On track" : status.kind === "ahead" ? `Ahead by ${usd(status.by)}` : `Behind by ${usd(status.by)}`;
  const tone = status.kind === "behind" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent";
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-semibold ${tone} ${big ? "text-lg" : "text-sm"}`}>
      <span className="h-2 w-2 rounded-full bg-current" />
      {text}
    </span>
  );
}

export function Progress({ value, target }: { value: number; target: number }) {
  const p = Math.min(1, value / target);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-3xl font-semibold tabular-nums">{usd(value)}</span>
        <span className="text-muted">of {usd(target)}</span>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${p * 100}%` }} />
      </div>
      <p className="mt-1.5 text-sm text-muted">{pct(p)} saved</p>
    </div>
  );
}

/** Current HBAR/USDC mix, with a marker where the plan wants it today. */
export function Mix({ hbarShare, targetShare }: { hbarShare: number; targetShare: number }) {
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded-full bg-accent/70">
        <div className="h-full bg-hbar transition-all duration-700" style={{ width: `${hbarShare * 100}%` }} />
        <div className="absolute top-0 h-full w-0.5 bg-ink" style={{ left: `calc(${targetShare * 100}% - 1px)` }} title="Plan for today" />
      </div>
      <div className="mt-2 flex justify-between text-sm">
        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-hbar" />HBAR {pct(hbarShare)} <span className="text-muted">(growth)</span></span>
        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent/70" />USDC {pct(1 - hbarShare)} <span className="text-muted">(safe)</span></span>
      </div>
      <p className="mt-1 text-xs text-muted">Line = today&apos;s plan: {pct(targetShare)} HBAR</p>
    </div>
  );
}

const ICON: Record<string, string> = {
  buy_hbar: "↗", sell_hbar: "🛡", pull: "＋", gift: "🎁", lock: "🔒", wait: "·", create: "🫙", close: "✓",
};

export function Feed({ items, demo }: { items: FeedItem[]; demo: boolean }) {
  if (!items.length) return <p className="text-muted">Nothing yet. The agent checks in every {demo ? "10 seconds" : "10 minutes"}.</p>;
  return (
    <ol className="space-y-3">
      {items.map((f, i) => (
        <li key={`${f.simTs}-${i}`} className="flex gap-3">
          <span className="mt-0.5 w-6 shrink-0 text-center" aria-hidden>{ICON[f.action] ?? "·"}</span>
          <div className="min-w-0 flex-1">
            <p className="leading-snug">{f.sentence}</p>
            <p className="mt-0.5 text-xs text-muted">
              {new Date(f.simTs).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              {f.url ? <> · <a className="underline hover:text-ink" href={f.url} target="_blank" rel="noreferrer">proof on HashScan</a></>
                : f.txId?.startsWith("sim-") ? <> · simulated</> : null}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Weekly bars showing the planned HBAR share falling to zero. */
export function GlideBars({ schedule, lockDate }: { schedule: { week: number; date: string; hbarShare: number }[]; lockDate: string }) {
  const bars = schedule.length > 40 ? schedule.filter((_, i) => i % Math.ceil(schedule.length / 40) === 0) : schedule;
  return (
    <div>
      <div className="flex h-20 items-end gap-[2px]" aria-label="Planned HBAR share each week">
        {bars.map((s) => (
          <div key={s.week} className="flex-1 rounded-t-sm bg-hbar/80" style={{ height: `${Math.max(2, s.hbarShare * 100)}%` }} title={`${s.date}: ${pct(s.hbarShare)} HBAR`} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>Now</span>
        <span>100% USDC from {new Date(lockDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
      </div>
    </div>
  );
}

export function Line({ a, b, labels }: { a: number[]; b: number[]; labels: [string, string] }) {
  const W = 600, H = 200, P = 8;
  const all = [...a, ...b];
  const max = Math.max(...all), min = Math.min(0, ...all);
  const x = (i: number) => P + (i / Math.max(1, a.length - 1)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
  const path = (s: number[]) => s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full" role="img" aria-label={`${labels[0]} versus ${labels[1]}`}>
        <path d={path(b)} fill="none" stroke="var(--color-warn)" strokeWidth={2.5} strokeDasharray="6 5" />
        <path d={path(a)} fill="none" stroke="var(--color-accent)" strokeWidth={3} />
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-sm">
        <span><span className="mr-1.5 inline-block h-0.5 w-4 bg-accent align-middle" />{labels[0]}</span>
        <span><span className="mr-1.5 inline-block h-0.5 w-4 border-t-2 border-dashed border-warn align-middle" />{labels[1]}</span>
      </div>
    </div>
  );
}
