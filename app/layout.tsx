import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Waytern",
  description: "Help builders get there. Sponsor a trip with USDC held in a Stellar escrow.",
  icons: { icon: [{ url: "/logo-mark.svg", type: "image/svg+xml" }] },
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
              <a href="/">
                <img className="logo" src="/logo-light.svg" alt="waytern" width={168} height={51} />
              </a>
              <nav className="nav">
                <a href="/campaigns/new">Create a campaign</a>
                <a href="/account">Your spots</a>
              </nav>
            </div>
            <p className="tagline">Help builders get there.</p>
          </header>
          {children}
          <footer className="note">
            Waytern does not hold funds. Sponsors and builders sign every escrow transaction in their own wallet.
            The server only asks Trustless Work for unsigned transactions and checks them on Stellar.
          </footer>
        </div>
      </body>
    </html>
  );
}
