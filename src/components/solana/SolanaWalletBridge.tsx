"use client";

import { useCallback, useEffect, useMemo } from "react";
import type { WalletError, WalletName } from "@solana/wallet-adapter-base";
import {
  ConnectionProvider,
  WalletProvider,
  useWallet,
} from "@solana/wallet-adapter-react";

import { solanaDevnetNetwork } from "@/config/solana";
import {
  initialSolanaWalletState,
  useSetSolanaWalletState,
} from "@/components/solana/SolanaWalletContext";

/**
 * Syncs wallet-adapter state into the app-level Solana context.
 *
 * This component lives inside ConnectionProvider/WalletProvider but renders
 * nothing; the dashboard card reads the context instead of useWallet, so the
 * adapter providers never have to wrap (and remount) the whole app.
 */
function SolanaWalletSync() {
  const setState = useSetSolanaWalletState();
  const {
    wallets,
    wallet,
    publicKey,
    connected,
    connecting,
    disconnecting,
    select,
    connect,
    disconnect,
  } = useWallet();

  const walletOptions = useMemo(
    () =>
      wallets.map((entry) => ({
        name: entry.adapter.name,
        icon: entry.adapter.icon,
        readyState: entry.readyState,
      })),
    [wallets]
  );

  useEffect(() => {
    setState((previous) => ({
      available: true,
      wallets: walletOptions,
      selectedWalletName: wallet?.adapter.name ?? null,
      address: publicKey?.toBase58() ?? null,
      connected,
      connecting,
      disconnecting,
      // A successful connection clears any earlier adapter error; otherwise
      // keep the last error visible until the next attempt resolves it.
      error: connected ? null : previous.error,
      select: (walletName: string) => select(walletName as WalletName),
      connect,
      disconnect,
    }));
  }, [
    walletOptions,
    wallet,
    publicKey,
    connected,
    connecting,
    disconnecting,
    select,
    connect,
    disconnect,
    setState,
  ]);

  // Leaving the dashboard unmounts the bridge; don't leave a stale
  // "connected" state behind for the next mount to flash.
  useEffect(
    () => () => {
      setState(initialSolanaWalletState);
    },
    [setState]
  );

  return null;
}

/**
 * Lazy-loaded from src/app/providers.tsx (dashboard route only).
 *
 * The empty wallets array is intentional: wallet-adapter's WalletProvider
 * auto-detects Wallet Standard wallets (Phantom, Solflare, Backpack, …)
 * without bundling per-wallet adapter packages.
 */
export default function SolanaWalletBridge() {
  const setState = useSetSolanaWalletState();
  const endpoint = solanaDevnetNetwork.rpcUrls.default.http[0];
  const wallets = useMemo(() => [], []);

  const onError = useCallback(
    (error: WalletError) => {
      setState((previous) => ({ ...previous, error: error.message }));
    },
    [setState]
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect onError={onError}>
        <SolanaWalletSync />
      </WalletProvider>
    </ConnectionProvider>
  );
}
