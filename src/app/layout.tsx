import type { Metadata, Viewport } from "next";
import "@fontsource/bricolage-grotesque/latin-700.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
import "./globals.css";

const siteUrl = (
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://nisvoice.vercel.app"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "NisVoice",
  title: "NisVoice — Say It Once. Stay Organized.",
  description:
    "100% offline-first voice and 1-line daily capture for money, split IOUs, free-trial alerts, and private vault notes.",
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "NisVoice",
    title: "NisVoice — Say It Once. Stay Organized.",
    description:
      "100% offline-first voice and 1-line daily capture for money, split IOUs, free-trial alerts, and private vault notes.",
    url: "/",
    images: [
      {
        url: "/icon-512.png",
        width: 512,
        height: 512,
        alt: "NisVoice app icon",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "NisVoice — Say It Once. Stay Organized.",
    description:
      "100% offline-first voice and 1-line daily capture for money, split IOUs, free-trial alerts, and private vault notes.",
    images: ["/icon-512.png"],
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "NisVoice",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F5F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0E11" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta
          httpEquiv="Content-Security-Policy"
          content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self'; media-src 'self'; manifest-src 'self'; child-src 'none'; connect-src 'self' https://generativelanguage.googleapis.com https://*.supabase.co wss://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self';"
        />
      </head>
      <body className="min-h-dvh antialiased selection:bg-[#1648F5]/20 dark:selection:bg-[#4D78FF]/25">
        {children}
      </body>
    </html>
  );
}
