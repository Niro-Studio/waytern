import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { I18nProvider } from "@/components/I18n";
import { SiteNav } from "@/components/SiteNav";
import { DICT } from "@/lib/i18n";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { siteUrl } from "@/lib/site";
import "./globals.css";
import "./footer.css";
import "./landing.css";
import "./ui.css";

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
        <I18nProvider lang={lang} app={APP[lang]} common={t.common}>
          <SiteNav t={t.nav} lang={lang} />
          <div className="wrap">{children}</div>
        </I18nProvider>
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
                  <li><a href="/campaigns">{t.footer.browse}</a></li>
                  <li><a href="/campaigns/new">{t.footer.start}</a></li>
                  <li><a href="/#how">{t.footer.how}</a></li>
                </ul>
              </div>
              <div>
                <h4>{t.footer.trust}</h4>
                <ul>
                  <li><a href="/#faq">{t.footer.escrowTestnet}</a></li>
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
