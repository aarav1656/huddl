import { createPublicClient, http, parseAbi } from "viem";

export const ROSCA_ABI = parseAbi([
  "function createCircle(address token, uint128 contribution, uint32 memberCap, uint32 roundDurationDays, bytes32 worldIdGroupHash) external returns (uint256 circleId)",
  "function joinCircle(uint256 circleId, uint256 nullifierHash, uint256[8] calldata proof) external",
  "function start(uint256 circleId) external",
  "struct PermitTransferDetails { address token; uint256 amount; }",
  "struct PermitTransferFrom { PermitTransferDetails permitted; uint256 nonce; uint256 deadline; }",
  "function deposit(uint256 circleId, PermitTransferFrom permitMsg, bytes signature) external",
  "function claim(uint256 circleId, uint256 round) external",
  "function currentRound(uint256 circleId) external view returns (uint256)",
  "function getMembers(uint256 circleId) external view returns (address[])",
  "function getPayoutOrder(uint256 circleId) external view returns (address[])",
  "function getCircle(uint256 circleId) external view returns (address creator, address token, uint128 contribution, uint32 memberCap, uint32 roundDurationDays, uint64 startTime, bytes32 worldIdGroupHash)",
  "function joined(uint256 circleId, address member) external view returns (bool)",
  "function nullifierUsed(uint256 circleId, uint256 nullifierHash) external view returns (bool)",
  "function roundDeposited(uint256 circleId, uint256 key) external view returns (bool)",
  "function roundClaimed(uint256 circleId, uint256 round) external view returns (bool)",
  "function nextCircleId() external view returns (uint256)",
  "event CircleCreated(uint256 indexed circleId, address indexed creator, address token, uint128 contribution, uint32 memberCap, uint32 roundDurationDays, bytes32 worldIdGroupHash)",
  "event MemberJoined(uint256 indexed circleId, address indexed member, uint256 nullifierHash)",
  "event CircleStarted(uint256 indexed circleId, uint64 startTime, address[] payoutOrder)",
  "event Deposited(uint256 indexed circleId, uint256 indexed round, address indexed member, uint128 amount)",
  "event Claimed(uint256 indexed circleId, uint256 indexed round, address indexed recipient, uint256 amount)",
]);

export const ROSCA_CONTRACT_ADDRESS = (process.env.NEXT_PUBLIC_ROSCA_CONTRACT_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`;
export const ROSCA_V2_ADDRESS = (process.env.NEXT_PUBLIC_ROSCA_V2_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`;

export const ROSCA_V2_ABI = parseAbi([
  "function createCircle(address token, uint128 contribution, uint128 bond, uint32 memberCap, uint32 roundDurationDays, bytes32 worldIdGroupHash) returns (uint256)",
  "struct PermitTransferDetails { address token; uint256 amount; }",
  "struct PermitTransferFrom { PermitTransferDetails permitted; uint256 nonce; uint256 deadline; }",
  "function joinCircle(uint256 circleId, uint256 nullifierHash, uint256[8] proof, PermitTransferFrom permitMsg, bytes signature)",
  "function start(uint256 circleId)",
  "function deposit(uint256 circleId, PermitTransferFrom permitMsg, bytes signature)",
  "function coverMissed(uint256 circleId, uint256 round, address member)",
  "function claim(uint256 circleId, uint256 round)",
  "function refundBond(uint256 circleId)",
  "function currentRound(uint256 circleId) view returns (uint256)",
  "function getMembers(uint256 circleId) view returns (address[])",
  "function getCircle(uint256 circleId) view returns (address creator, address token, uint128 contribution, uint128 bond, uint32 memberCap, uint32 roundDurationDays, uint64 startTime, bytes32 worldIdGroupHash)",
  "function bondOf(uint256 circleId, address member) view returns (uint128)",
  "function bondSlashed(uint256 circleId, address member) view returns (bool)",
  "function bondRefunded(uint256 circleId, address member) view returns (bool)",
  "event CircleCreated(uint256 indexed circleId, address indexed creator, address token, uint128 contribution, uint128 bond, uint32 memberCap, uint32 roundDurationDays, bytes32 worldIdGroupHash)",
  "event MemberJoined(uint256 indexed circleId, address indexed member, uint256 nullifierHash, uint128 bond)",
  "event MissedCovered(uint256 indexed circleId, uint256 indexed round, address indexed member, uint128 amount)",
  "event BondRefunded(uint256 indexed circleId, address indexed member, uint128 amount)",
]);
export const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`;
export const PERMIT2_ADDRESS = (process.env.NEXT_PUBLIC_PERMIT2_ADDRESS ?? "0x000000000022D473030F116dDEE9F6B43aC78BA3") as `0x${string}`;
export const WORLDCHAIN_RPC = process.env.NEXT_PUBLIC_WORLDCHAIN_RPC ?? "https://worldchain-sepolia.g.alchemy.com/public";

export const worldchainSepolia = {
  id: 4801,
  name: "World Chain Sepolia",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: [WORLDCHAIN_RPC] },
    public: { http: [WORLDCHAIN_RPC] },
  },
} as const;

export const publicClient = createPublicClient({
  chain: worldchainSepolia,
  transport: http(WORLDCHAIN_RPC),
});

export async function getCircleMembers(circleId: bigint): Promise<`0x${string}`[]> {
  if (ROSCA_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
    throw new Error("NOT_IMPLEMENTED: ROSCA contract address not configured");
  }
  return publicClient.readContract({
    address: ROSCA_CONTRACT_ADDRESS,
    abi: ROSCA_ABI,
    functionName: "getMembers",
    args: [circleId],
  }) as Promise<`0x${string}`[]>;
}

export async function getCurrentRound(circleId: bigint): Promise<bigint> {
  if (ROSCA_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
    throw new Error("NOT_IMPLEMENTED: ROSCA contract address not configured");
  }
  return publicClient.readContract({
    address: ROSCA_CONTRACT_ADDRESS,
    abi: ROSCA_ABI,
    functionName: "currentRound",
    args: [circleId],
  }) as Promise<bigint>;
}
