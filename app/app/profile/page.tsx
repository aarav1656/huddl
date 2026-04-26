"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Check, Shield, LogOut } from "lucide-react";
import { MiniKit } from "@worldcoin/minikit-js";
import { BottomNav } from "@/components/BottomNav";
import { MOCK_DEALS } from "@/lib/mock-vendors";
import { HUDDL_CONTRACT_ADDRESS, publicClient, HUDDL_ABI } from "@/lib/huddl-contract";
import type { Deal } from "@/lib/huddl-types";

const CONTRACT_UNSET = HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000";

interface ProfileStats {
  dealsJoined: number;
  dollarsSaved: number;
}

async function fetchStats(wallet: string): Promise<ProfileStats> {
  if (CONTRACT_UNSET) {
    const savings = MOCK_DEALS.reduce((sum, d) => sum + (d.originalPrice - d.groupPrice), 0);
    return { dealsJoined: MOCK_DEALS.length, dollarsSaved: Math.round(savings) };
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

    let dollarsSaved = 0;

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
          vendorName: "",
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

    deals.forEach((d) => {
      if (d.status === "executed") {
        dollarsSaved += d.originalPrice - d.groupPrice;
      }
    });

    return { dealsJoined: deals.length, dollarsSaved: Math.round(dollarsSaved) };
  } catch {
    return { dealsJoined: 0, dollarsSaved: 0 };
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [copied, setCopied] = useState(false);
  const [loadingStats, setLoadingStats] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const worldAction = process.env.NEXT_PUBLIC_WORLD_ACTION ?? "join-huddl";

  useEffect(() => {
    const addr = typeof window !== "undefined" ? localStorage.getItem("huddl_wallet") : null;
    const verified = typeof window !== "undefined" ? localStorage.getItem("huddl_verified") === "1" : false;
    setWalletAddress(addr);
    setIsVerified(verified);

    if (addr) {
      setLoadingStats(true);
      fetchStats(addr).then((s) => {
        setStats(s);
        setLoadingStats(false);
      });
    }
  }, []);

  async function handleVerifyWithMiniKit() {
    if (!MiniKit.isInstalled()) {
      alert("Open inside World App to verify with World ID.");
      return;
    }
    setVerifying(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const miniKitAny = MiniKit as any;
      const verifyResult = await miniKitAny.commandsAsync.verify({
        action: worldAction,
        verification_level: "orb",
      });
      if (!verifyResult?.finalPayload || verifyResult.finalPayload.status === "error") {
        throw new Error("Verification cancelled or failed.");
      }
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...verifyResult.finalPayload,
          action: worldAction,
        }),
      });
      if (res.ok) {
        setIsVerified(true);
        if (typeof window !== "undefined") {
          localStorage.setItem("huddl_verified", "1");
        }
      }
    } catch (e) {
      console.error("Verify error:", e);
    } finally {
      setVerifying(false);
    }
  }

  function handleCopy() {
    if (!walletAddress) return;
    navigator.clipboard.writeText(walletAddress).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleDisconnect() {
    if (typeof window !== "undefined") {
      localStorage.removeItem("huddl_wallet");
      localStorage.removeItem("huddl_verified");
    }
    router.push("/");
  }

  if (!walletAddress) {
    return (
      <main className="min-h-screen pb-24 flex flex-col items-center justify-center px-4">
        <div className="text-center space-y-4 max-w-sm">
          <Shield size={40} className="text-warm-600 mx-auto" />
          <p className="font-display text-xl font-bold">Not connected</p>
          <p className="text-warm-400 text-sm">Connect your wallet on the home tab first.</p>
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
          <h1 className="font-display text-lg font-bold flex-1">Profile</h1>
        </div>
      </header>

      <div className="max-w-md mx-auto px-4 pt-5 space-y-4">
        {/* Identity card */}
        <div className="card-dark rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold shrink-0"
              style={{
                background: `hsl(${(parseInt(walletAddress.slice(2, 4), 16) * 137) % 360}, 60%, 30%)`,
              }}
            >
              {walletAddress.slice(2, 4).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {isVerified ? (
                  <span className="verified-badge">World ID Verified</span>
                ) : (
                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20">
                    Not Verified
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-mono text-sm text-warm-200 truncate">
                  {walletAddress.slice(0, 8)}…{walletAddress.slice(-6)}
                </span>
                <button onClick={handleCopy} className="shrink-0 text-warm-600 hover:text-warm-200 transition-colors">
                  {copied ? <Check size={14} className="text-lime" /> : <Copy size={14} />}
                </button>
              </div>
            </div>
          </div>

          {!isVerified && (
            <button
              onClick={handleVerifyWithMiniKit}
              disabled={verifying}
              className="btn-lime w-full py-3 text-sm flex items-center justify-center gap-2"
            >
              {verifying ? (
                <span className="w-4 h-4 border-2 border-navy border-t-transparent rounded-full animate-spin" />
              ) : (
                <Shield size={15} />
              )}
              {verifying ? "Verifying…" : "Verify with World ID"}
            </button>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard
            label="Deals Joined"
            value={loadingStats ? "…" : (stats?.dealsJoined ?? 0).toString()}
            sub="all time"
          />
          <StatCard
            label="Total Saved"
            value={loadingStats ? "…" : `$${stats?.dollarsSaved ?? 0}`}
            sub="vs retail"
          />
        </div>

        {/* World chain info */}
        <div className="card-dark rounded-2xl p-4 space-y-3">
          <h3 className="font-display font-bold text-sm uppercase tracking-wide text-warm-400">
            Network
          </h3>
          <div className="space-y-2">
            <InfoRow label="Chain" value="World Chain Sepolia" />
            <InfoRow
              label="Contract"
              value={
                HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000"
                  ? "Not deployed"
                  : HUDDL_CONTRACT_ADDRESS.slice(0, 10) + "…" + HUDDL_CONTRACT_ADDRESS.slice(-6)
              }
            />
            <InfoRow label="Token" value="USDC" />
          </div>
        </div>

        {/* Disconnect */}
        <button
          onClick={handleDisconnect}
          className="w-full py-3 rounded-xl border border-red-500/20 text-red-400 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-red-500/5 transition-colors"
        >
          <LogOut size={15} />
          Disconnect Wallet
        </button>
      </div>

      <BottomNav />
    </main>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card-dark rounded-2xl p-4 text-center">
      <p className="font-display text-3xl font-black text-lime tabular">{value}</p>
      <p className="text-warm-200 text-sm font-semibold mt-0.5">{label}</p>
      <p className="text-warm-600 text-xs">{sub}</p>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-warm-400">{label}</span>
      <span className="text-warm-200 font-mono text-xs">{value}</span>
    </div>
  );
}
