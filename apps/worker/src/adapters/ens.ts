import { createPublicClient, createWalletClient, encodeFunctionData, fallback, http, parseAbi, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { normalize, packetToBytes } from "viem/ens";
import { sepolia } from "viem/chains";
import type { GoalRecords, Names } from "../ports";

/**
 * ENSv2 on Sepolia. The parent name (ENS_PARENT, registered once with `setup:ens`) points at our
 * own Permissioned Resolver. Each goal is a subname served as resolver records: we write text
 * records for `laptop-riya.goaljar.eth` directly, and the Universal Resolver finds them through
 * wildcard resolution. No token per goal, and only the agent can write.
 *
 * Live progress is NOT stored here; the goal page reads it from the Hedera mirror node via
 * the hedera.account and hedera.topic records.
 */
export const ENSV2 = {
  ethRegistrar: "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3",
  verifiableFactory: "0xda70306c98e97ece36f997a21368e53298572991",
  permissionedResolverImpl: "0x115eb53f0c60696633855f90b138178fb40b2b2c",
  mockUsdc: "0x240b0316df57887dbbe58b586508b19e633a14aa",
} as const satisfies Record<string, Address>;

/** Every Permissioned Resolver role plus its admin role, granted on ROOT_RESOURCE. */
const ROLE_BITS = [0n, 4n, 8n, 12n, 16n, 20n, 24n, 28n, 120n, 124n];
export const ALL_RESOLVER_ROLES = ROLE_BITS.reduce((m, b) => m | (1n << b) | (1n << (b + 128n)), 0n);

const KEYS: (keyof GoalRecords)[] = [
  "description", "url", "goal.target", "goal.deadline", "hedera.account", "hedera.topic", "agent-context",
];

const resolverAbi = parseAbi([
  "function setText(bytes name, string key, string value)",
  "function multicall(bytes[] data) returns (bytes[] results)",
]);

export class EnsNames implements Names {
  readonly mode = "ens" as const;
  private resolver: Address | null = null;

  constructor(private parent: string, private key: Hex, private rpc: string) {}

  static fromEnv() {
    const e = process.env;
    return new EnsNames(
      e.ENS_PARENT ?? "goaljar.eth",
      (e.ENS_PRIVATE_KEY!.startsWith("0x") ? e.ENS_PRIVATE_KEY : `0x${e.ENS_PRIVATE_KEY}`) as Hex,
      e.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com",
    );
  }

  private clients() {
    const account = privateKeyToAccount(this.key);
    // Public Sepolia RPCs time out often; fall through several, with retries.
    const opts = { timeout: 30_000, retryCount: 3 };
    const transport = fallback([
      http(this.rpc, opts),
      http("https://sepolia.drpc.org", opts),
      http("https://ethereum-sepolia.publicnode.com", opts),
      http("https://1rpc.io/sepolia", opts),
    ]);
    return {
      pub: createPublicClient({ chain: sepolia, transport }),
      wallet: createWalletClient({ chain: sepolia, transport, account }),
    };
  }

  /** Look the resolver up from the parent each time we start, never hardcode it. */
  private async parentResolver() {
    if (this.resolver) return this.resolver;
    const found = await this.clients().pub.getEnsResolver({ name: normalize(this.parent) });
    if (!found) throw new Error(`${this.parent} has no resolver; run setup:ens`);
    return (this.resolver = found);
  }

  async register(label: string, records: GoalRecords) {
    const { pub, wallet } = this.clients();
    const name = normalize(`${label}.${this.parent}`);
    const dns = toHex(packetToBytes(name));
    const calls = KEYS.map((k) => encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns, k, records[k]] }));
    const hash = await wallet.writeContract({ address: await this.parentResolver(), abi: resolverAbi, functionName: "multicall", args: [calls] });
    await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
    return name;
  }

  async resolve(name: string) {
    const { pub } = this.clients();
    const n = normalize(name);
    const values = await Promise.all(KEYS.map((key) => pub.getEnsText({ name: n, key }).catch(() => null)));
    if (!values[KEYS.indexOf("hedera.account")]) return null;
    return Object.fromEntries(KEYS.map((k, i) => [k, values[i] ?? ""])) as GoalRecords;
  }
}
