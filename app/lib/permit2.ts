import { type Address } from "viem";
import { PERMIT2_ADDRESS } from "./contract";

export interface PermitTransferFrom {
  permitted: {
    token: Address;
    amount: bigint;
  };
  spender: Address;
  nonce: bigint;
  deadline: bigint;
}

export interface Permit2TypedData {
  domain: {
    name: string;
    chainId: number;
    verifyingContract: Address;
  };
  types: Record<string, { name: string; type: string }[]>;
  primaryType: string;
  message: {
    permitted: { token: Address; amount: string };
    spender: Address;
    nonce: string;
    deadline: string;
  };
}

export function buildPermit2TypedData(
  params: PermitTransferFrom,
  chainId: number
): Permit2TypedData {
  return {
    domain: {
      name: "Permit2",
      chainId,
      verifyingContract: PERMIT2_ADDRESS,
    },
    types: {
      PermitTransferFrom: [
        { name: "permitted", type: "TokenPermissions" },
        { name: "spender", type: "address" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
      TokenPermissions: [
        { name: "token", type: "address" },
        { name: "amount", type: "uint256" },
      ],
    },
    primaryType: "PermitTransferFrom",
    message: {
      permitted: {
        token: params.permitted.token,
        amount: params.permitted.amount.toString(),
      },
      spender: params.spender,
      nonce: params.nonce.toString(),
      deadline: params.deadline.toString(),
    },
  };
}

export function generateNonce(): bigint {
  const rand = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));
  return rand;
}

export function getDeadline(secondsFromNow = 1800): bigint {
  return BigInt(Math.floor(Date.now() / 1000) + secondsFromNow);
}
