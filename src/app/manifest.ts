import type { MetadataRoute } from "next";
import { TOTAL_NETWORK_COUNT } from "@/config/chains";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DGDreams — Daily On-Chain Streak",
    short_name: "DGDreams",
    description: `Daily on-chain ritual, streak and badge terminal across ${TOTAL_NETWORK_COUNT} networks.`,
    start_url: "/dashboard",
    display: "standalone",
    // brand v2 "Orbit-D": night background, acid-lime mark
    background_color: "#0D0C0B",
    theme_color: "#0D0C0B",
    icons: [
      {
        src: "/logo.png",
        sizes: "1600x1600",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.png",
        sizes: "1600x1600",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
