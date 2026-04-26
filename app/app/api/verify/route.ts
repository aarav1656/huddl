import { type NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const appId = process.env.NEXT_PUBLIC_WORLD_APP_ID;
  const apiKey = process.env.WORLD_DEV_PORTAL_API_KEY;

  if (!appId) {
    return NextResponse.json({ error: "App ID not configured" }, { status: 500 });
  }

  let body: {
    merkle_root: string;
    nullifier_hash: string;
    proof: string;
    verification_level: string;
    action: string;
    signal?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const action = body.action ?? process.env.NEXT_PUBLIC_WORLD_ACTION ?? "join-rosca";

  const verifyUrl = `https://developer.worldcoin.org/api/v2/verify/${appId}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const verifyRes = await fetch(verifyUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      nullifier_hash: body.nullifier_hash,
      merkle_root: body.merkle_root,
      proof: body.proof,
      verification_level: body.verification_level,
      action,
      signal: body.signal ?? "",
    }),
  });

  const data = await verifyRes.json();

  if (!verifyRes.ok) {
    return NextResponse.json(
      { error: data.detail ?? "Verification failed" },
      { status: verifyRes.status }
    );
  }

  return NextResponse.json({ success: true, nullifier_hash: body.nullifier_hash });
}
