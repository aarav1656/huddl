"use client";

import Link from "next/link";
import { Users, Clock } from "lucide-react";
import { CountdownTimer } from "./CountdownTimer";
import type { MockDeal } from "@/lib/mock-vendors";
import { savingsPercent } from "@/lib/mock-vendors";

interface DealCardProps {
  deal: MockDeal;
  featured?: boolean;
}

export function DealCard({ deal, featured = false }: DealCardProps) {
  const fillPct = Math.round((deal.seatsFilled / deal.maxSeats) * 100);
  const seatsLeft = deal.maxSeats - deal.seatsFilled;
  const savings = savingsPercent(deal.originalPrice, deal.groupPrice);
  const isUrgent = deal.deadlineTs - Date.now() < 2 * 3600 * 1000;

  if (featured) {
    return (
      <Link href={`/deal/${deal.id}`} className="block">
        <div className="card-dark rounded-2xl overflow-hidden slide-up">
          <div className="relative h-48 overflow-hidden">
            <img
              src={deal.image}
              alt={deal.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0a1628] via-transparent to-transparent" />
            <div className="absolute top-3 left-3 flex gap-2">
              <span className="savings-badge">Save {savings}%</span>
              {isUrgent && <span className="urgency-badge">Ending soon</span>}
            </div>
            <div className="absolute top-3 right-3">
              <span className="text-xs font-medium px-2 py-1 rounded-full bg-black/40 text-white/80">
                {deal.category}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-warm-400 font-medium mb-0.5">{deal.vendorName}</p>
                <h3 className="font-display text-xl font-bold leading-tight">{deal.title}</h3>
              </div>
              <div className="text-right shrink-0">
                <p className="price-original">${deal.originalPrice}</p>
                <p className="price-group">${deal.groupPrice}</p>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <div className="flex items-center gap-1.5 text-xs text-warm-400">
                  <Users size={12} />
                  <span>{deal.seatsFilled}/{deal.maxSeats} humans joined</span>
                </div>
                <span className="text-xs font-bold text-lime">{seatsLeft} seats left</span>
              </div>
              <div className="progress-track h-2">
                <div className="progress-fill h-2" style={{ width: `${fillPct}%` }} />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5 text-xs text-warm-400">
                <Clock size={12} />
                <CountdownTimer deadlineTs={deal.deadlineTs} compact />
              </div>
              <span className="text-xs font-bold text-lime">
                Save ${(deal.originalPrice - deal.groupPrice).toFixed(0)} →
              </span>
            </div>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link href={`/deal/${deal.id}`} className="block">
      <div className="card-dark rounded-xl p-3.5 flex gap-3 hover:border-white/20 transition-colors">
        <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-navy-light">
          <img src={deal.image} alt={deal.title} className="w-full h-full object-cover" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-1">
            <div className="min-w-0">
              <p className="text-[10px] text-warm-400 uppercase tracking-wide mb-0.5">{deal.category}</p>
              <h3 className="font-display font-bold text-sm leading-tight truncate">{deal.title}</h3>
            </div>
            <div className="text-right shrink-0 ml-2">
              <p className="text-warm-400 line-through text-xs">${deal.originalPrice}</p>
              <p className="text-lime font-extrabold text-base leading-tight">${deal.groupPrice}</p>
            </div>
          </div>

          <div className="mt-2">
            <div className="progress-track h-1.5">
              <div className="progress-fill h-1.5" style={{ width: `${fillPct}%` }} />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-[10px] text-warm-400">{deal.seatsFilled}/{deal.maxSeats} joined</span>
              <CountdownTimer deadlineTs={deal.deadlineTs} compact />
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
