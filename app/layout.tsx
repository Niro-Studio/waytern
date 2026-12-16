import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

const title = "Waytern · Help builders get there.";
const description = "Get sponsored to your next hackathon. USDC sits in escrow on Stellar until the trip is real.";
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "https://waytern-preview.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title,
  description,
  openGraph: { title, description },
  twitter: { card: "summary_large_image", title, description },
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }] },
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const network = getNetwork();
  return (
    <html lang="en">
      <body className={`${inter.variable} ${mono.variable}`}>
        <div className="banner">
          <img className="banner-logo" src="/logo-dark.svg" alt="" width={112} height={34} />
          {network.name === "testnet" ? (
            <>
              <strong>Testnet</strong>
              <span>Payments use test USDC, not money.</span>
            </>
          ) : (
            <>
              <strong>Mainnet</strong>
              <span>Real USDC. This software is not audited.</span>
            </>
          )}
          {isEscrowConfigured() ? null : <span>Escrow not configured yet.</span>}
        </div>
        <div className="wrap">
          <header className="top">
            <div className="brand">
              <a className="logo-pill" href="/">
                <img src="/logo-on-blue.svg" alt="waytern" width={168} height={51} />
              </a>
              <nav className="nav">
                <a href="/campaigns/new">Create a campaign</a>
                <a href="/#campaigns">Browse</a>
                <a href="/account">Your spots</a>
              </nav>
            </div>
          </header>
          {children}
          <footer className="note">
            Waytern does not hold funds. Sponsors and builders sign every escrow transaction in their own wallet.
            The server only asks Trustless Work for unsigned transactions and checks them on Stellar. This code is not audited.
          </footer>
        </div>
      </body>
    </html>
  );
}
