"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { api, usd, type GoalView } from "../../../lib/api";
import { useGoal } from "../../../lib/useGoal";
import { Feed, Line, Mix, Progress, StatusLine } from "../../../components/ui";
import { Contribute, Copy } from "../../../components/contribute";
import { rememberJar } from "../../../lib/myJars";

type Backtest = { source: string; points: { week: number; withShift: number; withoutShift: number }[]; worstWeekWith: number; worstWeekWithout: number; paidWith: number; paidWithout: number };

export default function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { goal: g, setGoal, error } = useGoal(`/goals/${id}`);
  const [bt, setBt] = useState<Backtest | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => { if (g) rememberJar({ id: g.id, label: g.label, ensName: g.ensName, createdAt: Date.now() }); }, [g?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !g) return <p className="card text-warn">{error}</p>;
  if (!g) return <p className="card text-muted">Loading your jar…</p>;

  const latest = g.feed.find((f) => f.action !== "create");
  const act = async (label: string, fn: () => Promise<GoalView>) => {
    setBusy(label);
    try { setGoal(await fn()); } finally { setBusy(""); }
  };
  const weeksLeft = Math.max(0, Math.round(g.weeksLeft));
  const publicPath = `/g/${g.ensName}`;

  return (
    <div className="space-y-5">
      <section className="card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{g.label}</h1>
            <p className="text-muted">
              by {new Date(g.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
              {" · "}{g.closed ? "closed" : weeksLeft > 0 ? `${weeksLeft} week${weeksLeft === 1 ? "" : "s"} left` : "due now"}
            </p>
          </div>
          <StatusLine status={g.status} big />
        </div>
        {latest && <p className="rounded-xl bg-bg px-4 py-3 text-lg leading-snug">{latest.sentence}</p>}
        <Progress value={g.value} target={g.targetUsdc} />
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-bg p-3">
            <p className="text-muted">If HBAR fell 30% today</p>
            <p className="text-lg font-semibold tabular-nums">you&apos;d still have {usd(g.worstCase)}</p>
          </div>
          <div className="rounded-xl bg-bg p-3">
            <p className="text-muted">To stay on plan</p>
            <p className="text-lg font-semibold tabular-nums">{g.weekly > 0 ? `${usd(g.weekly)} a week` : "Nothing more needed"}</p>
          </div>
        </div>
        <Mix hbarShare={g.hbarShare} targetShare={g.targetShare} />
        {g.demo && <p className="text-xs text-muted">Demo speed: a week passes every minute. Today in the jar: {new Date(g.now).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.</p>}
      </section>

      {!g.closed && !g.owner && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Auto-save</h2>
          {g.mode === "sim" ? (
            <>
              <p className="text-muted">Approve once, and the agent pulls your weekly amount, never more.</p>
              <button className="btn" disabled={!!busy} onClick={() => act("allow", () => api(`/goals/${g.id}/allow`, { method: "POST", body: { usdc: g.targetUsdc } }))}>
                {busy === "allow" ? "Approving…" : `Approve up to ${usd(g.targetUsdc)}`}
              </button>
            </>
          ) : (
            <p className="text-muted">In HashPack, approve a USDC allowance for the jar account <span className="font-mono">{g.jarAccount}</span>. The agent pulls at most the weekly amount.</p>
          )}
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">Let family chip in</h2>
        <p className="text-muted">Share the jar&apos;s name. Anyone can find it and add money.</p>
        <Copy value={g.ensName} />
        <Link href={publicPath} className="text-sm underline">Open the public page →</Link>
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold">What the agent did</h2>
        <Feed items={g.feed} demo={g.demo} />
        <p className="text-xs text-muted">
          Every decision is written to Hedera topic{" "}
          {g.mode === "hedera" ? <a className="underline" href={`https://hashscan.io/testnet/topic/${g.topic}`} target="_blank" rel="noreferrer">{g.topic}</a> : <span>{g.topic} (simulated)</span>}.
        </p>
      </section>

      <section className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Would the safety shift have helped?</h2>
          {!bt && <button className="btn-ghost" disabled={!!busy} onClick={async () => { setBusy("bt"); try { setBt(await api(`/goals/${g.id}/backtest`)); } finally { setBusy(""); } }}>{busy === "bt" ? "Running…" : "Replay on real prices"}</button>}
        </div>
        {bt && (
          <>
            <Line a={bt.points.map((p) => p.withShift)} b={bt.points.map((p) => p.withoutShift)} labels={["With Goal Jar", "Holding HBAR to the end"]} />
            <p>
              Same goal on the last {bt.points.length} weeks of real HBAR prices. To reach {usd(g.targetUsdc)} you&apos;d put in{" "}
              <strong>{usd(bt.paidWith)}</strong> with Goal Jar, or <strong>{usd(bt.paidWithout)}</strong> holding HBAR to the end.
              The worst single week costs {usd(bt.worstWeekWith)} instead of {usd(bt.worstWeekWithout)}.
            </p>
            <p className="text-xs text-muted">Prices: {bt.source}.</p>
          </>
        )}
      </section>

      {g.mode === "sim" && !g.closed && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Try a gift</h2>
          <Contribute goal={g} onDone={setGoal} />
        </section>
      )}

      {!g.closed && (
        <div className="text-center">
          <button className="btn-ghost" disabled={!!busy} onClick={() => { if (confirm("Close the jar? Any HBAR is sold and everything is returned as USDC.")) act("close", () => api(`/goals/${g.id}/close`, { method: "POST" })); }}>
            {busy === "close" ? "Closing…" : "Close the jar"}
          </button>
        </div>
      )}
    </div>
  );
}
