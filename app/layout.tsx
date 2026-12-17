import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";
import { siteUrl } from "@/lib/site";
import "./globals.css";
import "./footer.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist-mono" });

const title = "Waytern · Back the people and projects moving forward.";
const description =
  "A marketplace of campaigns with milestones funded in escrow on Stellar. Your USDC is held in escrow and released when a milestone is met.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: "%s · Waytern" },
  description,
  openGraph: { title, description },
  twitter: { card: "summary_large_image", title, description },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-v3.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const network = getNetwork();
  const escrowReady = isEscrowConfigured();
  return (
    <html lang="en">
      <body className={`${inter.variable} ${mono.variable} ${geist.variable} ${geistMono.variable}`}>
        <div className="site-head">
          <nav className="top">
            <div className="wrap bar">
              <a href="/">
                <img className="wordmark" src="/logo-v3.svg" alt="Waytern" height={26} />
              </a>
              <div className="nav-links">
                <a href="/#how">How it works</a>
                <a href="/#campaigns">Campaigns</a>
                <a href="/#faq">FAQ</a>
              </div>
              <div className="sp" />
              <div className="nav-actions">
                <a className="btn ghost sm hide-m" href="/account">Connect wallet</a>
                <a className="btn primary sm" href="/campaigns/new">Start a campaign</a>
                <details className="menu">
                  <summary className="btn ghost sm">Menu</summary>
                  <div className="menu-panel">
                    <a href="/#how">How it works</a>
                    <a href="/#campaigns">Campaigns</a>
                    <a href="/#faq">FAQ</a>
                    <a href="/account">Connect wallet</a>
                  </div>
                </details>
              </div>
            </div>
          </nav>
        </div>
        <div className="wrap">{children}</div>
        <footer className="site-foot">
          <div className="foot-bar" aria-hidden="true" />
          <div className="foot-in">
            <div className="foot-mark">
              <img src="/brand/isotipo-gradient.png" alt="Waytern" width={337} height={277} />
            </div>
            <div className="foot-cols">
              <div>
                <h4>Product</h4>
                <ul>
                  <li><a href="/#campaigns">Campaigns</a></li>
                  <li><a href="/campaigns/new">Start a campaign</a></li>
                  <li><a href="/#how">How it works</a></li>
                </ul>
              </div>
              <div>
                <h4>Trust</h4>
                <ul>
                  <li><a href="/#faq">FAQ</a></li>
                  <li><a href="/#escrow">Why escrow</a></li>
                  <li><a href={network.explorerUrl}>Stellar Expert</a></li>
                </ul>
              </div>
              <div>
                <h4>Project</h4>
                <ul>
                  <li><a href="https://github.com/WayTern-Labs/waytern">GitHub</a></li>
                  <li><a href="/account">Account</a></li>
                </ul>
              </div>
            </div>
          </div>
          <div className="foot-legal">
            <p className="foot-net">
              {network.name === "testnet"
                ? "Stellar testnet · test USDC only, no real money moves yet"
                : "Stellar mainnet · real USDC · this software is not audited"}
              {escrowReady ? null : ` · ${SPONSORING_PREVIEW_NOTE}`}
            </p>
            <p>© 2026 Waytern · Not financial advice</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
