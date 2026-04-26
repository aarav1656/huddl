"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Briefcase, RotateCcw, CheckCircle2, RefreshCw } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { HUDDL_ABI, HUDDL_CONTRACT_ADDRESS, publicClient } from "@/lib/huddl-contract";
import { MOCK_DEALS } from "@/lib/mock-vendors";
import type { Deal } from "@/lib/huddl-types";
import { MiniKit } from "@worldcoin/minikit-js";
import Link from "next/link";

type Tab = "active" | "completed" | "refunded";

const CONTRACT_UNSET = HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000";

async function fetchUserDeals(wallet: string): Promise<Deal[]> {
  if (CONTRACT_UNSET) {
    return MOCK_DEALS.map((d) => ({ ...d })) as Deal[];
  }

  try {
    const latestBlock = await publicClient.getBlockNumber();
    const fromBlock = latestBlock > 5000n ? latestBlock - 5000n : 0n;

    const seatEvents = await publicClient.getContractEvents({
      address: HUDDL_CONTRACT_ADDRESS,
      abi: HUDDL_ABI,
      eventName: "SeatTaken",
      args: { buyer: wallet as `0x${string}` },
      fromBlock,
      toBlock: "latest",
    });

    const dealIds = [...new Set(seatEvents.map((e) => {
      const args = e.args as { dealId: bigint };
      return args.dealId;
    }))];

    const deals: Deal[] = await Promise.all(
      dealIds.map(async (dealId) => {
        const raw = await publicClient.readContract({
          address: HUDDL_CONTRACT_ADDRESS,
          abi: HUDDL_ABI,
          functionName: "getDeal",
          args: [dealId],
        }) as [`0x${string}`, `0x${string}`, bigint, number, number, bigint, number, number];

        const statusMap: Record<number, "open" | "executed" | "refunded"> = {
          0: "open",
          1: "executed",
          2: "refunded",
        };
        const pricePerSeat = Number(raw[2]) / 1e6;

        return {
          id: dealId.toString(),
          vendorAddress: raw[0],
          vendorName: raw[0].slice(0, 6) + "…" + raw[0].slice(-4),
          vendorLogo: "",
          title: "Deal #" + dealId.toString(),
          description: "",
          image: "",
          originalPrice: pricePerSeat * 1.5,
          groupPrice: pricePerSeat,
          minSeats: raw[3],
          maxSeats: raw[4],
          seatsFilled: raw[7],
          deadlineTs: Number(raw[5]) * 1000,
          status: statusMap[raw[6]] ?? "open",
          category: "General",
        } satisfies Deal;
      })
    );
    return deals;
  } catch {
    return MOCK_DEALS.map((d) => ({ ...d })) as Deal[];
  }
}

async function claimRefund(dealId: string): Promise<void> {
  if (!MiniKit.isInstalled()) throw new Error("Open inside World App to claim refund.");
  if (CONTRACT_UNSET) throw new Error("Contract not deployed. Demo refunds available at launch.");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const miniKitAny = MiniKit as any;
  const result = await miniKitAny.commandsAsync.sendTransaction({
    transaction: [
      {
        address: HUDDL_CONTRACT_ADDRESS,
        abi: HUDDL_ABI,
        functionName: "refundDeal",
        args: [BigInt(dealId)],
      },
    ],
  }) as { finalPayload: { status: string } };
  if (result.finalPayload.status === "error") {
    throw new Error("Transaction failed or was cancelled.");
  }
}

export default function MyDealsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("active");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimedIds, setClaimedIds] = useState<Set<string>>(new Set());
  const [walletAddress, setWalletAddress] = useState<string | null>(null);

  useEffect(() => {
    const addr = typeof window !== "undefined" ? localStorage.getItem("huddl_wallet") : null;
    setWalletAddress(addr);
    if (!addr) {
      setLoading(false);
      return;
    }
    fetchUserDeals(addr).then((d) => {
      setDeals(d);
      setLoading(false);
    });
  }, []);

  const activeDeals = deals.filter((d) => d.status === "open");
  const completedDeals = deals.filter((d) => d.status === "executed");
  const refundedDeals = deals.filter((d) => d.status === "refunded");

  const tabDeals = tab === "active" ? activeDeals : tab === "completed" ? completedDeals : refundedDeals;

  async function handleClaim(dealId: string) {
    setClaimingId(dealId);
    setClaimError(null);
    try {
      await claimRefund(dealId);
      setClaimedIds((prev) => new Set([...prev, dealId]));
    } catch (e) {
      setClaimError(e instanceof Error ? e.message : "Claim failed");
    } finally {
      setClaimingId(null);
    }
  }

  if (!walletAddress) {
    return (
      <main className="min-h-screen pb-24 flex flex-col items-center justify-center px-4">
        <div className="text-center space-y-4 max-w-sm">
          <Briefcase size={40} className="text-warm-600 mx-auto" />
          <p className="font-display text-xl font-bold">Not connected</p>
          <p className="text-warm-400 text-sm">Connect your wallet on the home tab to see your deals.</p>
          <button onClick={() => router.push("/")} className="btn-lime px-6 py-3 text-sm">
            Go home
          </button>
        </div>
        <BottomNav />
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-24">
      <header className="sticky top-0 z-40 bg-[#0a1628]/95 backdrop-blur-md border-b border-white/5">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-lg font-bold flex-1">My Deals</h1>
        </div>
      </header>

      <div className="max-w-md mx-auto px-4 pt-4 space-y-4">
        <div className="flex gap-2">
          {(["active", "completed", "refunded"] as Tab[]).map((t) => {
            const count = t === "active" ? activeDeals.length : t === "completed" ? completedDeals.length : refundedDeals.length;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 py-2 rounded-xl text-xs font-bold capitalize transition-colors ${
                  tab === t ? "bg-lime text-navy" : "bg-white/5 text-warm-400"
                }`}
              >
                {t} {count > 0 && <span className="ml-0.5 opacity-70">({count})</span>}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <RefreshCw size={20} className="text-lime animate-spin" />
          </div>
        ) : tabDeals.length === 0 ? (
          <EmptyTab tab={tab} />
        ) : (
          <div className="space-y-3">
            {claimError && (
              <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                {claimError}
              </div>
            )}
            {tabDeals.map((deal) => (
              <DealRow
                key={deal.id}
                deal={deal}
                onClaim={tab === "refunded" ? () => handleClaim(deal.id) : undefined}
                claiming={claimingId === deal.id}
                claimed={claimedIds.has(deal.id)}
              />
            ))}
          </div>
        )}
      </div>

      <BottomNav />
    </main>
  );
}

function DealRow({
  deal,
  onClaim,
  claiming,
  claimed,
}: {
  deal: Deal;
  onClaim?: () => void;
  claiming: boolean;
  claimed: boolean;
}) {
  const savings = deal.originalPrice > 0
    ? Math.round(((deal.originalPrice - deal.groupPrice) / deal.originalPrice) * 100)
    : 0;

  return (
    <Link href={`/deal/${deal.id}`} className="block">
      <div className="card-dark rounded-xl p-4 space-y-3 hover:border-white/20 transition-colors">
        <div className="flex items-start gap-3">
          {deal.image ? (
            <img src={deal.image} alt={deal.title} className="w-12 h-12 rounded-lg object-cover shrink-0" />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-white/5 flex items-center justify-center shrink-0 text-warm-600 text-xs">
              #{deal.id}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-warm-600 uppercase tracking-wide">{deal.category}</p>
            <p className="font-display font-bold text-sm leading-tight truncate">{deal.title}</p>
            <p className="text-warm-400 text-xs">{deal.vendorName}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-lime font-extrabold text-base">${deal.groupPrice.toFixed(2)}</p>
            {savings > 0 && <p className="text-[10px] text-warm-600 line-through">${deal.originalPrice}</p>}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <StatusBadge status={deal.status} />
          {deal.status === "refunded" && onClaim && (
            <button
              onClick={(e) => { e.preventDefault(); onClaim(); }}
              disabled={claiming || claimed}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors ${
                claimed
                  ? "bg-white/5 text-warm-400 cursor-default"
                  : "bg-lime text-navy hover:bg-lime-dark"
              }`}
            >
              {claiming ? (
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 border-2 border-navy border-t-transparent rounded-full animate-spin" />
                  Claiming…
                </span>
              ) : claimed ? (
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} />
                  Refunded
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <RotateCcw size={12} />
                  Claim Refund
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </Link>
  );
}

function StatusBadge({ status }: { status: Deal["status"] }) {
  if (status === "open") {
    return (
      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-lime/10 text-lime border border-lime/20">
        Active
      </span>
    );
  }
  if (status === "executed") {
    return (
      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 flex items-center gap-1 w-fit">
        <CheckCircle2 size={10} />
        Completed
      </span>
    );
  }
  return (
    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20">
      Refunded
    </span>
  );
}

function EmptyTab({ tab }: { tab: Tab }) {
  const messages: Record<Tab, { icon: string; title: string; body: string }> = {
    active: {
      icon: "🛒",
      title: "No active deals",
      body: "Browse the feed and join a group buy to see it here.",
    },
    completed: {
      icon: "✅",
      title: "No completed deals yet",
      body: "When a deal you joined reaches min seats and executes, it appears here.",
    },
    refunded: {
      icon: "↩️",
      title: "No refunds",
      body: "Refunds appear here if a deal you joined didn't fill before its deadline.",
    },
  };
  const m = messages[tab];
  return (
    <div className="card-dark rounded-2xl p-8 text-center space-y-3">
      <div className="text-4xl mb-2">{m.icon}</div>
      <p className="font-display text-lg font-bold">{m.title}</p>
      <p className="text-warm-400 text-sm">{m.body}</p>
    </div>
  );
}
