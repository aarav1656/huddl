import { createPublicClient, http, parseAbi } from "viem";

export const HUDDL_ABI = parseAbi([
  // Vendor
  "function registerVendor() external",
  "function isVendor(address vendor) external view returns (bool)",
  // Deal creation
  "function createDeal(address token, uint256 pricePerSeat, uint32 minSeats, uint32 maxSeats, uint64 duration, string calldata metadataUri) external returns (uint256 dealId)",
  // Joining
  "function joinDeal(uint256 dealId, uint256 nullifierHash, uint256[8] calldata proof) external",
  "function joinDealWithPermit(uint256 dealId, uint256 nullifierHash, uint256[8] calldata proof, (address token, uint256 amount) permitted, uint256 nonce, uint256 deadline, bytes calldata signature) external",
  // State
  "function executeDeal(uint256 dealId) external",
  "function refundDeal(uint256 dealId) external",
  // Views
  "function getDeal(uint256 dealId) external view returns (address vendor, address token, uint256 pricePerSeat, uint32 minSeats, uint32 maxSeats, uint64 deadline, uint8 status, uint32 seatsFilled)",
  "function getMembers(uint256 dealId) external view returns (address[])",
  "function hasSeat(uint256 dealId, address buyer) external view returns (bool)",
  "function nullifierUsed(uint256 dealId, uint256 nullifierHash) external view returns (bool)",
  "function nextDealId() external view returns (uint256)",
  // Events
  "event DealCreated(uint256 indexed dealId, address indexed vendor, address token, uint256 pricePerSeat, uint32 minSeats, uint32 maxSeats, uint64 deadline, string metadataUri)",
  "event SeatTaken(uint256 indexed dealId, address indexed buyer, uint256 nullifierHash)",
  "event DealExecuted(uint256 indexed dealId, address indexed vendor, uint256 totalAmount)",
  "event DealRefunded(uint256 indexed dealId, uint32 seatsRefunded)",
  "event VendorRegistered(address indexed vendor)",
]);

export const HUDDL_CONTRACT_ADDRESS = (
  process.env.NEXT_PUBLIC_HUDDL_CONTRACT_ADDRESS ?? "0x0000000000000000000000000000000000000000"
) as `0x${string}`;

export const USDC_ADDRESS = (
  process.env.NEXT_PUBLIC_USDC_ADDRESS ?? "0x0000000000000000000000000000000000000000"
) as `0x${string}`;

export const PERMIT2_ADDRESS = (
  process.env.NEXT_PUBLIC_PERMIT2_ADDRESS ?? "0x000000000022D473030F116dDEE9F6B43aC78BA3"
) as `0x${string}`;

export const WORLDCHAIN_RPC =
  process.env.NEXT_PUBLIC_WORLDCHAIN_RPC ?? "https://worldchain-sepolia.g.alchemy.com/public";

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

export const DEAL_STATUS = {
  0: "open",
  1: "executed",
  2: "refunded",
} as const;

export type DealStatus = "open" | "executed" | "refunded";

export interface OnChainDeal {
  vendor: `0x${string}`;
  token: `0x${string}`;
  pricePerSeat: bigint;
  minSeats: number;
  maxSeats: number;
  deadline: bigint;
  status: DealStatus;
  seatsFilled: number;
}

export async function fetchOnChainDeal(dealId: bigint): Promise<OnChainDeal> {
  if (HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
    throw new Error("NOT_IMPLEMENTED: Huddl contract address not configured");
  }
  const raw = await publicClient.readContract({
    address: HUDDL_CONTRACT_ADDRESS,
    abi: HUDDL_ABI,
    functionName: "getDeal",
    args: [dealId],
  }) as [
    `0x${string}`,
    `0x${string}`,
    bigint,
    number,
    number,
    bigint,
    number,
    number,
  ];
  return {
    vendor: raw[0],
    token: raw[1],
    pricePerSeat: raw[2],
    minSeats: raw[3],
    maxSeats: raw[4],
    deadline: raw[5],
    status: DEAL_STATUS[raw[6] as 0 | 1 | 2],
    seatsFilled: raw[7],
  };
}

export async function fetchDealMembers(dealId: bigint): Promise<`0x${string}`[]> {
  if (HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
    throw new Error("NOT_IMPLEMENTED: Huddl contract address not configured");
  }
  return publicClient.readContract({
    address: HUDDL_CONTRACT_ADDRESS,
    abi: HUDDL_ABI,
    functionName: "getMembers",
    args: [dealId],
  }) as Promise<`0x${string}`[]>;
}

export async function fetchNextDealId(): Promise<bigint> {
  if (HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
    throw new Error("NOT_IMPLEMENTED: Huddl contract address not configured");
  }
  return publicClient.readContract({
    address: HUDDL_CONTRACT_ADDRESS,
    abi: HUDDL_ABI,
    functionName: "nextDealId",
  }) as Promise<bigint>;
}
