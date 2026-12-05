# Goal Jar — product brief

## One line

Name a goal, an amount and a date. An agent saves toward it, keeps some growth early,
and moves everything to USDC as the date gets close, so a late price drop can't ruin it.
Family and friends chip in by typing the goal's name.

## The end user

**Primary: the saver.** A student or young earner (18–30) who already holds a little
crypto or gets paid in it, and is saving for one dated thing: a laptop by March, exam
fees by June, a trip in August. 100–2,000 USD. They don't trade and don't want to.

What they fear: the money is "there" in HBAR, then the price drops 30% the week they
need it. What they want: one screen that says *on track* or *behind by X*.

**Secondary: the contributor.** A parent, sibling or friend who wants to help with that
specific goal, not send loose money. They know the name (`laptop.pranav.goaljar.eth`),
not a 0.0.x account ID.

**Tertiary: the judge.** Needs to see, inside 3 minutes, an agent that makes a real DeFi
decision on its own, explains it, and proves it on chain.

## The real use case (walkthrough)

1. Riya types: *Laptop · 400 USDC · 15 Mar 2027*, leaves growth on **Medium**.
2. She sees: "Save 29 USDC a week. 50% in HBAR now, falling to 0% by 22 Feb." One button.
3. Every week the agent pulls the weekly amount (allowance she approved once), rebalances
   toward the plan, and writes one sentence: *"Moved 20 USDC from HBAR to USDC because
   the goal is 6 weeks away. On track for 12 Mar."*
4. Her mum opens `laptop.riya.goaljar.eth`, sees 62% saved, sends 10 USDC with
   "Happy birthday". The feed says *"Mum added 10 USDC"* and the weekly amount drops.
5. Three weeks out, everything is USDC. The status line says the amount is locked in.

## Scope

### In (hackathon build)
- Create a goal: label, target USDC, deadline, growth level (Low / Medium / High).
- Deterministic plan engine: glide path, weekly amount, status, stress test, guards.
- Agent cycle: price → plan → guard → swap (SaucerSwap testnet) → HCS log → sentence.
- Activity feed read from HCS via mirror node, each line linking to HashScan.
- ENS subname per goal (Sepolia) → public goal page + contribute.
- Demo clock: 1 simulated week per real minute.

### Out
- Mainnet, fiat on-ramp, KYC.
- Any asset beyond HBAR (growth) and USDC (safe).
- Early withdrawal beyond a single "close the jar".
- Non-custodial keys — the worker holds jar keys; stated plainly in the README.

### Cut order if behind
Backtest view → LLM dip `extra` (template sentences stay) → allowance pull (manual
"Add money"). Never cut: cycle loop, HCS log, ENS page, contribution by name.

## Usability rules

- Create a goal in under 60 seconds with 3 inputs + 1 choice. No wallet needed to create.
- No crypto words on the main screen except "HBAR" and "USDC".
- Status is always exactly one of: **on track**, **ahead**, **behind by X USDC**.
- Every agent action reads as one plain sentence, with a proof link.
- Show the worst case: "If HBAR fell 30% today you'd still have 248 USDC."
- The LLM never moves money. Plain code enforces every limit.

## Success for the demo

- Setup < 60 s; 100% of actions have an HCS record + HashScan link.
- A gift sent by ENS name shows in the feed within one cycle.
- 90-day backtest on real HBAR prices: goal met; without the safety shift, worse worst week.
