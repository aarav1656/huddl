# Huddl

Buy together. Pay less. Group-buy for verified humans on World App.

Pinduoduo-style bulk purchasing where every member is provably a unique human via World ID. Vendors list deals (phone top-ups, eSIMs, gift cards). Users join with USDC via Permit2. When the group fills, the vendor gets paid (minus 5% platform fee). If it doesn't fill by the deadline, everyone gets refunded.

## Why it works on World

- **Sybil moat**: bulk-buy gets abused on Web2 (1 person, 10 fake accounts). World ID kills that.
- **17M verified humans**, mobile-first, mostly emerging markets — exact target user for group-buy.
- **Permit2 + USDC** = single-tap join, gasless approval.
- **World Chat (XMTP)** = invite friends + auto-broadcast on fill.

## Stack

| Layer | Tech |
|---|---|
| Contracts | Solidity 0.8.24, Foundry, Permit2 SignatureTransfer, OZ ReentrancyGuard |
| Chain | World Chain Sepolia (4801) |
| Frontend | Next.js 16, MiniKit, IDKit, viem, Tailwind v4, lucide-react |
| Messaging | XMTP browser-sdk |

## Layout

```
contracts/   Foundry project. Huddl.sol + MockUSDC.sol + 23 tests
app/         Next.js Mini App: home, deal/[id], create, my-deals, profile
```

## Run locally

```bash
# contracts
cd contracts && forge test
forge script script/Deploy.s.sol --rpc-url <rpc> --broadcast --private-key $PRIVATE_KEY

# app
cd ../app && npm install
cp .env.example .env.local  # fill in
npm run dev
```

## Tests

```bash
cd contracts && forge test
# 23/23 pass: vendor reg, deal lifecycle, sybil block, refund, fee math, fee cap
```

## Hackathon

Built for World Build 3 (April 2026). Track: $5K XMTP + main prize.
