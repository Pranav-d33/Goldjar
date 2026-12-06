import {
  AccountCreateTransaction, AccountId, Client, Hbar, PrivateKey, TokenAssociateTransaction, TokenId,
  TopicCreateTransaction, TopicMessageSubmitTransaction, TransactionId, TransferTransaction,
} from "@hashgraph/sdk";
import { Contract, FallbackProvider, JsonRpcProvider, Network, Wallet, parseUnits, type Provider } from "ethers";
import type { Swap } from "@goaljar/core";
import type { Chain, Deposit, JarKeys, TxRef } from "../ports";

/**
 * Real Hedera testnet. Every ID below is env-overridable; check them against SaucerSwap's and
 * Circle's testnet docs before the first run (`pnpm --filter @goaljar/worker check:hedera`).
 */
const env = (k: string, d?: string) => {
  const v = process.env[k] ?? d;
  if (!v) throw new Error(`missing env ${k}`);
  return v;
};

const USDC_DECIMALS = 6;
const HBAR_DECIMALS = 8;
const FEE_RESERVE_HBAR = 5;
const SWAP_GAS_LIMIT = 400_000;
const ROUTER_ABI = [
  "function getAmountsOut(uint amountIn, address[] path) view returns (uint[] amounts)",
  "function swapExactETHForTokens(uint amountOutMin, address[] path, address to, uint deadline) payable returns (uint[] amounts)",
  "function swapExactTokensForETH(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)",
];
const ERC20_ABI = ["function approve(address spender, uint256 amount) returns (bool)"];

/** Operator key may be ED25519 or ECDSA, DER or raw hex. Jar keys are always ECDSA. */
export const parseKey = (k: string) =>
  k.startsWith("302") ? PrivateKey.fromStringDer(k) : k.replace(/^0x/, "").length === 64 ? PrivateKey.fromStringECDSA(k) : PrivateKey.fromString(k);

const evm = (id: string) => "0x" + AccountId.fromString(id).toSolidityAddress();
const hashscan = (txId: string) => `https://hashscan.io/testnet/transaction/${txId}`;

export class HederaChain implements Chain {
  readonly mode = "hedera" as const;
  private history: { ts: number; price: number }[] = [];

  private constructor(
    private client: Client,
    private operator: { id: string; key: PrivateKey },
    private usdc: TokenId,
    private whbar: string, // EVM address
    private router: Contract,
    private provider: Provider,
    private sender: JsonRpcProvider,
    private mirror: string,
  ) {}

  static async fromEnv() {
    const id = env("HEDERA_ACCOUNT_ID");
    const key = parseKey(env("HEDERA_PRIVATE_KEY"));
    const client = Client.forTestnet().setOperator(id, key);
    // Fixed network so ethers never stalls detecting it; a second relay for when Hashio throttles.
    const net = Network.from(296);
    const rpcs = [env("HEDERA_RPC_URL", "https://testnet.hashio.io/api"), "https://296.rpc.thirdweb.com"];
    const relays = rpcs.map((url) => new JsonRpcProvider(url, net, { staticNetwork: net }));
    // Reads may fall back; sends must go to one relay, or the second rejects it as WRONG_NONCE.
    const provider = new FallbackProvider(relays.map((p, i) => ({ provider: p, priority: i + 1, stallTimeout: 4000 })), net, { quorum: 1 });
    const router = new Contract(evm(env("SAUCER_ROUTER_ID", "0.0.19264")), ROUTER_ABI, provider);
    return new HederaChain(
      client, { id, key },
      TokenId.fromString(env("USDC_TOKEN_ID", "0.0.429274")),
      evm(env("WHBAR_TOKEN_ID", "0.0.15058")),
      router, provider, relays[0],
      env("MIRROR_URL", "https://testnet.mirrornode.hedera.com"),
    );
  }

  private async get<T>(path: string): Promise<T> {
    let res = await fetch(this.mirror + path, { signal: AbortSignal.timeout(15000) });
    for (let i = 0; res.status === 404 && path.startsWith("/api/v1/accounts/") && i < 5; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      res = await fetch(this.mirror + path, { signal: AbortSignal.timeout(15000) });
    }
    if (!res.ok) throw new Error(`mirror ${res.status} ${path}`);
    return res.json() as Promise<T>;
  }

  private jarClient(jar: JarKeys) {
    return Client.forTestnet().setOperator(jar.account, PrivateKey.fromStringECDSA(jar.privateKey));
  }

  private path(swap: Swap) {
    const usdc = "0x" + this.usdc.toSolidityAddress();
    return swap.type === "buy_hbar" ? [usdc, this.whbar] : [this.whbar, usdc];
  }

  async createJar() {
    const key = PrivateKey.generateECDSA();
    const rx = await (
      await new AccountCreateTransaction()
        .setECDSAKeyWithAlias(key)
        .setInitialBalance(new Hbar(Number(process.env.JAR_INITIAL_HBAR ?? 10)))
        .setMaxAutomaticTokenAssociations(10)
        .execute(this.client)
    ).getReceipt(this.client);
    const account = rx.accountId!.toString();

    const assoc = await new TokenAssociateTransaction().setAccountId(account).setTokenIds([this.usdc]).freezeWith(this.client).sign(key);
    await (await assoc.execute(this.client)).getReceipt(this.client).catch(() => {}); // already auto-associated is fine

    const topic = await (
      await new TopicCreateTransaction().setSubmitKey(this.operator.key.publicKey).setTopicMemo(`goaljar ${account}`).execute(this.client)
    ).getReceipt(this.client);
    return { account, topic: topic.topicId!.toString(), privateKey: key.toStringRaw() };
  }

  async balances(account: string) {
    // A brand-new account takes a few seconds to reach the mirror node; until then it's empty.
    const a = await this.get<{ balance: { balance: number; tokens: { token_id: string; balance: number }[] } }>(`/api/v1/accounts/${account}`);
    const usdc = a.balance.tokens.find((t) => t.token_id === this.usdc.toString())?.balance ?? 0;
    // Keep HBAR back for fees; it isn't part of the savings. An EVM swap must hold its full
    // max gas fee (gasLimit x gasPrice, ~1.4 HBAR at 400k gas) on top of the value it sends.
    const hbar = Math.max(0, a.balance.balance / 10 ** HBAR_DECIMALS - FEE_RESERVE_HBAR);
    return { hbar, usdc: usdc / 10 ** USDC_DECIMALS };
  }

  private priceCache: { at: number; value: { price: number; avg7: number } } | null = null;

  /** Quotes are slow on testnet relays; one cycle asks several times, so cache for 5s. */
  async price() {
    if (this.priceCache && Date.now() - this.priceCache.at < 5000) return this.priceCache.value;
    const value = await this.fetchPrice();
    this.priceCache = { at: Date.now(), value };
    return value;
  }

  private async fetchPrice() {
    const out: bigint[] = await this.router.getAmountsOut(parseUnits("1", HBAR_DECIMALS), [this.whbar, "0x" + this.usdc.toSolidityAddress()]);
    const price = Number(out[1]) / 10 ** USDC_DECIMALS;
    const now = Date.now();
    this.history.push({ ts: now, price });
    this.history = this.history.filter((h) => h.ts >= now - 7 * 864e5);
    const avg7 = this.history.reduce((s, h) => s + h.price, 0) / this.history.length;
    return { price, avg7 };
  }

  async quoteSlippage(swap: Swap) {
    const { price } = await this.price();
    if (swap.type === "buy_hbar") {
      const out: bigint[] = await this.router.getAmountsOut(parseUnits(swap.usdc.toFixed(6), USDC_DECIMALS), this.path(swap));
      const got = Number(out[1]) / 10 ** HBAR_DECIMALS;
      return Math.max(0, 1 - got / (swap.usdc / price));
    }
    const hbarIn = swap.usdc / price;
    const out: bigint[] = await this.router.getAmountsOut(parseUnits(hbarIn.toFixed(8), HBAR_DECIMALS), this.path(swap));
    return Math.max(0, 1 - Number(out[1]) / 10 ** USDC_DECIMALS / swap.usdc);
  }

  async swap(jar: JarKeys, swap: Swap): Promise<TxRef> {
    const wallet = new Wallet(jar.privateKey, this.sender);
    const router = this.router.connect(wallet) as Contract;
    const to = await wallet.getAddress();
    const deadline = Math.floor(Date.now() / 1000) + 300;
    const { price } = await this.price();
    let tx;
    if (swap.type === "buy_hbar") {
      const amountIn = parseUnits(swap.usdc.toFixed(6), USDC_DECIMALS);
      const minOut = parseUnits(((swap.usdc / price) * 0.99).toFixed(8), HBAR_DECIMALS);
      await (await new Contract(this.path(swap)[0], ERC20_ABI, wallet).approve(await router.getAddress(), amountIn)).wait();
      tx = await router.swapExactTokensForETH(amountIn, minOut, this.path(swap), to, deadline, { gasLimit: SWAP_GAS_LIMIT });
    } else {
      const hbarIn = swap.usdc / price;
      const minOut = parseUnits((swap.usdc * 0.99).toFixed(6), USDC_DECIMALS);
      // JSON-RPC relay takes value in weibars (18 decimals).
      tx = await router.swapExactETHForTokens(minOut, this.path(swap), to, deadline, {
        value: parseUnits(hbarIn.toFixed(8), 18), gasLimit: SWAP_GAS_LIMIT,
      });
    }
    const rc = await tx.wait();
    return { txId: rc!.hash, url: `https://hashscan.io/testnet/tx/${rc!.hash}` };
  }

  async pull(jar: JarKeys, owner: string, usdc: number) {
    const r = await this.get<{ allowances: { amount: number }[] }>(
      `/api/v1/accounts/${owner}/allowances/tokens?spender.id=${jar.account}&token.id=${this.usdc}`,
    );
    const left = (r.allowances[0]?.amount ?? 0) / 10 ** USDC_DECIMALS;
    const amt = Math.floor(Math.min(left, usdc) * 1e6) / 1e6;
    if (amt <= 0) return null;
    const units = Math.round(amt * 10 ** USDC_DECIMALS);
    const c = this.jarClient(jar);
    const resp = await new TransferTransaction()
      .setTransactionId(TransactionId.generate(jar.account))
      .addApprovedTokenTransfer(this.usdc, owner, -units)
      .addTokenTransfer(this.usdc, jar.account, units)
      .execute(c);
    await resp.getReceipt(c);
    const txId = resp.transactionId.toString();
    return { txId, url: hashscan(txId), usdc: amt };
  }

  async depositsSince(account: string, sinceTs: number): Promise<Deposit[]> {
    type T = {
      transaction_id: string; consensus_timestamp: string; memo_base64: string; result: string;
      nonce: number; parent_consensus_timestamp: string | null;
      transfers: { account: string; amount: number }[];
      token_transfers: { token_id: string; account: string; amount: number }[];
    };
    const since = (sinceTs / 1000).toFixed(9);
    const r = await this.get<{ transactions: T[] }>(
      `/api/v1/transactions?account.id=${account}&transactiontype=CRYPTOTRANSFER&timestamp=gt:${since}&order=asc&limit=50`,
    );
    const { price } = await this.price();
    const out: Deposit[] = [];
    const seen = new Set<string>();
    for (const t of r.transactions) {
      // The mirror node can list one transaction more than once for the same account.
      if (seen.has(t.transaction_id)) continue;
      seen.add(t.transaction_id);
      const payer = t.transaction_id.split("-")[0];
      if (t.result !== "SUCCESS" || payer === account || payer === this.operator.id) continue;
      // Child transfers of a contract call are our own swap legs (paid by the JSON-RPC relay),
      // not gifts. A contributor's transfer is always top-level.
      if (t.nonce > 0 || t.parent_consensus_timestamp) continue;
      const memo = Buffer.from(t.memo_base64 ?? "", "base64").toString("utf8");
      const ts = Math.round(Number(t.consensus_timestamp) * 1000);
      const tok = t.token_transfers?.find((x) => x.account === account && x.token_id === this.usdc.toString() && x.amount > 0);
      const hb = t.transfers?.find((x) => x.account === account && x.amount > 0);
      if (tok) out.push({ from: payer, token: "USDC", amount: tok.amount / 1e6, memo, txId: t.transaction_id, url: hashscan(t.transaction_id), ts });
      else if (hb) out.push({ from: payer, token: "HBAR", amount: (hb.amount / 1e8) * price, memo, txId: t.transaction_id, url: hashscan(t.transaction_id), ts });
    }
    return out;
  }

  async log(topic: string, message: object) {
    const resp = await new TopicMessageSubmitTransaction().setTopicId(topic).setMessage(JSON.stringify(message)).execute(this.client);
    const rx = await resp.getReceipt(this.client);
    const txId = resp.transactionId.toString();
    return { txId, url: hashscan(txId), seq: Number(rx.topicSequenceNumber) };
  }

  async payOut(jar: JarKeys, to: string) {
    const { usdc } = await this.balances(jar.account);
    const units = Math.round(usdc * 10 ** USDC_DECIMALS);
    const c = this.jarClient(jar);
    const resp = await new TransferTransaction()
      .addTokenTransfer(this.usdc, jar.account, -units)
      .addTokenTransfer(this.usdc, to, units)
      .execute(c);
    await resp.getReceipt(c);
    const txId = resp.transactionId.toString();
    return { txId, url: hashscan(txId) };
  }
}
