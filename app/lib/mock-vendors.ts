export interface VendorMeta {
  address: string;
  name: string;
  logo: string;
  tagline: string;
  backing: string;
  category: "airtime" | "esim" | "giftcard" | "subscription" | "gaming";
}

export interface MockDeal {
  id: string;
  vendorAddress: string;
  title: string;
  description: string;
  image: string;
  originalPrice: number;
  groupPrice: number;
  minSeats: number;
  maxSeats: number;
  seatsFilled: number;
  durationHours: number;
  deadlineTs: number; // unix ms
  status: "open" | "executed" | "refunded";
  category: string;
  vendorName: string;
  vendorLogo: string;
}

export const MOCK_VENDORS: Record<string, VendorMeta> = {
  "0xairtime0000000000000000000000000000000001": {
    address: "0xairtime0000000000000000000000000000000001",
    name: "AirTime+",
    logo: "https://cdn.jsdelivr.net/gh/Reloadly/reloadly-ui@main/packages/core/src/assets/reloadly-logo.svg",
    tagline: "$10 phone credit, any carrier",
    backing: "Reloadly",
    category: "airtime",
  },
  "0xglobe0esim000000000000000000000000000002": {
    address: "0xglobe0esim000000000000000000000000000002",
    name: "Globe eSIM",
    logo: "https://images.ctfassets.net/uiqf1guhb56c/5O3nD0R3BGE6q3cBn5Nq6e/5e0c5c5e5e5e5e5e5e5e5e5e/airalo-logo.svg",
    tagline: "5GB eSIM, 30 countries",
    backing: "Airalo",
    category: "esim",
  },
  "0xamazon0gc000000000000000000000000000003": {
    address: "0xamazon0gc000000000000000000000000000003",
    name: "Amazon $25 GC",
    logo: "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg",
    tagline: "Amazon gift card $25 — instant delivery",
    backing: "Bitrefill",
    category: "giftcard",
  },
  "0xspotify0000000000000000000000000000004": {
    address: "0xspotify0000000000000000000000000000004",
    name: "Spotify 1mo",
    logo: "https://upload.wikimedia.org/wikipedia/commons/1/19/Spotify_logo_without_text.svg",
    tagline: "Spotify Premium, 1 month",
    backing: "Bitrefill",
    category: "subscription",
  },
  "0xsteam00000000000000000000000000000005": {
    address: "0xsteam00000000000000000000000000000005",
    name: "Steam $20",
    logo: "https://upload.wikimedia.org/wikipedia/commons/8/83/Steam_icon_logo.svg",
    tagline: "Steam $20 wallet code",
    backing: "Bitrefill",
    category: "gaming",
  },
};

const NOW = Date.now();
const H = 3600 * 1000;

export const MOCK_DEALS: MockDeal[] = [
  {
    id: "1",
    vendorAddress: "0xairtime0000000000000000000000000000000001",
    title: "$10 Phone Top-Up",
    description:
      "Top up any mobile carrier worldwide. Works with AT&T, T-Mobile, Verizon, and 800+ global operators. Credit applied within 30 minutes of deal execution.",
    image: "https://images.unsplash.com/photo-1512054502232-10a0a035d672?w=600&q=80",
    originalPrice: 10,
    groupPrice: 4,
    minSeats: 3,
    maxSeats: 5,
    seatsFilled: 3,
    durationHours: 24,
    deadlineTs: NOW + 18 * H,
    status: "open",
    category: "Airtime",
    vendorName: "AirTime+",
    vendorLogo: "https://cdn.icon-icons.com/icons2/2108/PNG/512/phone_icon_130936.png",
  },
  {
    id: "2",
    vendorAddress: "0xglobe0esim000000000000000000000000000002",
    title: "5GB Global eSIM",
    description:
      "Instant eSIM for 30+ countries. Compatible with all unlocked iPhones and Android devices. No physical SIM needed. Activate immediately on deal fill.",
    image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=80",
    originalPrice: 12,
    groupPrice: 3,
    minSeats: 4,
    maxSeats: 8,
    seatsFilled: 5,
    durationHours: 12,
    deadlineTs: NOW + 8 * H,
    status: "open",
    category: "eSIM",
    vendorName: "Globe eSIM",
    vendorLogo: "https://cdn.icon-icons.com/icons2/2108/PNG/512/globe_icon_130937.png",
  },
  {
    id: "3",
    vendorAddress: "0xamazon0gc000000000000000000000000000003",
    title: "Amazon $25 Gift Card",
    description:
      "Redeemable for millions of items on Amazon.com. No expiration. Code delivered to your wallet address after deal execution. Backed by Bitrefill.",
    image: "https://images.unsplash.com/photo-1523474253046-8cd2748b5fd2?w=600&q=80",
    originalPrice: 25,
    groupPrice: 18,
    minSeats: 2,
    maxSeats: 4,
    seatsFilled: 2,
    durationHours: 6,
    deadlineTs: NOW + 4.5 * H,
    status: "open",
    category: "Gift Card",
    vendorName: "Amazon $25 GC",
    vendorLogo: "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg",
  },
  {
    id: "4",
    vendorAddress: "0xspotify0000000000000000000000000000004",
    title: "Spotify Premium 1 Month",
    description:
      "Full Spotify Premium access for 30 days. Ad-free listening, offline downloads, high quality audio. Code redeemable for new and existing accounts.",
    image: "https://images.unsplash.com/photo-1611339555312-e607c8352fd7?w=600&q=80",
    originalPrice: 11,
    groupPrice: 5,
    minSeats: 3,
    maxSeats: 6,
    seatsFilled: 4,
    durationHours: 24,
    deadlineTs: NOW + 20 * H,
    status: "open",
    category: "Subscription",
    vendorName: "Spotify 1mo",
    vendorLogo: "https://upload.wikimedia.org/wikipedia/commons/1/19/Spotify_logo_without_text.svg",
  },
  {
    id: "5",
    vendorAddress: "0xsteam00000000000000000000000000000005",
    title: "Steam $20 Wallet Code",
    description:
      "Add $20 to your Steam wallet instantly. Buy any game, DLC, or in-game item. Works worldwide. Code delivered on-chain after deal fills and executes.",
    image: "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=600&q=80",
    originalPrice: 20,
    groupPrice: 14,
    minSeats: 3,
    maxSeats: 5,
    seatsFilled: 1,
    durationHours: 48,
    deadlineTs: NOW + 44 * H,
    status: "open",
    category: "Gaming",
    vendorName: "Steam $20",
    vendorLogo: "https://upload.wikimedia.org/wikipedia/commons/8/83/Steam_icon_logo.svg",
  },
];

export function getDealById(id: string): MockDeal | undefined {
  return MOCK_DEALS.find((d) => d.id === id);
}

export function savingsPercent(original: number, group: number): number {
  return Math.round(((original - group) / original) * 100);
}

export function formatTimeLeft(deadlineTs: number): string {
  const diff = deadlineTs - Date.now();
  if (diff <= 0) return "Expired";
  const h = Math.floor(diff / (1000 * 3600));
  const m = Math.floor((diff % (1000 * 3600)) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
