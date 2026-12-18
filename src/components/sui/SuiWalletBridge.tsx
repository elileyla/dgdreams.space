"use client";

/**
 * Sui wallet bridge — the ONLY entry point to the Sui stack.
 *
 * The dashboard loads this component via next/dynamic (ssr: false) the
 * first time the Non-EVM tab is opened, so @mysten/dapp-kit-react and
 * @mysten/sui are never downloaded, parsed, or executed for Today-tab
 * visits. That unconditional load is what froze a weak machine in the
 * Solana devnet slice; do not import this file (or anything under
 * components/sui/) from code the Today tab renders.
 *
 * Uses the current dApp Kit (@mysten/dapp-kit-react + SuiGrpcClient).
 * The legacy @mysten/dapp-kit (SuiClientProvider/WalletProvider) is
 * deprecated and JSON-RPC-only; JSON-RPC was removed in @mysten/sui
 * 3.0 and disabled on Foundation fullnodes in July 2026, so it cannot
 * work. No default Mysten CSS/UI — the connect UI is ours, in the card.
 *
 * autoConnect lives only here, inside the lazy bridge. The Slush web
 * wallet stays registered (dApp Kit default) so there is always a
 * connect option even without an extension installed.
 */

import type { ReactNode } from "react";
import { createDAppKit, DAppKitProvider } from "@mysten/dapp-kit-react";
import { SuiGrpcClient } from "@mysten/sui/grpc";

import SuiNetworkCard from "@/components/ritual/SuiNetworkCard";
import { SUI_MAINNET_GRPC_ENDPOINTS, SUI_NETWORK } from "@/config/sui";

const dAppKit = createDAppKit({
  networks: [SUI_NETWORK],
  defaultNetwork: SUI_NETWORK,
  autoConnect: true,
  slushWalletConfig: { appName: "DGDreams" },
  createClient: (network) =>
    new SuiGrpcClient({
      network,
      baseUrl: SUI_MAINNET_GRPC_ENDPOINTS[0],
    }),
});

// Registers the instance type so hooks infer our networks/client.
declare module "@mysten/dapp-kit-react" {
  interface Register {
    dAppKit: typeof dAppKit;
  }
}

export default function SuiWalletBridge({
  children,
}: {
  children?: ReactNode;
}) {
  return (
    <DAppKitProvider dAppKit={dAppKit}>
      {children ?? <SuiNetworkCard />}
    </DAppKitProvider>
  );
}
