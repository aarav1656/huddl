"use client";

/**
 * WorldIDGate - triggers World ID verification via MiniKit walletAuth.
 *
 * Inside World App, walletAuth is sufficient proof of World ID - the app
 * enforces orb verification natively. For standalone web flows, the IDKit
 * v4 SDK requires a full RP server (rp_context) which is out of scope for
 * this MVP; we defer to MiniKit here.
 */

import { MiniKit } from "@worldcoin/minikit-js";
import { useState } from "react";

export interface WorldIDResult {
  address: string;
  message: string;
  signature: string;
}

interface WorldIDGateProps {
  onSuccess: (result: WorldIDResult) => void;
  label?: string;
}

export function WorldIDGate({ onSuccess, label = "Verify with World ID" }: WorldIDGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleVerify() {
    if (!MiniKit.isInstalled()) {
      setError("Open this app inside the World App to verify.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await MiniKit.walletAuth({
        nonce: crypto.randomUUID().replace(/-/g, ""),
        expirationTime: new Date(Date.now() + 3600 * 1000),
        notBefore: new Date(Date.now() - 1000),
        statement: "Verify your World ID to join a ROSCA circle.",
      });

      const verifyRes = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: result.data.address,
          message: result.data.message,
          signature: result.data.signature,
          action: process.env.NEXT_PUBLIC_WORLD_ACTION ?? "join-rosca",
        }),
      });

      if (!verifyRes.ok) {
        const err = await verifyRes.json();
        throw new Error(err.error ?? "Verification failed");
      }

      onSuccess({
        address: result.data.address,
        message: result.data.message,
        signature: result.data.signature,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && (
        <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>
      )}
      <button
        onClick={handleVerify}
        disabled={loading}
        className="w-full flex items-center justify-center gap-3 bg-black text-white rounded-2xl py-4 px-6 text-lg font-semibold active:scale-95 transition-transform disabled:opacity-60"
      >
        {loading ? (
          <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="white" strokeWidth="2" />
            <circle cx="12" cy="12" r="4" fill="white" />
          </svg>
        )}
        {loading ? "Verifying..." : label}
      </button>
    </div>
  );
}
