# Goal Jar — pitch and demo script

## In one sentence

A savings jar for one thing by one date, run by an agent that keeps your money growing early on
and makes it safe before you need it. Family can chip in just by typing the jar's name.

## Who it's for

- **The saver.** A student or young earner saving 100–2,000 USD for a laptop, exam fees or a trip.
  They hold a little crypto but don't trade and don't want to.
- **Their family and friends.** They want to help with *that* goal, and they know a name
  (`laptop-riya.goaljar.eth`), not a wallet address.

## The problem

You save in crypto for something you need on a date. A week before the date the price drops
30%, and the laptop is gone. Banks solve this with target-date funds: more growth early, all safe
near the end. Nothing does this for a small personal goal, and nobody can add money to the goal itself.

## What Goal Jar does

1. **Three fields:** what, how much, by when. Plus one choice: how much growth early on.
2. **The agent manages it every week:** saves the weekly amount, holds some HBAR for growth,
   and moves it all to USDC by 3 weeks before the date. It buys a little extra on dips while
   the date is far away.
3. **One status line:** on track, ahead, or behind by X. Plus "if HBAR fell 30% today, you'd
   still have Y".
4. **Chip in by name:** anyone types the jar's ENS name, sees the progress and adds money with a
   note. The feed says "Mum added 10 USDC".

## Why it's different

| Others | Goal Jar |
|---|---|
| Trading bots for people who trade | A savings goal for people who don't |
| A dashboard of logs | One sentence per action, each with on-chain proof |
| The AI decides with your money | Plain code makes every money decision and enforces hard limits; the AI only words the sentences and picks a small dip bonus within 0–10% |
| A wallet address to share | A name: `laptop-riya.goaljar.eth` |
| Same risk until the end | Moves to safety as the date nears |

## Why it needs Hedera and ENS

- **Hedera:** cheap enough to log every decision publicly (HCS), so anyone can check what the
  agent did and why. Real swaps on SaucerSwap.
- **ENS (v2):** the name *is* the chip-in feature. Remove ENS and family can't find the jar.

---

## Demo video (under 3 minutes)

**Before recording**
- Worker running live (`chain=hedera names=ens`), web on the deployed URL.
- Create one jar about 10 minutes earlier at demo speed, so its feed already has swaps.
- HashPack (testnet) open in a second browser, with a little HBAR or USDC.
- The Hedera topic page for that jar open in a tab.

| Time | On screen | Say |
|---|---|---|
| 0:00–0:20 | Title card, then the home page | "Say you're saving 400 dollars for a laptop by March, in crypto. A week before, the price drops 30%. The laptop is gone. Goal Jar fixes that." |
| 0:20–0:50 | Type *Laptop · 400 · a date*, pick **Medium**. The plan appears. | "Three fields and one choice. It tells me what to save each week, and shows the plan: half in HBAR for growth now, falling to zero three weeks before the date. Then everything is in USDC." |
| 0:50–1:05 | Click **Start my jar**. The dashboard opens. | "No wallet needed. The agent just created a Hedera account for this jar, a public log, and an ENS name." |
| 1:05–1:40 | Switch to the jar created earlier. Point at the status, the worst case and the HBAR/USDC bar. | "This one has been running at demo speed: a week a minute. One line tells me if I'm on track. If HBAR fell 30% today, I'd still have this much. As the date gets closer, the agent moves HBAR to USDC on its own. Each line is one decision, with proof on HashScan." Click one proof link. |
| 1:40–2:05 | The Hedera topic page | "Every decision is written to Hedera: the price it saw, the plan, the trade, and the safety check. The AI only writes the sentence. Plain code makes every money decision, with hard limits: at most 25% of the jar per trade, 1% slippage, no buying HBAR in the last three weeks." |
| 2:05–2:40 | Second browser: type `laptop-riya.goaljar.eth`. The public page shows progress. Send from HashPack with the memo "Mum: Happy birthday". Back on the dashboard, the gift appears. | "Mum doesn't need an address. She types the name. That's ENSv2: it points to the jar and its log. She sends money with a note, and within one check-in the jar says 'Mum added 10 USDC', and my weekly amount goes down." |
| 2:40–2:55 | Click **Replay on real prices**. Two lines appear. | "Does the safety shift matter? Here's the same goal on the last 90 days of real HBAR prices: with Goal Jar, the worst week costs this much. Holding HBAR to the end, it costs this much." |
| 2:55–3:00 | Logo plus the name | "Goal Jar. Save for one thing, by one date." |

**If something breaks on camera:** if the gift is slow, cut to the jar from earlier, which already
shows a gift. If a swap waits on slippage, say it out loud: "the pool is thin, so it splits the
trade; that's the safety check working."
