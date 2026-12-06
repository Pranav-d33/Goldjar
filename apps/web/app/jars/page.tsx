"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { savedJars, type SavedJar } from "../../lib/myJars";

export default function MyJars() {
  const [jars, setJars] = useState<SavedJar[] | null>(null);
  useEffect(() => setJars(savedJars()), []);
  if (!jars) return null;
  return (
    <div className="space-y-6 pt-4">
      <section className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My jars</h1>
          <p className="mt-2 text-muted">Jars you started in this browser.</p>
        </div>
        <Link href="/new" className="btn shrink-0">New jar</Link>
      </section>
      {jars.length === 0 ? (
        <div className="card text-center">
          <p className="text-lg">No jars yet.</p>
          <p className="mt-1 text-muted">Start one in under a minute.</p>
          <Link href="/new" className="btn mt-4">Start my jar</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {jars.map((j) => (
            <li key={j.id}>
              <Link href={`/goal/${j.id}`} className="card flex items-center justify-between gap-3 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">{j.label}</p>
                  <p className="truncate font-mono text-sm text-muted">{j.ensName}</p>
                </div>
                <span className="text-muted" aria-hidden>→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
