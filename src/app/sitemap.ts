import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://dgdreams.space";
  const now = new Date();

  const routes = [
    "",
    "/dashboard",
    "/gallery",
    "/app",
    "/sybil",
    "/swap",
    "/deploy",
    "/faq",
    "/terms",
    "/license",
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/dashboard" ? "daily" : "weekly",
    priority: route === "" ? 1.0 : route === "/dashboard" ? 0.9 : 0.7,
  }));
}
