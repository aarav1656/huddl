"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Eye } from "lucide-react";
import { MiniKit } from "@worldcoin/minikit-js";
import { BottomNav } from "@/components/BottomNav";
import { HUDDL_ABI, HUDDL_CONTRACT_ADDRESS, USDC_ADDRESS } from "@/lib/huddl-contract";
import { buildPermit2TypedData, generateNonce, getDeadline } from "@/lib/permit2";
import { parseUnits } from "viem";

type Step = 1 | 2;
type Duration = 1 | 6 | 24 | 72;

const DURATION_OPTIONS: { value: Duration; label: string }[] = [
  { value: 1, label: "1 hour" },
  { value: 6, label: "6 hours" },
  { value: 24, label: "24 hours" },
  { value: 72, label: "72 hours" },
];

interface FormState {
  itemName: string;
  imageUrl: string;
  pricePerSeat: string;
  originalPrice: string;
  minSeats: string;
  maxSeats: string;
  duration: Duration;
  description: string;
}

const EMPTY_FORM: FormState = {
  itemName: "",
  imageUrl: "",
  pricePerSeat: "",
  originalPrice: "",
  minSeats: "3",
  maxSeats: "5",
  duration: 24,
  description: "",
};

export default function CreatePage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [vendorRegistered, setVendorRegistered] = useState(false);
  const [registeringVendor, setRegisteringVendor] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const walletAddress = typeof window !== "undefined" ? localStorage.getItem("huddl_wallet") : null;

  const savings =
    form.originalPrice && form.pricePerSeat
      ? Math.max(
          0,
          Math.round(
            ((parseFloat(form.originalPrice) - parseFloat(form.pricePerSeat)) /
              parseFloat(form.originalPrice)) *
              100
          )
        )
      : 0;

  async function handleRegisterVendor() {
    if (!walletAddress) {
      setError("Connect your wallet first (go to Home tab).");
      return;
    }
    if (!MiniKit.isInstalled()) {
      setError("Open inside World App to register as a vendor.");
      return;
    }
    if (HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
      setError("Contract not deployed yet. Demo registration available at launch.");
      return;
    }
    setRegisteringVendor(true);
    setError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const miniKitAny = MiniKit as any;
      const result = await miniKitAny.commandsAsync.sendTransaction({
        transaction: [
          {
            address: HUDDL_CONTRACT_ADDRESS,
            abi: HUDDL_ABI,
            functionName: "registerVendor",
            args: [],
          },
        ],
      }) as { finalPayload: { status: string } };
      if (result.finalPayload.status === "error") {
        throw new Error("Transaction failed or was cancelled.");
      }
      setVendorRegistered(true);
      setStep(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Registration failed");
    } finally {
      setRegisteringVendor(false);
    }
  }

  async function handleSubmitDeal() {
    if (!walletAddress) {
      setError("Connect your wallet first.");
      return;
    }
    if (!MiniKit.isInstalled()) {
      setError("Open inside World App.");
      return;
    }
    if (HUDDL_CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
      setError("Contract not deployed yet. Deal creation available at launch on Worldchain Sepolia.");
      return;
    }
    if (!form.itemName || !form.pricePerSeat || !form.minSeats || !form.maxSeats) {
      setError("Please fill all required fields.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const priceWei = parseUnits(form.pricePerSeat, 6);
      const durationSecs = BigInt(form.duration * 3600);
      const metaUri = JSON.stringify({
        title: form.itemName,
        description: form.description,
        image: form.imageUrl,
        originalPrice: form.originalPrice,
      });

      const nonce = generateNonce();
      const deadline = getDeadline(1800);

      const permit = buildPermit2TypedData(
        {
          permitted: { token: USDC_ADDRESS, amount: priceWei },
          spender: HUDDL_CONTRACT_ADDRESS,
          nonce,
          deadline,
        },
        4801
      );

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const miniKitAny2 = MiniKit as any;
      const result = await miniKitAny2.commandsAsync.sendTransaction({
        transaction: [
          {
            address: HUDDL_CONTRACT_ADDRESS,
            abi: HUDDL_ABI,
            functionName: "createDeal",
            args: [
              USDC_ADDRESS,
              priceWei,
              BigInt(form.minSeats),
              BigInt(form.maxSeats),
              durationSecs,
              metaUri,
            ],
          },
        ],
        permit2: [permit],
      }) as { finalPayload: { status: string } };

      if (result.finalPayload.status === "error") {
        throw new Error("Transaction failed or was cancelled.");
      }
      setSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create deal");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <main className="min-h-screen pb-24 flex flex-col items-center justify-center px-4">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-16 h-16 rounded-full bg-lime/10 border border-lime/30 flex items-center justify-center mx-auto">
            <Eye size={28} className="text-lime" />
          </div>
          <h2 className="font-display text-3xl font-bold">Deal live!</h2>
          <p className="text-warm-400 text-sm leading-relaxed">
            Your deal is on-chain and visible to all verified humans on Huddl. Share it to fill faster.
          </p>
          <button
            onClick={() => { setSuccess(false); setForm(EMPTY_FORM); setStep(1); router.push("/"); }}
            className="btn-lime w-full py-4 text-base"
          >
            View deals feed
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-24">
      <header className="sticky top-0 z-40 bg-[#0a1628]/95 backdrop-blur-md border-b border-white/5">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => (step === 2 ? setStep(1) : router.back())}>
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1">
            <h1 className="font-display text-lg font-bold">
              {step === 1 ? "Vendor Registration" : "Create a Deal"}
            </h1>
          </div>
          <div className="flex gap-1.5">
            {([1, 2] as Step[]).map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all ${
                  s === step ? "w-6 bg-lime" : s < step ? "w-3 bg-lime/40" : "w-3 bg-white/10"
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      <div className="max-w-md mx-auto px-4 pt-5 space-y-5">
        {step === 1 && (
          <Step1
            onRegister={handleRegisterVendor}
            registering={registeringVendor}
            registered={vendorRegistered}
            onNext={() => setStep(2)}
            error={error}
          />
        )}

        {step === 2 && (
          <Step2
            form={form}
            setForm={setForm}
            savings={savings}
            onSubmit={handleSubmitDeal}
            submitting={submitting}
            error={error}
          />
        )}
      </div>

      <BottomNav />
    </main>
  );
}

function Step1({
  onRegister,
  registering,
  registered,
  onNext,
  error,
}: {
  onRegister: () => void;
  registering: boolean;
  registered: boolean;
  onNext: () => void;
  error: string | null;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold mb-1">Become a vendor</h2>
        <p className="text-warm-400 text-sm">
          One-time on-chain registration. Lets you list deals on Huddl.
        </p>
      </div>

      <div className="card-dark rounded-2xl p-5 space-y-4">
        <VendorBenefit text="List unlimited deals on Huddl" />
        <VendorBenefit text="USDC paid directly to your wallet on execution" />
        <VendorBenefit text="Broadcast via XMTP to World Chat groups" />
        <VendorBenefit text="Analytics: fill rate, conversion, revenue" />
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {registered ? (
        <button onClick={onNext} className="btn-lime w-full py-4 text-base">
          Continue to create deal
        </button>
      ) : (
        <button
          onClick={onRegister}
          disabled={registering}
          className="btn-lime w-full py-4 text-base"
        >
          {registering ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-navy border-t-transparent rounded-full animate-spin" />
              Registering on-chain…
            </span>
          ) : (
            "Register as Vendor"
          )}
        </button>
      )}

      {!registered && (
        <button
          onClick={onNext}
          className="w-full text-center text-warm-400 text-sm underline underline-offset-4"
        >
          Already registered — skip to create deal
        </button>
      )}
    </div>
  );
}

function VendorBenefit({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-5 h-5 rounded-full bg-lime/15 flex items-center justify-center shrink-0">
        <div className="w-2 h-2 rounded-full bg-lime" />
      </div>
      <p className="text-sm">{text}</p>
    </div>
  );
}

function Step2({
  form,
  setForm,
  savings,
  onSubmit,
  submitting,
  error,
}: {
  form: FormState;
  setForm: (f: FormState) => void;
  savings: number;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
}) {
  function set<K extends keyof FormState>(key: K, val: FormState[K]) {
    setForm({ ...form, [key]: val });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <Field label="Item name *" required>
          <input
            type="text"
            placeholder="e.g. Amazon $25 Gift Card"
            value={form.itemName}
            onChange={(e) => set("itemName", e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-lime/50 placeholder:text-warm-600"
          />
        </Field>

        <Field label="Image URL">
          <input
            type="url"
            placeholder="https://…"
            value={form.imageUrl}
            onChange={(e) => set("imageUrl", e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-lime/50 placeholder:text-warm-600"
          />
        </Field>

        <Field label="Description">
          <textarea
            rows={3}
            placeholder="Describe what buyers get…"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-lime/50 placeholder:text-warm-600 resize-none"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Group price / seat (USDC) *" required>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-warm-400 text-sm">$</span>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="4.00"
                value={form.pricePerSeat}
                onChange={(e) => set("pricePerSeat", e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-7 pr-4 py-3 text-sm outline-none focus:border-lime/50 placeholder:text-warm-600"
              />
            </div>
          </Field>
          <Field label="Original retail price">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-warm-400 text-sm">$</span>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="10.00"
                value={form.originalPrice}
                onChange={(e) => set("originalPrice", e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-7 pr-4 py-3 text-sm outline-none focus:border-lime/50 placeholder:text-warm-600"
              />
            </div>
          </Field>
        </div>

        {savings > 0 && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-lime/10 border border-lime/20">
            <span className="text-lime text-sm font-bold">{savings}% savings</span>
            <span className="text-warm-400 text-xs">— buyers save ${(parseFloat(form.originalPrice || "0") - parseFloat(form.pricePerSeat || "0")).toFixed(2)} per seat</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Min seats *" required>
            <input
              type="number"
              min="2"
              max="20"
              value={form.minSeats}
              onChange={(e) => set("minSeats", e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-lime/50"
            />
          </Field>
          <Field label="Max seats *" required>
            <input
              type="number"
              min="2"
              max="50"
              value={form.maxSeats}
              onChange={(e) => set("maxSeats", e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-lime/50"
            />
          </Field>
        </div>

        <Field label="Deal duration">
          <div className="flex gap-2 flex-wrap">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => set("duration", opt.value)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  form.duration === opt.value
                    ? "bg-lime text-navy"
                    : "bg-white/5 text-warm-400 border border-white/10"
                }`}
              >
                <Clock size={11} />
                {opt.label}
              </button>
            ))}
          </div>
        </Field>
      </div>

      {form.itemName && (
        <DealPreview form={form} savings={savings} />
      )}

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      <button
        onClick={onSubmit}
        disabled={submitting || !form.itemName || !form.pricePerSeat}
        className="btn-lime w-full py-4 text-base"
      >
        {submitting ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-navy border-t-transparent rounded-full animate-spin" />
            Creating deal on-chain…
          </span>
        ) : (
          "Create Deal"
        )}
      </button>
    </div>
  );
}

function Field({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-warm-400 uppercase tracking-wide">
        {label}
        {required && <span className="text-lime ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

function DealPreview({ form, savings }: { form: FormState; savings: number }) {
  return (
    <div className="card-dark rounded-2xl overflow-hidden border border-lime/20">
      <div className="p-3 border-b border-white/5 flex items-center gap-2">
        <Eye size={13} className="text-lime" />
        <span className="text-xs font-bold text-lime uppercase tracking-wide">Deal preview</span>
      </div>
      <div className="p-4 space-y-3">
        <div className="flex justify-between items-start">
          <div>
            {savings > 0 && <span className="savings-badge mb-1 inline-block">Save {savings}%</span>}
            <p className="font-display font-bold text-base">{form.itemName}</p>
            {form.description && (
              <p className="text-warm-400 text-xs mt-0.5 line-clamp-2">{form.description}</p>
            )}
          </div>
          <div className="text-right ml-3 shrink-0">
            {form.originalPrice && (
              <p className="price-original">${form.originalPrice}</p>
            )}
            {form.pricePerSeat && (
              <p className="price-group">${form.pricePerSeat}</p>
            )}
          </div>
        </div>
        <div>
          <div className="progress-track h-2">
            <div className="progress-fill h-2" style={{ width: "0%" }} />
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-[10px] text-warm-600">0/{form.maxSeats} joined</span>
            <span className="text-[10px] text-warm-400">{form.duration}h deal</span>
          </div>
        </div>
      </div>
    </div>
  );
}
