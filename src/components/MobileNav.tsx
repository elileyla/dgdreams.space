"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount, useDisconnect } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Wallet } from "lucide-react";

import { PRIMARY_NAV } from "@/lib/nav";
import { BrandLockup } from "@/components/site/Brand";
import MoreSheet, { MoreGlyph } from "@/components/shell/MoreSheet";
import ThemeSwitcher from "@/components/ThemeSwitcher";

/**
 * The phone chrome: a slim top bar and a bottom tab bar.
 *
 * The old build shipped a full-height drawer with fourteen entries and a
 * duplicated logo. Five tabs plus "More" is enough, and the wallet button
 * lives in exactly one place on every screen size.
 */
/**
 * The phone wallet button.
 *
 * RainbowKit's default is a ~150px blue pill, which on a 390px screen pushed
 * the theme control off the bar and read as a third-party advert. One quiet
 * chip instead: "Connect", or the address once connected.
 */
function PhoneWallet() {
  const { address, isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { disconnect } = useDisconnect();

  const connected = !!isConnected && !!address;

  return (
    <button
      type="button"
      onClick={() => (connected ? disconnect() : openConnectModal?.())}
      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[12px] font-semibold transition-all duration-200"
      style={{
        background: isConnected ? "var(--bg-strong)" : "var(--accent)",
        color: isConnected ? "var(--text-primary)" : "var(--accent-contrast)",
        border: isConnected ? "1px solid var(--border-default)" : "none",
        boxShadow: isConnected ? undefined : "var(--shadow-glow)",
      }}
    >
      <Wallet className="w-4 h-4" strokeWidth={2} />
      {isConnected && address
        ? `${address.slice(0, 6)}…${address.slice(-4)}`
        : "Connect"}
    </button>
  );
}

export default function MobileNav() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Top bar */}
      <header
        className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14"
        style={{
          background: "color-mix(in srgb, var(--bg-base) 82%, transparent)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        {/* lime→mint→cyan hairline along the bottom edge */}
        <span
          aria-hidden
          className="absolute bottom-0 left-0 right-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, transparent, var(--accent), var(--mint), var(--cyan), transparent)",
          }}
        />
        {/* Brand: v2 mark + the same wordmark used in the public header */}
        <BrandLockup size={26} />
        <div className="flex items-center gap-2">
          <ThemeSwitcher />
          <PhoneWallet />
        </div>
      </header>

      {/* Bottom tabs */}
      <nav
        aria-label="Primary"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 flex items-stretch justify-around px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2"
        style={{
          background: "color-mix(in srgb, var(--bg-base) 86%, transparent)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          borderTop: "1px solid var(--border-default)",
        }}
      >
        {/* lime→mint→cyan hairline along the top edge */}
        <span
          aria-hidden
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, transparent, var(--accent), var(--mint), var(--cyan), transparent)",
          }}
        />
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link prefetch={false}
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className="flex flex-col items-center gap-1 px-3 py-1 rounded-[12px] transition-all duration-200"
              style={{
                color: active ? "var(--accent-text)" : "var(--text-faint)",
              }}
            >
              <span
                className="flex items-center justify-center w-9 h-9 rounded-[12px] transition-all duration-200"
                style={{
                  background: active ? "var(--accent-muted)" : "transparent",
                  border: active
                    ? "1px solid color-mix(in srgb, var(--accent) 45%, transparent)"
                    : "1px solid transparent",
                  boxShadow: active
                    ? "0 0 16px rgba(198,242,78,0.20)"
                    : undefined,
                }}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </span>
              <span className="text-[12px] leading-none font-medium">
                {item.label}
              </span>
            </Link>
          );
        })}

        <MoreSheet
          trigger={(open) => (
            <button
              type="button"
              onClick={open}
              aria-label="More"
              className="flex flex-col items-center gap-1 px-3 py-1 rounded-[12px] transition-all duration-200"
              style={{ color: "var(--text-faint)" }}
            >
              <span className="flex items-center justify-center w-9 h-9 rounded-[12px]">
                <MoreGlyph />
              </span>
              <span className="text-[12px] leading-none font-medium">More</span>
            </button>
          )}
        />
      </nav>
    </>
  );
}
