"use client";

import { type Client, type Group, type DecodedMessage } from "@xmtp/browser-sdk";

export async function getOrCreateCircleGroup(
  client: Client,
  circleId: string,
  inboxIds: string[]
): Promise<string> {
  await client.conversations.sync();
  const groups = await client.conversations.listGroups();

  for (const group of groups) {
    if (group.name === `ROSCA Circle ${circleId}`) {
      return group.id;
    }
  }

  const group = await client.conversations.createGroup(inboxIds, {
    groupName: `ROSCA Circle ${circleId}`,
    groupDescription: `ROSCA savings circle #${circleId}. Save together, win together.`,
  });
  return group.id;
}

export async function sendCircleMessage(
  client: Client,
  groupId: string,
  message: string
): Promise<void> {
  const groups = await client.conversations.listGroups();
  const group = groups.find((g: Group) => g.id === groupId);
  if (!group) {
    throw new Error(`Group ${groupId} not found`);
  }
  await group.sendText(message);
}

export async function getCircleMessages(
  client: Client,
  groupId: string
): Promise<{ sender: string; content: string; sentAt: Date }[]> {
  const groups = await client.conversations.listGroups();
  const group = groups.find((g: Group) => g.id === groupId);
  if (!group) {
    return [];
  }
  const messages = await group.messages();
  return messages.map((m: DecodedMessage) => ({
    sender: m.senderInboxId,
    content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
    sentAt: new Date(Number(m.sentAtNs) / 1_000_000),
  }));
}
