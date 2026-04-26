"use client";

import { Client, IdentifierKind, type Signer, type Identifier } from "@xmtp/browser-sdk";
import { MiniKit } from "@worldcoin/minikit-js";

let _client: Client | null = null;

async function buildSigner(walletAddress: string): Promise<Signer> {
  return {
    type: "EOA",
    getIdentifier: (): Identifier => ({
      identifier: walletAddress,
      identifierKind: IdentifierKind.Ethereum,
    }),
    signMessage: async (message: string) => {
      const res = await MiniKit.signMessage({ message });
      const data = res.data as { signature?: string };
      const sig = data?.signature;
      if (!sig) throw new Error("XMTP signature rejected");
      const hex = sig.startsWith("0x") ? sig.slice(2) : sig;
      const bytes = new Uint8Array(hex.length / 2);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      return bytes;
    },
  };
}

export async function initXmtpClient(walletAddress: string): Promise<Client> {
  if (_client) return _client;
  const signer = await buildSigner(walletAddress);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  _client = await Client.create(signer, { env: "production" } as any);
  return _client;
}

export async function createGroupForCircle(
  walletAddress: string,
  circleId: string,
  circleName?: string
): Promise<string> {
  const c = await initXmtpClient(walletAddress);
  const label = circleName ? `Pottr · ${circleName}` : `Pottr Circle #${circleId.slice(0, 6)}`;
  const group = await c.conversations.createGroup([], {
    groupName: label,
    groupDescription: `ROSCA savings circle ${circleId}. Save together.`,
  });
  await group.sendText(`👋 Welcome to ${label}. Members will join here as the circle fills.`);
  return group.id;
}

export async function addMembersByAddress(
  walletAddress: string,
  groupId: string,
  addresses: string[]
): Promise<number> {
  if (addresses.length === 0) return 0;
  const c = await initXmtpClient(walletAddress);
  await c.conversations.sync();
  const groups = await c.conversations.listGroups();
  const group = groups.find((g) => g.id === groupId);
  if (!group) throw new Error(`group ${groupId} not found`);

  const identifiers: Identifier[] = addresses.map((a) => ({
    identifier: a,
    identifierKind: IdentifierKind.Ethereum,
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reachable = await (Client as any).canMessage(identifiers, "production");
  const valid = identifiers.filter((id) => reachable.get(id.identifier.toLowerCase()));
  if (valid.length === 0) return 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const groupAny = group as any;
  if (typeof groupAny.addMembersByIdentifier === "function") {
    await groupAny.addMembersByIdentifier(valid);
  } else if (typeof groupAny.addMembers === "function") {
    await groupAny.addMembers(valid.map((i) => i.identifier));
  }
  return valid.length;
}

export async function sendToCircleGroup(
  walletAddress: string,
  groupId: string,
  text: string
): Promise<void> {
  const c = await initXmtpClient(walletAddress);
  const groups = await c.conversations.listGroups();
  const group = groups.find((g) => g.id === groupId);
  if (!group) throw new Error(`group ${groupId} not found`);
  await group.sendText(text);
}
