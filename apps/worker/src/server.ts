import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Chain, Names } from "./ports";
import type { Store } from "./store";
import { closeGoal, createGoal, goalBacktest, preview, validate, view, type CreateInput } from "./goals";
import { runCycle } from "./agent";
import { SimChain } from "./adapters/sim";
import { weeklyHbarPrices } from "./prices";

type Ctx = { chain: Chain; names: Names; store: Store; publicUrl: string };

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  });
  res.end(JSON.stringify(body));
};

const readBody = async (req: IncomingMessage) => {
  let s = "";
  for await (const c of req) { s += c; if (s.length > 10_000) throw new Error("body too large"); }
  return s ? JSON.parse(s) : {};
};

export function server(ctx: Ctx) {
  const { chain, names, store } = ctx;
  return createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") return json(res, 204, null);
      const url = new URL(req.url ?? "/", "http://x");
      const parts = url.pathname.split("/").filter(Boolean);

      if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true, chain: chain.mode, names: names.mode });

      if (req.method === "POST" && url.pathname === "/preview") {
        const i = await readBody(req);
        const err = validate(i);
        return err ? json(res, 400, { error: err }) : json(res, 200, preview(i));
      }

      if (req.method === "POST" && url.pathname === "/goals") {
        const i = (await readBody(req)) as CreateInput;
        const err = validate(i);
        if (err) return json(res, 400, { error: err });
        const g = await createGoal(chain, names, store, i, ctx.publicUrl);
        return json(res, 201, await view(chain, g));
      }

      if (req.method === "GET" && parts[0] === "resolve" && parts[1]) {
        const name = decodeURIComponent(parts[1]).toLowerCase();
        const full = name.includes(".") ? name : `${name}.${process.env.ENS_PARENT ?? "goaljar.eth"}`;
        const records = await names.resolve(full);
        if (!records) return json(res, 404, { error: "No goal with that name." });
        const g = store.byName(full);
        return json(res, 200, { name: full, records, goal: g ? await view(chain, g) : null });
      }

      if (parts[0] === "goals" && parts[1]) {
        const g = store.get(parts[1]);
        if (!g) return json(res, 404, { error: "Goal not found." });
        if (req.method === "GET" && !parts[2]) return json(res, 200, await view(chain, g));
        if (req.method === "POST" && parts[2] === "close") { await closeGoal(chain, store, g); return json(res, 200, await view(chain, g)); }
        if (req.method === "POST" && parts[2] === "cycle") { await runCycle(chain, store, g, Date.now()); return json(res, 200, await view(chain, g)); }
        if (req.method === "GET" && parts[2] === "backtest") {
          const { prices, source } = await weeklyHbarPrices();
          return json(res, 200, { source, ...goalBacktest(g, prices) });
        }
        // Sim-only helpers so the demo works without wallets.
        if (req.method === "POST" && parts[2] === "gift" && chain instanceof SimChain) {
          const b = await readBody(req);
          const amount = Number(b.usdc);
          if (!(amount > 0 && amount <= 10_000)) return json(res, 400, { error: "Amount must be between 0 and 10,000." });
          chain.gift(g.jarAccount, String(b.from || "0.0.sim").slice(0, 40), amount, String(b.memo ?? "").slice(0, 100), Date.now());
          await runCycle(chain, store, g, Date.now());
          return json(res, 200, await view(chain, g));
        }
        if (req.method === "POST" && parts[2] === "allow" && chain instanceof SimChain) {
          const b = await readBody(req);
          g.owner = g.owner ?? "0.0.owner-sim";
          chain.allowance.set(g.owner, Number(b.usdc) || 0);
          store.update(g);
          return json(res, 200, await view(chain, g));
        }
      }
      json(res, 404, { error: "Not found." });
    } catch (e) {
      console.error(e);
      json(res, 500, { error: e instanceof Error ? e.message : "error" });
    }
  });
}
