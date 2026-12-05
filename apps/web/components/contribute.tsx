"use client";
import { useState } from "react";
import { api, type GoalView } from "../lib/api";

/** Gift form. Sim mode sends it through the worker; on testnet it shows exactly what to send from a wallet. */
export function Contribute({ goal, onDone }: { goal: GoalView; onDone: (g: GoalView) => void }) {
  const [from, setFrom] = useState("");
  const [usdc, setUsdc] = useState("10");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fullMemo = `${from || "Your name"}: ${memo || "message"}`.slice(0, 100);

  if (goal.closed) return <p className="text-muted">This jar is closed.</p>;

  if (goal.mode === "hedera") {
    return (
      <div className="space-y-3">
        <p>Send USDC or HBAR from any Hedera wallet (HashPack works) to:</p>
        <Copy value={goal.jarAccount} />
        <p className="text-sm text-muted">Put this in the memo so they know it&apos;s from you:</p>
        <div className="grid grid-cols-2 gap-2">
          <input className="input" placeholder="Your name" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={30} />
          <input className="input" placeholder="Happy birthday!" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={60} />
        </div>
        <Copy value={fullMemo} />
        <p className="text-xs text-muted">It shows up in the jar within one agent check-in.</p>
      </div>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      onDone(await api<GoalView>(`/goals/${goal.id}/gift`, { method: "POST", body: { from: from || "A friend", usdc: Number(usdc), memo: `${from || "A friend"}: ${memo}` } }));
      setMsg("Sent. Thank you!");
      setMemo("");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Couldn't send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <input className="input" placeholder="Your name" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={30} required />
        <input className="input tabular-nums" inputMode="decimal" value={usdc} onChange={(e) => setUsdc(e.target.value.replace(/[^0-9.]/g, ""))} aria-label="Amount in USDC" />
      </div>
      <input className="input" placeholder="A message (optional)" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={60} />
      <button className="btn w-full" disabled={busy || !(Number(usdc) > 0)}>{busy ? "Sending…" : `Add ${usdc || 0} USDC`}</button>
      {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
      <p className="text-xs text-muted">Simulated money: the worker is running without Hedera keys.</p>
    </form>
  );
}

export function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-bg px-4 py-3 text-left font-mono text-sm">
      <span className="truncate">{value}</span>
      <span className="shrink-0 font-sans text-xs text-muted">{done ? "Copied" : "Copy"}</span>
    </button>
  );
}
