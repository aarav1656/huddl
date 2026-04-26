import { type NextRequest, NextResponse } from "next/server";
import { HUDDL_ABI, HUDDL_CONTRACT_ADDRESS, publicClient, DEAL_STATUS } from "@/lib/huddl-contract";
import { MOCK_DEALS } from "@/lib/mock-vendors";
import type { Deal } from "@/lib/huddl-types";

const CONTRACT_UNSET = HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000";

export async function GET(_req: NextRequest) {
  if (CONTRACT_UNSET) {
    return NextResponse.json({ deals: MOCK_DEALS as Deal[] });
  }

  try {
    const latestBlock = await publicClient.getBlockNumber();
    const fromBlock = latestBlock > 5000n ? latestBlock - 5000n : 0n;

    const events = await publicClient.getContractEvents({
      address: HUDDL_CONTRACT_ADDRESS,
      abi: HUDDL_ABI,
      eventName: "DealCreated",
      fromBlock,
      toBlock: "latest",
    });

    const deals: Deal[] = await Promise.all(
      events.map(async (ev) => {
        const args = ev.args as {
          dealId: bigint;
          vendor: `0x${string}`;
          token: `0x${string}`;
          pricePerSeat: bigint;
          minSeats: number;
          maxSeats: number;
          deadline: bigint;
          metadataUri: string;
        };

        let meta: { title?: string; description?: string; image?: string; originalPrice?: number } = {};
        try {
          meta = JSON.parse(args.metadataUri) as typeof meta;
        } catch {
          // metadataUri may be a plain string title
          meta = { title: args.metadataUri };
        }

        const raw = await publicClient.readContract({
          address: HUDDL_CONTRACT_ADDRESS,
          abi: HUDDL_ABI,
          functionName: "getDeal",
          args: [args.dealId],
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

        const status = DEAL_STATUS[raw[6] as 0 | 1 | 2];
        const seatsFilled = raw[7];
        const deadlineTs = Number(raw[5]) * 1000;
        const pricePerSeat = Number(raw[2]) / 1e6;

        return {
          id: args.dealId.toString(),
          vendorAddress: args.vendor,
          vendorName: args.vendor.slice(0, 6) + "…" + args.vendor.slice(-4),
          vendorLogo: "",
          title: meta.title ?? "Deal #" + args.dealId.toString(),
          description: meta.description ?? "",
          image: meta.image ?? "",
          originalPrice: meta.originalPrice ?? pricePerSeat * 1.5,
          groupPrice: pricePerSeat,
          minSeats: raw[3],
          maxSeats: raw[4],
          seatsFilled,
          deadlineTs,
          status,
          category: "General",
        } satisfies Deal;
      })
    );

    return NextResponse.json({ deals });
  } catch (err) {
    console.error("[/api/deals] Error reading chain:", err);
    return NextResponse.json({ deals: MOCK_DEALS as Deal[] });
  }
}
