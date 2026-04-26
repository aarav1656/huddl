# RoscaCircle Contracts

A Rotating Savings and Credit Association (ROSCA/susu/tanda/chama) protocol built on World Chain with WorldID sybil protection.

## How it works

1. A creator opens a Circle, specifying the ERC-20 token (e.g. USDC), contribution amount per member per round, member cap, round duration in days, and a WorldID group hash.
2. Members join using a WorldID nullifier hash. The frontend verifies the zero-knowledge proof off-chain before calling `joinCircle`. On-chain, only the nullifier is stored to prevent the same human joining twice.
3. Once the circle is full, the creator calls `start`, which randomises the payout order using `prevrandao + blockhash` Fisher-Yates.
4. Each round, every member deposits their contribution via Permit2 (ERC-2612 style signature-based transfer, no separate `approve` tx needed).
5. Once all members have deposited for a round, anyone can call `claim` to release the full pot to that round's recipient.
6. After `memberCap` rounds, every member has received the pot exactly once.

## Contract

`src/RoscaCircle.sol`

Key functions:

| Function | Description |
|---|---|
| `createCircle(token, contribution, memberCap, roundDurationDays, worldIdGroupHash)` | Deploy a new ROSCA circle |
| `joinCircle(circleId, nullifierHash, proof[8])` | Join with WorldID nullifier |
| `start(circleId)` | Start when full; shuffles payout order |
| `deposit(circleId, permit, signature)` | Contribute via Permit2 |
| `claim(circleId, round)` | Release pot once all deposited |
| `currentRound(circleId)` | Time-derived current round index |
| `getMembers(circleId)` | Return member list |
| `getPayoutOrder(circleId)` | Return shuffled payout order |

## Dependencies

- OpenZeppelin: SafeERC20, ReentrancyGuard
- Uniswap Permit2 (canonical address `0x000000000022D473030F116dDEE9F6B43aC78BA3`)
- forge-std (tests only)

## Build and Test

```bash
export PATH=/Users/kamal/.foundry/bin:$PATH

# Build
forge build

# Run tests (all 9 should pass)
forge test -vv

# Contract sizes
forge build --sizes
```

## Deploy to World Sepolia

Chain ID: 4801
RPC: `https://worldchain-sepolia.g.alchemy.com/public`

```bash
export PRIVATE_KEY=<your-deployer-key>

forge script script/Deploy.s.sol \
  --rpc-url https://worldchain-sepolia.g.alchemy.com/public \
  --chain-id 4801 \
  --broadcast \
  --verify
```

The deploy script automatically uses the canonical Permit2 address `0x000000000022D473030F116dDEE9F6B43aC78BA3`.

## Deployed Addresses

| Network | Address |
|---|---|
| World Sepolia (4801) | TBD after deployment |
| World Mainnet (480) | TBD after deployment |

## Security Notes

- WorldID proof verification is intentionally off-chain. The frontend must verify the ZK proof before calling `joinCircle`. On-chain, only the nullifier is recorded to prevent replay.
- Payout order randomness uses `block.prevrandao` (post-Merge RANDAO). This is sufficient for fairness in a cooperative savings context, though it is miner-influenceable in adversarial settings. A VRF can be added if needed.
- Contract size: 5,426 bytes (well under the 24,576 byte limit).
