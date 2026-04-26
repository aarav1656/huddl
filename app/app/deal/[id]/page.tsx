"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Users,
  Clock,
  Shield,
  Share2,
  ChevronDown,
  ChevronUp,
  CheckCircle,
} from "lucide-react";
import { MiniKit } from "@worldcoin/minikit-js";
import { CountdownTimer } from "@/components/CountdownTimer";
import { BottomNav } from "@/components/BottomNav";
import { getDealById, savingsPercent } from "@/lib/mock-vendors";
import { HUDDL_CONTRACT_ADDRESS } from "@/lib/huddl-contract";
import type { MockDeal } from "@/lib/mock-vendors";

interface PageProps {
  params: Promise<{ id: string }>;
}

const FAQ_ITEMS = [
  {
    q: "What if the deal doesn't fill?",
    a: "If the minimum seats aren't filled before the deadline, every buyer is automatically refunded 100% on-chain. No action needed from you.",
  },
  {
    q: "How is delivery handled?",
    a: "After the deal executes, the vendor delivers the product (code, credit, or eSIM) to your wallet address or registered contact. Delivery is typically within 30 minutes.",
  },
  {
    q: "Why verified humans only?",
    a: "World ID ensures each seat is taken by a real, unique human. This prevents bots from gaming deals and ensures fair access for everyone.",
  },
  {
    q: "Is my payment safe?",
    a: "Your USDC is held in the Huddl smart contract until the deal executes. If the deal fails or is refunded, the contract returns your funds automatically.",
  },
];

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const MOCK_MEMBERS = [
  "0x1234567890abcdef1234567890abcdef12345678",
  "0x9876543210fedcba9876543210fedcba98765432",
  "0xabcdef1234567890abcdef1234567890abcdef12",
];

export default function DealDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const [deal, setDeal] = useState<MockDeal | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    const d = getDealById(id);
    setDeal(d ?? null);
    const stored = localStorage.getItem("huddl_wallet");
    if (stored) setWalletAddress(stored);
  }, [id]);

  async function handleJoin() {
    if (!walletAddress) {
      setError("Connect your wallet first.");
      return;
    }
    if (!MiniKit.isInstalled()) {
      setError("Open inside World App to join a deal.");
      return;
    }
    if (HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
      setError("Contract not yet deployed. Join during the live demo on Worldchain Sepolia.");
      return;
    }
    setJoining(true);
    setError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const miniKitAny = MiniKit as any;
      const verifyResult = await miniKitAny.commandsAsync.verify({
        action: process.env.NEXT_PUBLIC_WORLD_ACTION ?? "join-huddl",
        signal: id,
        verification_level: "orb",
      }) as { finalPayload: { status: string } & Record<string, unknown> };
      if (!verifyResult.finalPayload || verifyResult.finalPayload.status === "error") {
        throw new Error("World ID verification failed or was cancelled.");
      }

      const verifyRes = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...verifyResult.finalPayload,
          action: process.env.NEXT_PUBLIC_WORLD_ACTION ?? "join-huddl",
          signal: id,
        }),
      });

      if (!verifyRes.ok) {
        const data = await verifyRes.json() as { error?: string };
        throw new Error(data.error ?? "Verification failed");
      }

      setJoined(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to join deal");
    } finally {
      setJoining(false);
    }
  }

  async function handleShare() {
    if (MiniKit.isInstalled()) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (MiniKit.commands as any).share({
        title: `Join me on Huddl: ${deal?.title}`,
        text: `Get ${deal?.title} for just $${deal?.groupPrice} (was $${deal?.originalPrice}). Verified humans only!`,
        url: `https://huddl.xyz/deal/${id}`,
      });
    } else if (navigator.share) {
      await navigator.share({
        title: `Huddl deal: ${deal?.title}`,
        url: window.location.href,
      });
    }
  }

  if (!deal) {
    return (
      <main className="min-h-screen pb-24 flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="font-display text-xl font-bold">Deal not found</p>
          <p className="text-warm-400 text-sm">This deal may have expired or been removed.</p>
          <button
            onClick={() => router.push("/")}
            className="btn-lime px-6 py-3 text-sm mt-2"
          >
            Back to deals
          </button>
        </div>
      </main>
    );
  }

  const fillPct = Math.round((deal.seatsFilled / deal.maxSeats) * 100);
  const seatsLeft = deal.maxSeats - deal.seatsFilled;
  const savings = savingsPercent(deal.originalPrice, deal.groupPrice);
  const displayMembers = walletAddress
    ? [walletAddress, ...MOCK_MEMBERS].slice(0, deal.seatsFilled)
    : MOCK_MEMBERS.slice(0, deal.seatsFilled);

  return (
    <main className="min-h-screen pb-32">
      <div className="relative h-60 overflow-hidden">
        <img
          src={deal.image}
          alt={deal.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a1628] via-[#0a1628]/40 to-transparent" />
        <button
          onClick={() => router.back()}
          className="absolute top-4 left-4 w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center"
        >
          <ArrowLeft size={18} />
        </button>
        <button
          onClick={handleShare}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center"
        >
          <Share2 size={16} />
        </button>
      </div>

      <div className="max-w-md mx-auto px-4 -mt-4 space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <span className="savings-badge">Save {savings}%</span>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-white/5 text-warm-400">
              {deal.category}
            </span>
            <span className="verified-badge">Verified humans only</span>
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight">{deal.title}</h1>
          <p className="text-warm-400 text-sm leading-relaxed">{deal.description}</p>
        </div>

        <div className="card-dark rounded-2xl p-4 space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-warm-600 text-xs uppercase tracking-wide mb-1">Group price</p>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-4xl font-black text-lime">${deal.groupPrice}</span>
                <span className="price-original text-base">${deal.originalPrice}</span>
              </div>
              <p className="text-lime text-xs font-bold mt-0.5">
                You save ${(deal.originalPrice - deal.groupPrice).toFixed(0)} per seat
              </p>
            </div>
            <div className="text-right">
              <p className="text-warm-600 text-xs mb-1">Time left</p>
              <CountdownTimer deadlineTs={deal.deadlineTs} />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <div className="flex items-center gap-1.5 text-sm text-warm-400">
                <Users size={14} />
                <span>{deal.seatsFilled} of {deal.maxSeats} seats filled</span>
              </div>
              <span className="text-lime text-sm font-bold">{seatsLeft} left</span>
            </div>
            <div className="progress-track h-3">
              <div className="progress-fill h-3" style={{ width: `${fillPct}%` }} />
            </div>
            <p className="text-warm-600 text-xs mt-1.5">
              Minimum {deal.minSeats} seats needed to execute
            </p>
          </div>
        </div>

        <div className="card-dark rounded-2xl p-4 space-y-3">
          <h3 className="font-display font-bold text-sm uppercase tracking-wide text-warm-400">
            Humans joined
          </h3>
          <div className="avatar-stack">
            {displayMembers.map((addr, i) => (
              <div
                key={addr}
                title={addr}
                className="w-9 h-9 rounded-full border-2 border-[#0a1628] flex items-center justify-center text-xs font-bold"
                style={{
                  background: `hsl(${(parseInt(addr.slice(2, 4), 16) * 137) % 360}, 60%, 40%)`,
                  zIndex: displayMembers.length - i,
                }}
              >
                {shortAddr(addr).slice(0, 2)}
              </div>
            ))}
            {seatsLeft > 0 && (
              <div className="w-9 h-9 rounded-full border-2 border-dashed border-white/20 flex items-center justify-center text-warm-600 text-[10px] font-bold"
                style={{ zIndex: 0 }}>
                +{seatsLeft}
              </div>
            )}
          </div>
          {displayMembers.length > 0 && (
            <div className="space-y-1.5">
              {displayMembers.slice(0, 3).map((addr) => (
                <p key={addr} className="text-warm-400 text-xs font-mono">
                  {shortAddr(addr)}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="card-dark rounded-2xl p-4 space-y-3">
          <h3 className="font-display font-bold text-sm uppercase tracking-wide text-warm-400">
            Vendor
          </h3>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center overflow-hidden">
              <img src={deal.vendorLogo} alt={deal.vendorName} className="w-8 h-8 object-contain" />
            </div>
            <div>
              <p className="font-bold text-sm">{deal.vendorName}</p>
              <p className="text-warm-400 text-xs">{deal.category} provider</p>
            </div>
            <div className="ml-auto">
              <span className="verified-badge">On-chain</span>
            </div>
          </div>
        </div>

        <div className="card-dark rounded-2xl overflow-hidden">
          <h3 className="font-display font-bold text-sm uppercase tracking-wide text-warm-400 p-4 border-b border-white/5">
            FAQ
          </h3>
          {FAQ_ITEMS.map((item, i) => (
            <div key={i} className="border-b border-white/5 last:border-b-0">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between p-4 text-left"
              >
                <span className="text-sm font-medium pr-4">{item.q}</span>
                {openFaq === i ? (
                  <ChevronUp size={16} className="text-warm-400 shrink-0" />
                ) : (
                  <ChevronDown size={16} className="text-warm-400 shrink-0" />
                )}
              </button>
              {openFaq === i && (
                <div className="px-4 pb-4 text-sm text-warm-400 leading-relaxed">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {joined ? (
          <div className="card-dark rounded-2xl p-5 text-center space-y-2 border border-lime/30">
            <CheckCircle size={32} className="text-lime mx-auto" />
            <p className="font-display text-lg font-bold">You&apos;re in!</p>
            <p className="text-warm-400 text-sm">
              Seat secured. You&apos;ll be notified when the deal executes or refunds.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              onClick={handleJoin}
              disabled={joining || seatsLeft === 0}
              className="btn-lime w-full py-4 text-base"
            >
              {joining ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-navy border-t-transparent rounded-full animate-spin" />
                  Verifying with World ID…
                </span>
              ) : seatsLeft === 0 ? (
                "Deal Full"
              ) : (
                `Join for $${deal.groupPrice} — only ${seatsLeft} ${seatsLeft === 1 ? "seat" : "seats"} left`
              )}
            </button>
            <button
              onClick={handleShare}
              className="btn-outline w-full py-3.5 text-sm flex items-center justify-center gap-2"
            >
              <Share2 size={15} />
              Invite friends to fill faster
            </button>
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-warm-600 text-xs pb-2">
          <Shield size={11} />
          <span>Protected by Huddl smart contract on World Chain</span>
        </div>
      </div>

      <BottomNav />
    </main>
  );
}
