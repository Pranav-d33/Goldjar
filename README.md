# 🫙 Goal Jar

**Save for one thing, by one date.** Name a goal, an amount and a date. An agent saves toward it,
keeps some growth in HBAR early on, and moves everything to USDC as the date gets close, so a late
price drop can't ruin it. Family and friends chip in by typing the goal's ENS name.

Built for ETHGlobal Agentic Markets: **Hedera – Smartest DeFi Agent** and **ENS – Best Integration of AI Agents with ENSv2**.
Product brief: [`docs/PRODUCT.md`](docs/PRODUCT.md).

## Who it's for

| User | Wants | Gets |
|---|---|---|
| Saver (18–30, doesn't trade) | A fixed amount by a fixed date | 3 fields + 1 choice, one status line: *on track / ahead / behind by X* |
| Contributor (parent, friend) | Help with *that* goal | Types `laptop-riya.goaljar.eth`, sees progress, sends money with a note |
| Judge | A smart DeFi agent, fast | Every decision on screen in one sentence, with on-chain proof |

## How the agent decides

Plain code makes every money decision; the LLM (Groq or OpenRouter, optional) picks one bounded number and writes sentences. Without a key, template sentences are used.

- **Safety shift.** Target HBAR share `s = r0 · clamp((W − 3)/(W0 − 3), 0, 1)`: starts at 30/50/70%
  (Low/Medium/High) and falls in a straight line to 0% three weeks before the date.
- **Weekly amount.** `(target − value) ÷ weeks left`, recomputed weekly. Gifts lower it.
- **Dip rule.** More than 4 weeks out and price < 95% of its 7-day average → the LLM may add 0–10
  points of HBAR. Code clamps it; any failure means 0.
- **Status.** Stress-tested value (HBAR cut 30%) against the expected path, ±5% band.
- **Guards, checked before every swap:** HBAR/USDC only · slippage ≤ 1% · ≤ 25% of the jar per swap ·
  no HBAR buys in the last 3 weeks · one swap per cycle · destination is the jar.
- **Every cycle** writes one JSON record to the goal's HCS topic: inputs, plan, action, guard result, tx.

## Architecture

```
apps/web      Next.js: create, dashboard, public page /g/[ens], backtest   (Vercel)
apps/worker   Node: agent loop + HTTP API, holds jar keys                (Railway / Fly / laptop)
packages/core Pure TS: glide path, decide, guards, status, backtest      (unit-tested, no I/O)
```

The worker talks to the chain through two interfaces (`Chain`, `Names` in `apps/worker/src/ports.ts`):

| Mode | When | Chain | Names |
|---|---|---|---|
| **sim** | no keys in `.env` | in-memory ledger, random-walk price | in-memory |
| **live** | keys present | Hedera testnet: SDK + SaucerSwap via JSON-RPC relay + mirror node | ENSv2 on Sepolia via viem |

**ENSv2.** `goaljar.eth` points at our own Permissioned Resolver. Each goal is a subname served as
resolver records (`laptop-riya.goaljar.eth`), found by the Universal Resolver through wildcard
resolution: no token per goal, and only the agent can write. ENS records per goal: `description`, `url`, `goal.target`, `goal.deadline`, `hedera.account`,
`hedera.topic`, `agent-context`. Live progress is never stored in ENS; the page reads it from the
chain using the account and topic that ENS points to.

## Run it

```bash
pnpm install
cp .env.example .env              # leave keys empty for sim mode
pnpm dev:worker                   # http://localhost:8787
pnpm dev:web                      # http://localhost:3000
pnpm test                         # core + worker tests
```

Tick **Demo speed** (on by default) to run one simulated week per real minute.

### Going live on testnet

1. Fill `HEDERA_ACCOUNT_ID` / `HEDERA_PRIVATE_KEY` in `.env`. The operator key can be ED25519 or
   ECDSA; jar keys are always ECDSA because they sign the SaucerSwap EVM calls.
2. `pnpm --filter @goaljar/worker check:hedera` — confirms the SaucerSwap HBAR/USDC route and slippage.
   Then `… check:hedera --swap` for one real 1 HBAR → USDC swap.
3. Verify `SAUCER_ROUTER_ID`, `WHBAR_TOKEN_ID`, `USDC_TOKEN_ID` against SaucerSwap/Circle testnet docs.
4. For ENS: set `ENS_PRIVATE_KEY` (a Sepolia account with a little test ETH), then run
   `pnpm --filter @goaljar/worker setup:ens` once. It mints free MockUSDC for the ENSv2 fee, deploys
   a Permissioned Resolver, and registers `ENS_PARENT`.

## Honest limits

- **Custodial jars.** The worker generates and holds each jar's key (AES-256-GCM at rest with
  `JAR_KEY_SECRET`). A later version could use a Hedera threshold key shared by owner and agent.
- Testnet only. One growth asset (HBAR), one safe asset (USDC).
- The worker's store is a JSON file for a single process; sim mode keeps everything in memory.
- The SaucerSwap testnet HBAR/USDC pool is thin (1% slippage at ~10 HBAR, and its price moves when
  others trade). The agent halves a trade until it fits the 1% cap, so it rebalances in small steps.

## Proof

- Liquidity check (Dec 5): SaucerSwap testnet HBAR/USDC route live, 0.47% slippage on 5 HBAR.
  The testnet pool price (~0.003 USDC/HBAR) is not the market price; the backtest uses real prices.
- First jar: [`0.0.11745045`](https://hashscan.io/testnet/account/0.0.11745045),
  HCS topic [`0.0.11745046`](https://hashscan.io/testnet/topic/0.0.11745046)
- First swap, 1 HBAR → USDC from the jar: [HashScan](https://hashscan.io/testnet/tx/0xcdcd2fd8020eab38a0e24ce660ec89b680ebab552f0a5b800cfb841e1e0c9616)
- Live goal `laptop-riya.goaljar.eth` → jar [`0.0.11746337`](https://hashscan.io/testnet/account/0.0.11746337),
  HCS topic [`0.0.11746338`](https://hashscan.io/testnet/topic/0.0.11746338): a real gift from a separate
  account with memo "Mum: Happy birthday", then the agent selling HBAR in small steps as the date
  nears, e.g. [this swap](https://hashscan.io/testnet/tx/0x3ffca34b6ea72f9ff3464ae0a2ad455de78ae18a2db3a21805d464b34583bcdd).
- ENS parent: `goaljar.eth` on Sepolia ENSv2, [registration tx](https://sepolia.etherscan.io/tx/0x86e2026ebfd866749ada93ba05a244864da8b51afc001525cde9789d5dc54079),
  resolver `0x9E63542865729950FC92aE7aaa7A9788b5d1e521`
