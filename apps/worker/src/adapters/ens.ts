import { createPublicClient, createWalletClient, encodeFunctionData, http, labelhash, namehash, parseAbi, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { normalize } from "viem/ens";
import { sepolia } from "viem/chains";
import type { GoalRecords, Names } from "../ports";

/**
 * ENS on Sepolia: one subname per goal under ENS_PARENT, with text records pointing at the jar's
 * Hedera account and HCS topic. Live progress is NOT stored here; the goal page reads it from the
 * mirror node via these records.
 *
 * Defaults are the Sepolia NameWrapper, Registry and PublicResolver. If you move to the ENSv2
 * contracts, override the addresses via env; the record layout stays the same.
 */
const KEYS: (keyof GoalRecords)[] = [
  "description", "url", "goal.target", "goal.deadline", "hedera.account", "hedera.topic", "agent-context",
];

const wrapperAbi = parseAbi([
  "function setSubnodeRecord(bytes32 parentNode, string label, address owner, address resolver, uint64 ttl, uint32 fuses, uint64 expiry) returns (bytes32)",
]);
const registryAbi = parseAbi([
  "function setSubnodeRecord(bytes32 node, bytes32 label, address owner, address resolver, uint64 ttl)",
]);
const resolverAbi = parseAbi([
  "function setText(bytes32 node, string key, string value)",
  "function multicall(bytes[] data) returns (bytes[] results)",
]);

export class EnsNames implements Names {
  readonly mode = "ens" as const;
  constructor(
    private parent: string,
    private key: Hex,
    private rpc: string,
    private wrapped: boolean,
    private nameWrapper: Address,
    private registry: Address,
    private resolver: Address,
  ) {}

  static fromEnv() {
    const e = process.env;
    return new EnsNames(
      e.ENS_PARENT ?? "goaljar.eth",
      (e.ENS_PRIVATE_KEY!.startsWith("0x") ? e.ENS_PRIVATE_KEY : `0x${e.ENS_PRIVATE_KEY}`) as Hex,
      e.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com",
      (e.ENS_PARENT_WRAPPED ?? "true") === "true",
      (e.ENS_NAME_WRAPPER ?? "0x0635513f179D50A207757E05759CbD106d7dFcE8") as Address,
      (e.ENS_REGISTRY ?? "0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e") as Address,
      (e.ENS_PUBLIC_RESOLVER ?? "0x8FADE66B79cC9f707aB26799354482EB93a5B7dD") as Address,
    );
  }

  private clients() {
    const account = privateKeyToAccount(this.key);
    const transport = http(this.rpc);
    return {
      account,
      pub: createPublicClient({ chain: sepolia, transport }),
      wallet: createWalletClient({ chain: sepolia, transport, account }),
    };
  }

  async register(label: string, records: GoalRecords) {
    const { account, pub, wallet } = this.clients();
    const name = normalize(`${label}.${this.parent}`);
    const parentNode = namehash(normalize(this.parent));
    const node = namehash(name);

    const mint = this.wrapped
      ? await wallet.writeContract({
          address: this.nameWrapper, abi: wrapperAbi, functionName: "setSubnodeRecord",
          args: [parentNode, label, account.address, this.resolver, 0n, 0, 0n],
        })
      : await wallet.writeContract({
          address: this.registry, abi: registryAbi, functionName: "setSubnodeRecord",
          args: [parentNode, labelhash(label), account.address, this.resolver, 0n],
        });
    await pub.waitForTransactionReceipt({ hash: mint });

    const calls = KEYS.map((k) =>
      encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [node, k, records[k]] }),
    );
    const set = await wallet.writeContract({ address: this.resolver, abi: resolverAbi, functionName: "multicall", args: [calls] });
    await pub.waitForTransactionReceipt({ hash: set });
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
