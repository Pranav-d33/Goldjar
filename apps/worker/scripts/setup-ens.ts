/**
 * One-time ENSv2 setup on Sepolia: mint test USDC, deploy our Permissioned Resolver,
 * register ENS_PARENT (default goaljar.eth) pointing at it. Safe to re-run.
 *   pnpm --filter @goaljar/worker setup:ens
 */
import {
  createPublicClient, createWalletClient, encodeAbiParameters, encodeFunctionData, http, keccak256,
  parseAbi, stringToHex, toHex, zeroAddress, zeroHash, type Address, type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { ENSV2, ALL_RESOLVER_ROLES } from "../src/adapters/ens";

const key = process.env.ENS_PRIVATE_KEY!;
const account = privateKeyToAccount((key.startsWith("0x") ? key : `0x${key}`) as Hex);
const transport = http(process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com");
const pub = createPublicClient({ chain: sepolia, transport });
const wallet = createWalletClient({ chain: sepolia, transport, account });
const parent = process.env.ENS_PARENT ?? "goaljar.eth";
const label = parent.replace(/\.eth$/, "");
const YEAR = 365n * 24n * 3600n;

const erc20 = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address) view returns (uint256)",
]);
const registrar = parseAbi([
  "function isAvailable(string label) view returns (bool)",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) pure returns (bytes32)",
  "function commit(bytes32 commitment)",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256)",
]);
const factory = parseAbi(["function deployProxy(address implementation, uint256 salt, bytes data) returns (address)"]);
const init = parseAbi(["function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)"]);

const send = async (req: Parameters<typeof wallet.writeContract>[0], what: string) => {
  const hash = await wallet.writeContract(req);
  await pub.waitForTransactionReceipt({ hash });
  console.log(`✓ ${what}: https://sepolia.etherscan.io/tx/${hash}`);
};

console.log("account", account.address);

// 1. Resolver: deterministic salt per owner, so re-runs find the same address.
const salt = BigInt(keccak256(encodeAbiParameters(
  [{ type: "bytes32" }, { type: "address" }, { type: "uint256" }],
  [keccak256(stringToHex("OwnedResolver")), account.address, 0n],
)));
const initData = encodeFunctionData({ abi: init, functionName: "initialize", args: [[{ account: account.address, roleBitmap: ALL_RESOLVER_ROLES }], []] });
let resolver: Address;
try {
  const sim = await pub.simulateContract({ account, address: ENSV2.verifiableFactory, abi: factory, functionName: "deployProxy", args: [ENSV2.permissionedResolverImpl, salt, initData] });
  resolver = sim.result;
  await send(sim.request, `resolver deployed at ${resolver}`);
} catch (e) {
  if (!process.env.ENS_RESOLVER) throw new Error(`Resolver deploy failed and ENS_RESOLVER is not set: ${(e as Error).message.split("\n")[0]}`);
  resolver = process.env.ENS_RESOLVER as Address;
  console.log("using existing resolver", resolver);
}

// 2. Register the parent name, paying in MockUSDC.
if (await pub.readContract({ address: ENSV2.ethRegistrar, abi: registrar, functionName: "isAvailable", args: [label] })) {
  const [base, premium] = await pub.readContract({ address: ENSV2.ethRegistrar, abi: registrar, functionName: "getRegisterPrice", args: [label, YEAR, ENSV2.mockUsdc] });
  const price = base + premium;
  console.log(`price for ${parent}: ${Number(price) / 1e6} USDC`);
  if ((await pub.readContract({ address: ENSV2.mockUsdc, abi: erc20, functionName: "balanceOf", args: [account.address] })) < (price * 101n) / 100n)
    await send({ address: ENSV2.mockUsdc, abi: erc20, functionName: "mint", args: [account.address, price + 10_000_000n] } as never, "minted MockUSDC");
  await send({ address: ENSV2.mockUsdc, abi: erc20, functionName: "approve", args: [ENSV2.ethRegistrar, (price * 101n) / 100n] } as never, "approved registrar"); // price drifts slightly

  const secret = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const args = [label, account.address, secret, zeroAddress, resolver, YEAR, zeroHash] as const;
  const commitment = await pub.readContract({ address: ENSV2.ethRegistrar, abi: registrar, functionName: "makeCommitment", args });
  await send({ address: ENSV2.ethRegistrar, abi: registrar, functionName: "commit", args: [commitment] } as never, "committed");
  console.log("waiting 65s for the commitment to age…");
  await new Promise((r) => setTimeout(r, 65_000));
  await send({
    address: ENSV2.ethRegistrar, abi: registrar, functionName: "register",
    args: [label, account.address, secret, zeroAddress, resolver, YEAR, ENSV2.mockUsdc, zeroHash],
  } as never, `registered ${parent}`);
} else {
  console.log(`${parent} is already registered`);
}

const found = await pub.getEnsResolver({ name: parent }).catch(() => null);
console.log(`resolver for ${parent}:`, found, found?.toLowerCase() === resolver.toLowerCase() ? "(ours)" : "(NOT ours)");
