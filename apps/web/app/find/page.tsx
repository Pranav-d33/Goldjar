"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Find() {
  const router = useRouter();
  const [name, setName] = useState("");
  return (
    <div className="space-y-6 pt-4">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight">Chip in for someone</h1>
        <p className="mt-2 text-lg text-muted">Type the name of their jar. You&apos;ll see how far along they are and can add money with a note.</p>
      </section>
      <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) router.push(`/g/${encodeURIComponent(name.trim().toLowerCase())}`); }}>
        <label className="label" htmlFor="name">Jar name</label>
        <div className="flex gap-2">
          <input id="name" className="input font-mono" placeholder="laptop-pranav.goaljar.eth" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <button className="btn shrink-0">Find</button>
        </div>
        <p className="text-xs text-muted">Names are ENS names on Ethereum (Sepolia). The short form <span className="font-mono">laptop-pranav</span> works too.</p>
      </form>
    </div>
  );
}
