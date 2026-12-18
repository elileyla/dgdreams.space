"use client";

import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

/**
 * The tiny, statically-imported half of the Solana wallet layer.
 *
 * The actual wallet-adapter providers are lazy-loaded on the dashboard (see
 * SolanaWalletBridge) and sync their state into this context. Keeping this
 * shell free of @solana imports means the landing bundle and SSR never pay
 * for the adapter, and mounting the bridge as a sibling — rather than as a
 * wrapper around the app — means children never remount when it loads.
 */
export interface SolanaWalletOption {
  name: string;
  icon: string;
  readyState: string;
}

/**
 * The connected wallet's on-chain streak, as plain data.
 *
 * Parsed by the lazy bridge (which owns the @solana imports) so this shell
 * stays free of them. `todayMask` is already adjusted for the current UTC
 * day: bit 0 check-in, bit 1 GM, bit 2 GN; a stale stored mask from an
 * earlier day reads as 0. `streakDays` is likewise the effective streak —
 * 0 when the last mission day is older than yesterday (UTC).
 */
export interface SolanaStreakSnapshot {
  /** False when the streak PDA doesn't exist yet (no mission ever sent). */
  accountExists: boolean;
  streakDays: number;
  totalPoints: number;
  todayMask: number;
}

export interface SolanaWalletState {
  /** False until the lazy wallet-adapter bridge has mounted and synced. */
  available: boolean;
  wallets: SolanaWalletOption[];
  selectedWalletName: string | null;
  address: string | null;
  connected: boolean;
  connecting: boolean;
  disconnecting: boolean;
  error: string | null;
  select: (walletName: string) => void;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  /**
   * Reads the connected wallet's streak PDA. Null until the bridge mounts;
   * resolves null when no wallet is connected. Rejects on RPC errors.
   */
  fetchStreak: (() => Promise<SolanaStreakSnapshot | null>) | null;
  /**
   * Sends the given missions (instruction indexes 0 check-in, 1 GM, 2 GN)
   * in ONE transaction, waits for confirmation, and resolves with the
   * transaction signature. Null until the bridge mounts. Rejects with an
   * honest, display-ready message on wallet rejection or on-chain failure.
   */
  runMissions: ((missionIndexes: number[]) => Promise<string>) | null;
}

export const initialSolanaWalletState: SolanaWalletState = {
  available: false,
  wallets: [],
  selectedWalletName: null,
  address: null,
  connected: false,
  connecting: false,
  disconnecting: false,
  error: null,
  select: () => {},
  connect: async () => {},
  disconnect: async () => {},
  fetchStreak: null,
  runMissions: null,
};

interface SolanaWalletContextValue {
  state: SolanaWalletState;
  setState: Dispatch<SetStateAction<SolanaWalletState>>;
}

const SolanaWalletContext = createContext<SolanaWalletContextValue | null>(null);

export function SolanaWalletStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SolanaWalletState>(initialSolanaWalletState);

  return (
    <SolanaWalletContext.Provider value={{ state, setState }}>
      {children}
    </SolanaWalletContext.Provider>
  );
}

export function useSolanaWalletState(): SolanaWalletState {
  return useContext(SolanaWalletContext)?.state ?? initialSolanaWalletState;
}

export function useSetSolanaWalletState(): Dispatch<
  SetStateAction<SolanaWalletState>
> {
  const context = useContext(SolanaWalletContext);
  if (!context) {
    throw new Error(
      "useSetSolanaWalletState must be used within SolanaWalletStateProvider"
    );
  }
  return context.setState;
}
