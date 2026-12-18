import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "@rainbow-me/rainbowkit/styles.css";
import { Providers } from "./providers";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Manrope, Monoton, JetBrains_Mono } from "next/font/google";

/**
 * Three fonts, three jobs.
 *
 * Manrope is the UI face: headings, body, buttons, labels.
 *
 * Monoton is the neon-sign accent, used sparingly — the "on-chain" word
 * in the hero headline only. It has a single weight (400) and very wide
 * letterforms, so it is never body text and never set small.
 *
 * JetBrains Mono is reserved for data — addresses, hashes, counters,
 * timers — and for the small mono labels (kickers, stat labels).
 */
const manrope = Manrope({
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const neon = Monoton({
  weight: ["400"],
  subsets: ["latin"],
  variable: "--font-neon",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

/**
 * the metadataBase is only needed to resolve relative metadata URLs (og image),
 * and pulls from the public site env so previews don't hardcode production.
 */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://dgdreams.space";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "DGDreams — Daily On-Chain Streak",
  description:
    "Track your daily on-chain streak, interact with multiple blockchain networks, and monitor your Web3 activity.",
  openGraph: {
    siteName: "DGDreams",
    images: [
      {
        url: "/brand/og-1200x630.png",
        width: 1200,
        height: 630,
        alt: "DGDreams — Daily On-Chain Streak",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/brand/og-1200x630.png"],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#050B06" },
    { media: "(prefers-color-scheme: light)", color: "#F2F7EE" },
  ],
};

/**
 * Applies the saved theme before the first paint.
 *
 * Dark is the default — the `data-theme="web3"` default pushed for the ritual
 * theme — so an unstyled flash is the dark theme and a saved light preference
 * flips it back. Without this, `/` (which has no theme control of its own)
 * would ignore the saved preference entirely.
 */
const THEME_BOOT = `(function(){try{var s=localStorage.getItem('dgdreams-theme')||localStorage.getItem('voidchain-theme');var dark=!s||s==='dark'||s==='web3'||['cyber','emerald','frost','matrix'].indexOf(s)>-1;document.documentElement.setAttribute('data-theme',dark?'dark':'light');}catch(e){}try{var lite=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(!lite&&navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4)lite=true;if(!lite&&navigator.deviceMemory&&navigator.deviceMemory<=4)lite=true;if(lite)document.documentElement.classList.add('perf-lite');}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${manrope.variable} ${neon.variable} ${jetBrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="bg-[var(--bg-base)] text-[var(--text-primary)] antialiased">
        <Providers>
          {children}
          {/* Vercel's own script host is unreachable in local dev (the console
              shows a failed fetch on every page load), so only mount these in
              production builds where they actually collect data. */}
          {process.env.NODE_ENV === "production" ? (
            <>
              <Analytics />
              <SpeedInsights />
            </>
          ) : null}
        </Providers>
      </body>
    </html>
  );
}
