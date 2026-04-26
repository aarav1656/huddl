import { type NextRequest, NextResponse } from "next/server";
import { HUDDL_ABI, HUDDL_CONTRACT_ADDRESS, publicClient, DEAL_STATUS } from "@/lib/huddl-contract";
import { getDealById } from "@/lib/mock-vendors";
import type { Deal } from "@/lib/huddl-types";

const CONTRACT_UNSET = HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, ctx: RouteContext) {
  const { id } = await ctx.params;

  if (CONTRACT_UNSET) {
    const mock = getDealById(id);
    if (!mock) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    return NextResponse.json({ deal: mock as Deal, members: [] });
  }

  try {
    const dealId = BigInt(id);

    const [rawDeal, members] = await Promise.all([
      publicClient.readContract({
        address: HUDDL_CONTRACT_ADDRESS,
        abi: HUDDL_ABI,
        functionName: "getDeal",
        args: [dealId],
      }) as Promise<[`0x${string}`, `0x${string}`, bigint, number, number, bigint, number, number]>,
      publicClient.readContract({
        address: HUDDL_CONTRACT_ADDRESS,
        abi: HUDDL_ABI,
        functionName: "getMembers",
        args: [dealId],
      }) as Promise<`0x${string}`[]>,
    ]);

    const latestBlock = await publicClient.getBlockNumber();
    const fromBlock = latestBlock > 5000n ? latestBlock - 5000n : 0n;

    const createdEvents = await publicClient.getContractEvents({
      address: HUDDL_CONTRACT_ADDRESS,
      abi: HUDDL_ABI,
      eventName: "DealCreated",
      args: { dealId },
      fromBlock,
      toBlock: "latest",
    });

    const ev = createdEvents[0];
    const metaUri = (ev?.args as { metadataUri?: string } | undefined)?.metadataUri ?? "";
    let meta: { title?: string; description?: string; image?: string; originalPrice?: number } = {};
    try {
      meta = JSON.parse(metaUri) as typeof meta;
    } catch {
      meta = { title: metaUri };
    }

    const status = DEAL_STATUS[rawDeal[6] as 0 | 1 | 2];
    const pricePerSeat = Number(rawDeal[2]) / 1e6;

    const deal: Deal = {
      id,
      vendorAddress: rawDeal[0],
      vendorName: rawDeal[0].slice(0, 6) + "…" + rawDeal[0].slice(-4),
      vendorLogo: "",
      title: meta.title ?? "Deal #" + id,
      description: meta.description ?? "",
      image: meta.image ?? "",
      originalPrice: meta.originalPrice ?? pricePerSeat * 1.5,
      groupPrice: pricePerSeat,
      minSeats: rawDeal[3],
      maxSeats: rawDeal[4],
      seatsFilled: rawDeal[7],
      deadlineTs: Number(rawDeal[5]) * 1000,
      status,
      category: "General",
      members: members as string[],
    };

    return NextResponse.json({ deal, members });
  } catch (err) {
    console.error("[/api/deals/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to fetch deal" }, { status: 500 });
  }
}
