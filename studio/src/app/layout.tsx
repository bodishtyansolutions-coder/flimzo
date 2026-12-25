import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Flimza Studio", template: "%s · Flimza Studio" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Studio", statusBarStyle: "black" },
};
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
