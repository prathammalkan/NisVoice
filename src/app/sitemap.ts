import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const appUrl = (
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://nis-voice.vercel.app"
).replace(/\/+$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-18T00:00:00.000Z");
  return [
    {
      url: `${appUrl}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${appUrl}/privacy/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${appUrl}/terms/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${appUrl}/delete-account/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];
}
