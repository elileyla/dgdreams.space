"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Loader2, Wallet } from "lucide-react";

import { BentoCard } from "@/components/ui/Bento";
import { NetworkMark } from "@/components/ritual/NetworkPicker";
import { solanaDevnetNetwork } from "@/config/solana";
import { useSolanaWalletState } from "@/components/solana/SolanaWalletContext";

function truncateAddress(address: string): string {
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-6)}`
    : address;
}

/**
 * Solana slice 1: wallet connection only.
 *
 * The card sits directly below the EVM Networks card so the dashboard order
 * (hero → networks → Run all six → badge/rank) is undisturbed. There are no
 * mission buttons here on purpose — Check-in/GM/GN arrive with the on-chain
 * program in the next slice, and a button that fakes them would lie about
 * the streak. Devnet only, and excluded from the public network count.
 */
export default function SolanaNetworkCard() {
  const solana = useSolanaWalletState();
  const [pendingWallet, setPendingWallet] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const sawConnectingRef = useRef(false);
  const connectAttemptRef = useRef(false);

  const readyWallets = solana.wallets.filter(
    (wallet) =>
      wallet.readyState === "Installed" || wallet.readyState === "Loadable"
  );
  const busy = solana.connecting || solana.disconnecting || pendingWallet !== null;
  const error = localError ?? solana.error;

  // Selecting a wallet and connecting are two steps in wallet-adapter: the
  // selection has to land in provider state before connect() knows which
  // adapter to talk to. autoConnect may also start the connection itself —
  // if it does (connecting flips true), don't fire a second prompt when it
  // settles.
  useEffect(() => {
    if (!pendingWallet) return;

    if (solana.connected) {
      setPendingWallet(null);
      sawConnectingRef.current = false;
      connectAttemptRef.current = false;
      return;
    }

    if (solana.connecting) {
      sawConnectingRef.current = true;
      return;
    }

    if (solana.selectedWalletName !== pendingWallet) return;

    if (sawConnectingRef.current) {
      setPendingWallet(null);
      sawConnectingRef.current = false;
      connectAttemptRef.current = false;
      return;
    }

    if (connectAttemptRef.current) return;
    connectAttemptRef.current = true;

    let cancelled = false;
    solana
      .connect()
      .catch((connectError: unknown) => {
        if (!cancelled) {
          setLocalError(
            connectError instanceof Error
              ? connectError.message
              : "Could not connect the Solana wallet."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPendingWallet(null);
          sawConnectingRef.current = false;
          connectAttemptRef.current = false;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    pendingWallet,
    solana.connected,
    solana.connecting,
    solana.selectedWalletName,
    solana.connect,
  ]);

  const handleSelectWallet = (walletName: string) => {
    setLocalError(null);
    sawConnectingRef.current = false;
    connectAttemptRef.current = false;
    setPendingWallet(walletName);
    solana.select(walletName);
  };

  const handleDisconnect = async () => {
    setLocalError(null);
    try {
      await solana.disconnect();
    } catch (disconnectError) {
      setLocalError(
        disconnectError instanceof Error
          ? disconnectError.message
          : "Could not disconnect the Solana wallet."
      );
    }
  };

  return (
    <BentoCard
      title="Solana"
      icon={<NetworkMark network={solanaDevnetNetwork} size={18} />}
      action={
        <span
          className="text-[11px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full"
          style={{
            background: "var(--mint-soft)",
            border:
              "1px solid color-mix(in srgb, var(--mint) 40%, transparent)",
            color: "var(--mint)",
          }}
        >
          Devnet
        </span>
      }
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <NetworkMark network={solanaDevnetNetwork} size={32} />
          <div className="min-w-0">
            <p
              className="text-[14px] font-semibold"
              style={{ color: "var(--text-bright)" }}
            >
              Solana <span style={{ color: "var(--text-faint)" }}>· SOL</span>
            </p>
            <p className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {solana.connected && solana.address
                ? `Connected · ${truncateAddress(solana.address)}`
                : "Wallet connection is live on devnet."}
            </p>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {!solana.available ? (
            <span
              className="flex items-center gap-2 px-3 py-2 rounded-[10px] text-[12px] font-medium"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-tertiary)",
              }}
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading wallet…
            </span>
          ) : solana.connected ? (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              disabled={busy}
              className="flex items-center gap-2 px-3 py-2 rounded-[10px] text-[12px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-60"
              style={{
                background: "var(--accent-muted)",
                border:
                  "1px solid color-mix(in srgb, var(--accent) 40%, transparent)",
                color: "var(--text-bright)",
              }}
              title={solana.address ?? undefined}
            >
              {solana.disconnecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wallet className="w-4 h-4" strokeWidth={1.75} />
              )}
              {solana.address ? truncateAddress(solana.address) : "Connected"}
              <span style={{ color: "var(--text-tertiary)" }}>Disconnect</span>
            </button>
          ) : readyWallets.length > 0 ? (
            readyWallets.map((wallet) => {
              const isPending = pendingWallet === wallet.name;
              return (
                <button
                  key={wallet.name}
                  type="button"
                  onClick={() => handleSelectWallet(wallet.name)}
                  disabled={busy}
                  aria-pressed={solana.selectedWalletName === wallet.name}
                  className="flex items-center gap-2 pl-2 pr-3 py-2 rounded-[10px] text-[12px] font-medium transition-colors disabled:cursor-wait disabled:opacity-60"
                  style={{
                    background:
                      solana.selectedWalletName === wallet.name
                        ? "var(--accent-muted)"
                        : "transparent",
                    border: `1px solid ${
                      solana.selectedWalletName === wallet.name
                        ? "color-mix(in srgb, var(--accent) 40%, transparent)"
                        : "var(--border-default)"
                    }`,
                    color: "var(--text-tertiary)",
                  }}
                >
                  {isPending || solana.connecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : wallet.icon ? (
                    <Image
                      src={wallet.icon}
                      alt=""
                      width={20}
                      height={20}
                      unoptimized
                      style={{ objectFit: "contain", width: "20px", height: "20px" }}
                    />
                  ) : (
                    <Wallet className="w-4 h-4" strokeWidth={1.75} />
                  )}
                  Connect {wallet.name}
                </button>
              );
            })
          ) : (
            <span
              className="px-3 py-2 rounded-[10px] text-[12px] font-medium"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-tertiary)",
              }}
            >
              No Solana wallet detected
            </span>
          )}
        </div>
      </div>

      <p className="text-[14px] mt-4" style={{ color: "var(--text-secondary)" }}>
        Check-in, GM and GN are not wired yet — missions arrive with the
        on-chain program deploy in the next slice.{" "}
        <span style={{ color: "var(--text-faint)" }}>
          {readyWallets.length === 0 && solana.available && !solana.connected
            ? "Install Phantom or Solflare to connect."
            : "Connecting now only proves the wallet path; it does not start a streak."}
        </span>
      </p>

      {error ? (
        <p
          className="text-[12px] mt-3"
          role="alert"
          style={{ color: "var(--danger)" }}
        >
          {error}
        </p>
      ) : null}
    </BentoCard>
  );
}
