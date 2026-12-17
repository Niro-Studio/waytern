import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { DICT } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { siteUrl } from "@/lib/site";
import "./globals.css";
import "./footer.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist-mono" });

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = DICT[await getLang()].meta;
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: title, template: "%s · Waytern" },
    description,
    openGraph: { title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = DICT[lang];
  const network = getNetwork();
  const escrowReady = isEscrowConfigured();
  return (
    <html lang={lang}>
      <body className={`${inter.variable} ${mono.variable} ${geist.variable} ${geistMono.variable}`}>
        <div className="site-head">
          <nav className="top">
            <div className="wrap bar">
              <a href="/">
                <img className="wordmark" src="/logo-v3.svg" alt="Waytern" height={26} />
              </a>
              <div className="nav-links">
                <a href="/#how">{t.nav.how}</a>
                <a href="/#campaigns">{t.nav.campaigns}</a>
              </div>
              <div className="sp" />
              <div className="nav-actions">
                <a className="btn ghost sm hide-m" href="/account">{t.nav.wallet}</a>
                <a className="btn primary sm" href="/campaigns/new">{t.nav.cta}</a>
                <details className="menu">
                  <summary className="btn ghost sm">{t.nav.menu}</summary>
                  <div className="menu-panel">
                    <a href="/#how">{t.nav.how}</a>
                    <a href="/#campaigns">{t.nav.campaigns}</a>
                    <a href="/account">{t.nav.wallet}</a>
                  </div>
                </details>
              </div>
            </div>
          </nav>
        </div>
        <div className="wrap">{children}</div>
        <footer className="site-foot">
          <div className="foot-bar" aria-hidden="true" />
          <div className="foot-wrap">
            <div className="foot-cols">
              <div>
                <img className="foot-mark" src="/brand/isotipo-gradient.png" alt="Waytern" height={24} />
                <p className="foot-about">{t.footer.about}</p>
              </div>
              <div>
                <h4>{t.footer.product}</h4>
                <ul>
                  <li><a href="/#campaigns">{t.footer.browse}</a></li>
                  <li><a href="/campaigns/new">{t.footer.start}</a></li>
                  <li><a href="/#how">{t.footer.how}</a></li>
                </ul>
              </div>
              <div>
                <h4>{t.footer.trust}</h4>
                <ul>
                  <li><a href="/#escrow">{t.footer.escrowTestnet}</a></li>
                  <li><a href="/#how">{t.footer.proof}</a></li>
                  <li><a href={network.explorerUrl}>{t.footer.explorer}</a></li>
                </ul>
              </div>
              <div>
                <h4>{t.footer.project}</h4>
                <ul>
                  <li><a href="https://github.com/WayTern-Labs/waytern">{t.footer.github}</a></li>
                  <li><a href="https://github.com/WayTern-Labs/waytern">{t.footer.contact}</a></li>
                  <li><a href="#legal">{t.footer.terms}</a></li>
                </ul>
              </div>
            </div>
            <div className="foot-legal" id="legal">
              <span>© 2026 Waytern · {t.footer.built} {network.name}</span>
              <span className="foot-net">
                {network.name === "testnet" ? t.footer.testnet : t.footer.mainnet}
                {escrowReady ? null : ` · ${t.footer.noSponsoring}`}
              </span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
