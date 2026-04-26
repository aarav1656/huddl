"use client";

import { useState, useEffect } from "react";
import { MiniKit } from "@worldcoin/minikit-js";
import { Shield, Zap, Users } from "lucide-react";
import { DealCard } from "@/components/DealCard";
import { BottomNav } from "@/components/BottomNav";
import { MOCK_DEALS } from "@/lib/mock-vendors";

type Tab = "all" | "airtime" | "esim" | "giftcard" | "gaming";

const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "airtime", label: "Airtime" },
  { id: "esim", label: "eSIM" },
  { id: "giftcard", label: "Gift Cards" },
  { id: "gaming", label: "Gaming" },
];

export default function HomePage() {
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("all");

  useEffect(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem("huddl_wallet") : null;
    if (stored) setWalletAddress(stored);
  }, []);

  async function handleConnect() {
    if (!MiniKit.isInstalled()) {
      setError("Open inside World App to connect your wallet.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await MiniKit.walletAuth({
        nonce: crypto.randomUUID().replace(/-/g, ""),
        expirationTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        notBefore: new Date(Date.now() - 1000),
        statement: "Sign in to Huddl to buy together.",
      });
      const addr = result.data.address;
      setWalletAddress(addr);
      localStorage.setItem("huddl_wallet", addr);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed");
    } finally {
      setLoading(false);
    }
  }

  const filteredDeals = MOCK_DEALS.filter((d) => {
    if (activeTab === "all") return true;
    const cat = d.category.toLowerCase();
    if (activeTab === "airtime") return cat === "airtime";
    if (activeTab === "esim") return cat === "esim";
    if (activeTab === "giftcard") return cat === "gift card";
    if (activeTab === "gaming") return cat === "gaming";
    return true;
  });

  const [featuredDeal, ...restDeals] = filteredDeals;

  if (!walletAddress) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-5">
        <div className="w-full max-w-sm space-y-8 slide-up">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-lime/10 border border-lime/20 mb-2">
              <Shield size={12} className="text-lime" />
              <span className="text-lime text-xs font-bold tracking-wide uppercase">World App Exclusive</span>
            </div>
            <h1 className="font-display text-5xl font-bold leading-[1.0] text-warm-50">
              Buy together.<br />
              <span className="text-lime">Pay less.</span>
            </h1>
            <p className="text-warm-400 text-base leading-relaxed">
              Verified humans only. No bots, no fakes.<br />
              Real deals, split among real people.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <StatTile label="Deals live" value="5" />
            <StatTile label="Avg savings" value="55%" />
            <StatTile label="Humans" value="280+" />
          </div>

          <div className="space-y-3">
            <TrustRow icon={<Shield size={16} className="text-lime" />} text="World ID verifies every buyer — 1 human, 1 seat" />
            <TrustRow icon={<Zap size={16} className="text-lime" />} text="Instant refund if deal doesn't fill — zero risk" />
            <TrustRow icon={<Users size={16} className="text-lime" />} text="Group buying power — up to 60% off retail" />
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
              {error}
            </div>
          )}

          <button
            onClick={handleConnect}
            disabled={loading}
            className="btn-lime w-full py-4 px-6 text-base flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="inline-block w-4 h-4 border-2 border-navy border-t-transparent rounded-full animate-spin" />
            ) : null}
            {loading ? "Connecting…" : "Continue with World App"}
          </button>

          <p className="text-center text-xs text-warm-600">
            Open inside World App. Orb-verified humans only.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-24">
      <header className="sticky top-0 z-40 bg-[#0a1628]/95 backdrop-blur-md border-b border-white/5">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center justify-between">
          <div>
            <span className="font-display text-xl font-bold text-lime">Huddl</span>
            <span className="text-warm-600 text-xs ml-2">World Chain</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="verified-badge">Verified</span>
            <span className="text-warm-400 text-xs font-mono">
              {walletAddress.slice(0, 6)}…{walletAddress.slice(-4)}
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-md mx-auto px-4 space-y-5 pt-4">
        <div>
          <h2 className="font-display text-2xl font-bold mb-1">Today&apos;s Deals</h2>
          <p className="text-warm-400 text-sm">Join a group. Split the cost. Everyone wins.</p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-colors ${
                activeTab === tab.id
                  ? "bg-lime text-navy"
                  : "bg-white/5 text-warm-400 hover:bg-white/10"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredDeals.length === 0 ? (
          <EmptyDeals />
        ) : (
          <>
            {featuredDeal && <DealCard deal={featuredDeal} featured />}
            {restDeals.length > 0 && (
              <div className="space-y-3">
                {restDeals.map((deal) => (
                  <DealCard key={deal.id} deal={deal} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <BottomNav />
    </main>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-dark rounded-xl p-3 text-center">
      <p className="font-display text-2xl font-bold text-lime tabular">{value}</p>
      <p className="text-warm-600 text-[10px] uppercase tracking-wide mt-0.5">{label}</p>
    </div>
  );
}

function TrustRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-7 h-7 rounded-full bg-lime/10 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <p className="text-warm-400 text-sm leading-snug">{text}</p>
    </div>
  );
}

function EmptyDeals() {
  return (
    <div className="card-dark rounded-2xl p-8 text-center space-y-3">
      <div className="text-4xl mb-2">🛒</div>
      <p className="font-display text-lg font-bold">No deals in this category yet.</p>
      <p className="text-warm-400 text-sm">Vendors are posting deals fast. Check back soon or switch category.</p>
    </div>
  );
}
