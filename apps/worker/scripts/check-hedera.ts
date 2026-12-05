/**
 * Run first once keys are in .env:
 *   pnpm --filter @goaljar/worker check:hedera          # read-only: balance + SaucerSwap quote
 *   pnpm --filter @goaljar/worker check:hedera --swap   # create a jar, swap 1 HBAR -> USDC from it
 */
import { HederaChain } from "../src/adapters/hedera";

const chain = await HederaChain.fromEnv();
const me = process.env.HEDERA_ACCOUNT_ID!;
console.log("operator", me, await chain.balances(me));

try {
  const p = await chain.price();
  console.log(`SaucerSwap quote: 1 HBAR = ${p.price} USDC`);
  const slip = await chain.quoteSlippage({ type: "sell_hbar", usdc: p.price * 5 });
  console.log(`slippage for 5 HBAR: ${(slip * 100).toFixed(2)}%`, slip > 0.01 ? "<- too thin, see README fallback" : "ok");
} catch (e) {
  console.error("No usable HBAR/USDC route. Check SAUCER_ROUTER_ID / USDC_TOKEN_ID / WHBAR_TOKEN_ID.\n", e);
  process.exit(1);
}

if (process.argv.includes("--swap")) {
  // Swaps are EVM calls, so they need an ECDSA key: do it from a fresh jar, like the agent does.
  const jar = await chain.createJar();
  console.log("jar", jar.account, "topic", jar.topic);
  const { price } = await chain.price();
  const tx = await chain.swap({ account: jar.account, privateKey: jar.privateKey }, { type: "sell_hbar", usdc: price });
  console.log("swapped 1 HBAR -> USDC:", tx.url);
  console.log("jar balances", await chain.balances(jar.account));
}
