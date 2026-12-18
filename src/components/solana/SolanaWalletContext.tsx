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
