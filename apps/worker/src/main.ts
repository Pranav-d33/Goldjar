import { Store } from "./store";
import { SimChain, SimNames } from "./adapters/sim";
import { runCycle } from "./agent";
import { server } from "./server";
import type { Chain, Names } from "./ports";

const PORT = Number(process.env.PORT ?? 8787);
const PUBLIC_URL = process.env.PUBLIC_URL ?? "http://localhost:3000";
const DEMO_CYCLE_MS = Number(process.env.DEMO_CYCLE_MS ?? 10_000);
const CYCLE_MS = Number(process.env.CYCLE_MS ?? 600_000);

async function adapters(): Promise<{ chain: Chain; names: Names; store: Store }> {
  const real = process.env.HEDERA_ACCOUNT_ID && process.env.HEDERA_PRIVATE_KEY;
  const chain: Chain = real ? await (await import("./adapters/hedera")).HederaChain.fromEnv() : new SimChain();
  const names: Names = process.env.ENS_PRIVATE_KEY ? (await import("./adapters/ens")).EnsNames.fromEnv() : new SimNames();
  // Sim balances live in memory, so sim goals must too.
  const store = new Store(real ? process.env.STORE_PATH ?? "data/store.json" : null);
  return { chain, names, store };
}

// A stray rejection from a network library must not stop the agent; the next cycle retries.
process.on("unhandledRejection", (e) => console.error("unhandled:", e instanceof Error ? e.message : e));

const { chain, names, store } = await adapters();
console.log(`goal-jar worker: chain=${chain.mode} names=${names.mode} port=${PORT}`);
server({ chain, names, store, publicUrl: PUBLIC_URL }).listen(PORT);

let busy = false;
setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    const now = Date.now();
    for (const g of store.goals()) {
      const every = g.demoSpeed > 1 ? DEMO_CYCLE_MS : CYCLE_MS;
      if (g.closed || now - g.lastRunReal < every) continue;
      try { await runCycle(chain, store, g, now); }
      catch (e) { console.error(`cycle ${g.ensName}:`, e); }
    }
  } finally { busy = false; }
}, 2_000);
