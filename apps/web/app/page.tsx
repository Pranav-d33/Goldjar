"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { preview, type GrowthLevel } from "@goaljar/core";
import { api, pct, usd, type GoalView } from "../lib/api";
import { GlideBars } from "../components/ui";

const GROWTH: { id: GrowthLevel; name: string; hint: string }[] = [
  { id: "low", name: "Low", hint: "30% in HBAR at the start" },
  { id: "medium", name: "Medium", hint: "50% in HBAR at the start" },
  { id: "high", name: "High", hint: "70% in HBAR at the start" },
];

const inWeeks = (w: number) => new Date(Date.now() + w * 7 * 864e5).toISOString().slice(0, 10);

export default function Home() {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [deadline, setDeadline] = useState(inWeeks(14));
  const [growth, setGrowth] = useState<GrowthLevel>("medium");
  const [who, setWho] = useState("");
  const [demo, setDemo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [find, setFind] = useState("");

  const plan = useMemo(() => {
    const t = Number(amount);
    if (!(t > 0) || !deadline || Date.parse(deadline) <= Date.now() + 864e5) return null;
    return preview({ targetUsdc: t, deadline, growth });
  }, [amount, deadline, growth]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const g = await api<GoalView>("/goals", { method: "POST", body: { label, who, targetUsdc: Number(amount), deadline, growth, demo } });
      router.push(`/goal/${g.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the jar.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="pt-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Save for one thing, by one date.</h1>
        <p className="mt-3 text-lg text-muted">
          Tell us what, how much and when. An agent saves toward it, grows it a little early on, and moves it all
          to USDC as the date gets close, so a late price drop can&apos;t ruin it.
        </p>
      </section>

      <form onSubmit={create} className="card space-y-5">
        <div>
          <label className="label" htmlFor="label">What are you saving for?</label>
          <input id="label" className="input" placeholder="Laptop" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} required />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="amount">How much? (USDC)</label>
            <input id="amount" className="input tabular-nums" inputMode="decimal" placeholder="400" value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} required />
          </div>
          <div>
            <label className="label" htmlFor="deadline">By when?</label>
            <input id="deadline" type="date" className="input" value={deadline} min={inWeeks(1)} onChange={(e) => setDeadline(e.target.value)} required />
          </div>
        </div>

        <fieldset>
          <legend className="label">How much growth early on?</legend>
          <div className="grid grid-cols-3 gap-2">
            {GROWTH.map((g) => (
              <button type="button" key={g.id} onClick={() => setGrowth(g.id)} aria-pressed={growth === g.id}
                className={`rounded-xl border px-3 py-3 text-left transition ${growth === g.id ? "border-accent bg-accent-soft" : "border-line hover:bg-line/40"}`}>
                <span className="block font-medium">{g.name}</span>
                <span className="block text-xs text-muted">{g.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {plan && (
          <div className="rounded-xl bg-bg p-4">
            <p className="text-lg">
              Save <strong className="tabular-nums">{usd(plan.weekly)}</strong> a week.
              {plan.startShare > 0
                ? <> {pct(plan.startShare)} in HBAR now, falling to 0% by {new Date(plan.lockDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.</>
                : <> It&apos;s under 4 weeks away, so it all stays in USDC.</>}
            </p>
            {plan.startShare > 0 && <div className="mt-4"><GlideBars schedule={plan.schedule} lockDate={plan.lockDate} /></div>}
          </div>
        )}

        <details className="text-sm">
          <summary className="cursor-pointer text-muted">More options</summary>
          <div className="mt-3 space-y-3">
            <div>
              <label className="label" htmlFor="who">Your first name (for the jar&apos;s name)</label>
              <input id="who" className="input" placeholder="Riya" value={who} onChange={(e) => setWho(e.target.value)} maxLength={20} />
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
              Demo speed: one week passes every minute
            </label>
          </div>
        </details>

        {error && <p className="rounded-xl bg-warn-soft px-4 py-3 text-warn" role="alert">{error}</p>}
        <button className="btn w-full" disabled={busy || !plan || !label}>{busy ? "Setting up your jar…" : "Start my jar"}</button>
        <p className="text-center text-xs text-muted">No wallet needed to start. Testnet only, no real money.</p>
      </form>

      <form className="card" onSubmit={(e) => { e.preventDefault(); if (find.trim()) router.push(`/g/${encodeURIComponent(find.trim().toLowerCase())}`); }}>
        <label className="label" htmlFor="find">Chipping in for someone? Type their jar&apos;s name.</label>
        <div className="flex gap-2">
          <input id="find" className="input" placeholder="laptop-riya.goaljar.eth" value={find} onChange={(e) => setFind(e.target.value)} />
          <button className="btn-ghost shrink-0">Find</button>
        </div>
      </form>
    </div>
  );
}
