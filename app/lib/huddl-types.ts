export interface Deal {
  id: string;
  vendorAddress: string;
  vendorName: string;
  vendorLogo: string;
  title: string;
  description: string;
  image: string;
  originalPrice: number;
  groupPrice: number;
  minSeats: number;
  maxSeats: number;
  seatsFilled: number;
  deadlineTs: number;
  status: "open" | "executed" | "refunded";
  category: string;
  members?: string[];
}

export interface CreateDealPayload {
  title: string;
  description: string;
  imageUrl: string;
  pricePerSeat: number;
  originalPrice: number;
  minSeats: number;
  maxSeats: number;
  durationHours: number;
  vendorAddress: string;
}

export interface WalletState {
  address: string | null;
  username: string | null;
  isVerified: boolean;
}
