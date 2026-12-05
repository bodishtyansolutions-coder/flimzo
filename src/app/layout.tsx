import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Analytics } from "@/components/analytics";
import { HelpWidget } from "@/components/support/widget";
import { CookieConsent } from "@/components/consent";
import { ViaCapture } from "@/components/partners/via";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://www.flimzo.com"),
  title: { default: "Flimzo · Binge-worthy vertical series", template: "%s · Flimzo" },
  description:
    "Flimzo is the home of vertical series. Gripping stories in 90-second episodes, made for your phone. Start watching free.",
  openGraph: {
    title: "Flimzo · Binge-worthy vertical series",
    description: "Gripping stories in 90-second episodes, made for your phone.",
    url: "https://www.flimzo.com",
    siteName: "Flimzo",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} antialiased`}>
      <body className="min-h-dvh">
        {children}
        <HelpWidget />
        <CookieConsent />
        <Analytics />
        <ViaCapture />
      </body>
    </html>
  );
}
