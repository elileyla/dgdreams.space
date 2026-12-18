"use client";

/**
 * Solana wallet bridge — the ONLY entry point to the Solana stack.
 *
 * The dashboard loads this component via next/dynamic (ssr: false) the
 * first time the Non-EVM tab is opened, so @solana/web3.js and the wallet
 * adapter are never downloaded, parsed, or executed for Today-tab visits.
 * That unconditional load is what froze a weak machine in the devnet
 * slice; do not import this file (or anything under components/solana/)
 * from code the Today tab renders.
 *
 * Empty wallets array: Phantom / Solflare / Backpack are auto-detected
 * through the Wallet Standard. No adapter CSS — the connect UI is ours.
 */

import { useMemo, type ReactNode } from "react";
import { WalletProvider } from "@solana/wallet-adapter-react";
import type { WalletError } from "@solana/wallet-adapter-base";

import SolanaNetworkCard from "@/components/ritual/SolanaNetworkCard";

export default function SolanaWalletBridge({
  children,
}: {
  children?: ReactNode;
}) {
  const wallets = useMemo(() => [], []);

  return (
    <WalletProvider
      wallets={wallets}
      autoConnect
      onError={(err: WalletError) => {
        // Connect/send errors are surfaced in the card UI; this is only
        // for adapter-level noise (e.g. autoConnect with no wallet).
        console.warn("[solana wallet]", err.message);
      }}
    >
      {children ?? <SolanaNetworkCard />}
    </WalletProvider>
  );
}
