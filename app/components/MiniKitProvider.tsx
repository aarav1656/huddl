"use client";

import { MiniKit } from "@worldcoin/minikit-js";
import { useEffect } from "react";

export function MiniKitProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const appId = process.env.NEXT_PUBLIC_WORLD_APP_ID;
    if (!appId) {
      console.warn("NEXT_PUBLIC_WORLD_APP_ID is not set. MiniKit will not initialize.");
      return;
    }
    MiniKit.install(appId);
  }, []);

  return <>{children}</>;
}
