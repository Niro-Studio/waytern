import type { Metadata } from "next";
import { AccountDesk } from "@/components/AccountDesk";
import { getNetworkName } from "@/lib/config";
import { getLang } from "@/lib/i18n-server";
import { APP } from "@/lib/i18n-app";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].account;
  return { title: t.eyebrow, description: t.metaDescription, openGraph: { title: `${t.eyebrow} · Waytern`, description: t.metaDescription } };
}

export default async function AccountPage() {
  const t = APP[await getLang()].account;
  return (
    <main className="ap form-shell">
      <p className="lp2-mono">[ {t.eyebrow} ]</p>
      <h1 className="ap-title">{t.title}</h1>
      <p className="ap-lead">{t.lead}</p>
      <AccountDesk networkName={getNetworkName()} />
    </main>
  );
}
