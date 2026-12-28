"use client";

/**
 * TON wallet bridge — the ONLY entry point to the TON stack.
 *
 * Loaded by next/dynamic (ssr: false) on first Non-EVM tab open, so
 * @tonconnect/ui-react and @ton/core never enter the Today-tab bundle.
 */
import type { ReactNode } from "react";
import { TonConnectUIProvider, THEME } from "@tonconnect/ui-react";

import { TON_MANIFEST_URL } from "@/config/ton";
import TonNetworkCard from "@/components/ritual/TonNetworkCard";

export default function TonWalletBridge({
  children,
}: {
  children?: ReactNode;
}) {
  return (
    <TonConnectUIProvider manifestUrl={TON_MANIFEST_URL} uiPreferences={{ theme: THEME.DARK }}>
      {children ?? <TonNetworkCard />}
    </TonConnectUIProvider>
  );
}
