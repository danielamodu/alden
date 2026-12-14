import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "Alden — 60ms Zero-Custody P2P Settlement on Nervos Fiber",
  description:
    "Settle RUSD and CKB into local fiat (IDR, NGN, PHP) and back in ~60ms across competing liquidity desks with cryptographic Hold Invoices and zero custodial escrow.",
  icons: {
    icon: "/alden-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[#08090a] text-[#f7f8f8] antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
