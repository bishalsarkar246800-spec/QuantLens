import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuantLens — Institutional Portfolio Risk & Earnings Desk",
  description:
    "Local-first institutional quantitative risk analytics, 10,000-path Monte Carlo simulator, Markowitz Efficient Frontier, Crash Stress Lab, and Grounded Financial Filing Co-Pilot.",
  manifest: "/manifest.json",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#f5efe4",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-[#171614] selection:text-[#fbf8f2]">
        {children}
      </body>
    </html>
  );
}
