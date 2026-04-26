/**
 * Pottr XMTP reminder bot
 *
 * Polls every started circle, finds rounds whose deadline is <24h away,
 * reads on-chain `roundDeposited` for each member, DMs the non-depositors
 * via XMTP with a deep link to the deposit page.
 *
 * Run: BOT_PRIVATE_KEY=0x... npx tsx scripts/reminder-bot.ts
 * Cron-friendly: every 30 min.
 */
import "dotenv/config";
import { promises as fs } from "fs";
import path from "path";
import { Client, IdentifierKind, type Signer } from "@xmtp/node-sdk";
import {
  createPublicClient,
  http,
  parseAbi,
  toBytes,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const RPC = process.env.NEXT_PUBLIC_WORLDCHAIN_RPC ?? "https://worldchain-sepolia.g.alchemy.com/public";
const ROSCA = (process.env.NEXT_PUBLIC_ROSCA_CONTRACT_ADDRESS ?? "") as Hex;
const APP_URL = process.env.PUBLIC_APP_URL ?? "https://pottr.app";
const KEY = process.env.BOT_PRIVATE_KEY as Hex | undefined;
const REMINDER_WINDOW_HOURS = Number(process.env.REMINDER_WINDOW_HOURS ?? 24);

if (!KEY) throw new Error("BOT_PRIVATE_KEY required");
if (!ROSCA) throw new Error("NEXT_PUBLIC_ROSCA_CONTRACT_ADDRESS required");

const ABI = parseAbi([
  "function getMembers(uint256 circleId) view returns (address[])",
  "function getCircle(uint256 circleId) view returns (address creator, address token, uint128 contribution, uint32 memberCap, uint32 roundDurationDays, uint64 startTime, bytes32 worldIdGroupHash)",
  "function currentRound(uint256 circleId) view returns (uint256)",
  "function roundDeposited(uint256 circleId, uint256 key) view returns (bool)",
]);

const chain = {
  id: 4801,
  name: "World Chain Sepolia",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [RPC] }, public: { http: [RPC] } },
} as const;

const client = createPublicClient({ chain, transport: http(RPC) });
const account = privateKeyToAccount(KEY);

interface OffchainCircle {
  id: string;
  onChainId?: string;
  started?: boolean;
  name?: string;
  members: string[];
}

async function loadCircles(): Promise<OffchainCircle[]> {
  const file = path.join(process.cwd(), "data", "circles.json");
  try {
    const raw = await fs.readFile(file, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

interface CircleState {
  members: readonly `0x${string}`[];
  contribution: bigint;
  memberCap: number;
  roundDurationDays: number;
  startTime: bigint;
  round: bigint;
}

async function readCircleState(onChainId: bigint): Promise<CircleState | null> {
  try {
    const [info, members, round] = await Promise.all([
      client.readContract({ address: ROSCA, abi: ABI, functionName: "getCircle", args: [onChainId] }),
      client.readContract({ address: ROSCA, abi: ABI, functionName: "getMembers", args: [onChainId] }),
      client.readContract({ address: ROSCA, abi: ABI, functionName: "currentRound", args: [onChainId] }),
    ]);
    const tuple = info as readonly [
      `0x${string}`,
      `0x${string}`,
      bigint,
      number,
      number,
      bigint,
      `0x${string}`,
    ];
    return {
      members: members as readonly `0x${string}`[],
      contribution: tuple[2],
      memberCap: Number(tuple[3]),
      roundDurationDays: Number(tuple[4]),
      startTime: tuple[5],
      round: round as bigint,
    };
  } catch (e) {
    console.error(`read failed for ${onChainId}`, e);
    return null;
  }
}

async function findNonDepositors(
  onChainId: bigint,
  state: CircleState
): Promise<`0x${string}`[]> {
  const round = state.round;
  const memberCap = BigInt(state.memberCap);
  const out: `0x${string}`[] = [];
  for (let i = BigInt(0); i < memberCap; i++) {
    const key = round * memberCap + i;
    const deposited = (await client.readContract({
      address: ROSCA,
      abi: ABI,
      functionName: "roundDeposited",
      args: [onChainId, key],
    })) as boolean;
    if (!deposited) out.push(state.members[Number(i)]);
  }
  return out;
}

function makeSigner(): Signer {
  return {
    type: "EOA",
    getIdentifier: () => ({
      identifier: account.address,
      identifierKind: IdentifierKind.Ethereum,
    }),
    signMessage: async (message: string) => {
      const sig = await account.signMessage({ message });
      return toBytes(sig);
    },
  };
}

async function main() {
  console.log(`bot=${account.address}`);
  const xmtp = await Client.create(makeSigner(), { env: "production" });
  const circles = await loadCircles();
  const started = circles.filter((c) => c.started && c.onChainId);
  console.log(`scanning ${started.length} active circle(s)`);

  let sent = 0;
  for (const c of started) {
    const id = BigInt(c.onChainId!);
    const state = await readCircleState(id);
    if (!state || state.startTime === BigInt(0)) continue;

    if (state.round >= BigInt(state.memberCap)) continue;

    const roundEnd =
      Number(state.startTime) +
      Number(state.round + BigInt(1)) * state.roundDurationDays * 86400;
    const remaining = roundEnd - Math.floor(Date.now() / 1000);
    if (remaining <= 0 || remaining > REMINDER_WINDOW_HOURS * 3600) continue;

    const nonDepositors = await findNonDepositors(id, state);
    if (nonDepositors.length === 0) continue;

    const hours = Math.max(1, Math.round(remaining / 3600));
    const human = (Number(state.contribution) / 1e6).toFixed(2);
    const link = `${APP_URL}/circles/${c.id}`;
    const msg = `Pottr reminder: round ${
      Number(state.round) + 1
    } of "${c.name ?? c.id.slice(0, 6)}" ends in ${hours}h. Deposit ${human} USDC: ${link}`;

    const checks = await Client.canMessage(
      nonDepositors.map((addr) => ({
        identifier: addr,
        identifierKind: IdentifierKind.Ethereum,
      })),
      "production"
    );

    for (const addr of nonDepositors) {
      try {
        if (!checks.get(addr.toLowerCase())) {
          console.log(`skip ${addr}: not on XMTP`);
          continue;
        }
        const dm = await xmtp.conversations.createDmWithIdentifier({
          identifier: addr,
          identifierKind: IdentifierKind.Ethereum,
        });
        await dm.send(msg);
        sent += 1;
        console.log(`reminded ${addr} for circle ${c.id} round ${state.round}`);
      } catch (e) {
        console.error(`failed ${addr}:`, e);
      }
    }
  }
  console.log(`done. ${sent} reminder(s) sent.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
