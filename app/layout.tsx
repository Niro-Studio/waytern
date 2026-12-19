import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { Onboarding } from "@/components/Onboarding";
import { SessionProvider } from "@/components/Session";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db/client";
import { getProfile } from "@/lib/domain/profiles";
import { readSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { I18nProvider } from "@/components/I18n";
import { THEME_SCRIPT } from "@/components/ThemeToggle";
import { SiteNav } from "@/components/SiteNav";
import { ToastProvider } from "@/components/Toast";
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
    other: { google: "notranslate" },
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = DICT[lang];
  const network = getNetwork();
  const escrowReady = isEscrowConfigured();
  const address = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  let profile = null;
  if (address) {
    try {
      profile = await getProfile(getDb(), address);
    } catch {
      profile = null;
    }
  }
  return (
    <html lang={lang} translate="no" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={`${inter.variable} ${mono.variable} ${geist.variable} ${geistMono.variable}`}>
        <I18nProvider lang={lang} app={APP[lang]} common={t.common}>
          <ToastProvider>
            <SessionProvider initialAddress={address} initialProfile={profile} network={{ name: network.name, passphrase: network.passphrase }}>
              <SiteNav t={t.nav} lang={lang} />
              <div className="wrap">{children}</div>
              <Onboarding />
            </SessionProvider>
          </ToastProvider>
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
                  <li><a href="/docs#escrow">{t.footer.escrowTestnet}</a></li>
                  <li><a href="/docs">{t.footer.docs}</a></li>
                  <li><a href="/analytics">{t.footer.analytics}</a></li>
                </ul>
              </div>
              <div>
                <h4>{t.footer.project}</h4>
                <ul>
                  <li><a href="https://github.com/WayTern-Labs/waytern" target="_blank" rel="noopener noreferrer">{t.footer.github}</a></li>
                </ul>
              </div>
            </div>
            <div className="foot-legal">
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
