"use client";
import { use } from "react";
import Link from "next/link";
import { type GoalView } from "../../../lib/api";
import { useGoal } from "../../../lib/useGoal";
import { Feed, Progress, StatusLine } from "../../../components/ui";
import { Contribute } from "../../../components/contribute";

type Resolved = { name: string; records: Record<string, string>; goal: GoalView | null };

export default function PublicGoal({ params }: { params: Promise<{ name: string }> }) {
  const { name } = use(params);
  const { goal: g, setGoal, error } = useGoal(`/resolve/${encodeURIComponent(decodeURIComponent(name))}`, (r: Resolved) => r.goal);

  if (error && !g) return <p className="card">{error === "No goal with that name." ? <>No jar called <span className="font-mono">{decodeURIComponent(name)}</span>. Check the spelling.</> : error}</p>;
  if (!g) return <p className="card text-muted">Looking up {decodeURIComponent(name)}…</p>;

  return (
    <div className="space-y-5">
      <section className="card space-y-5">
        <p className="font-mono text-sm text-muted">{g.ensName}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">
            {g.label} by {new Date(g.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          </h1>
          <StatusLine status={g.status} />
        </div>
        <Progress value={g.value} target={g.targetUsdc} />
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Chip in</h2>
        <Contribute goal={g} onDone={setGoal} />
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold">Recent activity</h2>
        <Feed items={g.feed.slice(0, 8)} demo={g.demo} />
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Saving for something yourself?</p>
          <p className="text-sm text-muted">Start a jar in under a minute. No wallet needed.</p>
        </div>
        <Link href="/new" className="btn">Start my own jar</Link>
      </section>

      <p className="px-1 text-xs text-muted">
        Found by name on ENS. The name points to Hedera account {g.jarAccount}; progress is read from the chain, not from this page.
      </p>
    </div>
  );
}
