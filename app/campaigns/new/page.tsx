import type { Metadata } from "next";
import { CreateFlow } from "@/components/CreateFlow";
import { getNetwork } from "@/lib/config";
import { getLang } from "@/lib/i18n-server";
import { APP } from "@/lib/i18n-app";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].create;
  return { title: t.title, description: t.metaDescription, openGraph: { title: `${t.title} · Waytern`, description: t.metaDescription } };
}

export default async function NewCampaignPage() {
  const network = getNetwork();
  const t = APP[await getLang()].create;
  return (
    <main className="ap form-shell">
      <p className="lp2-mono">[ {t.eyebrow} ]</p>
      <h1 className="ap-title">{t.title}</h1>
      <p className="ap-lead">{t.leadTravel}</p>
      <CreateFlow networkName={network.name} networkPassphrase={network.passphrase} />
    </main>
  );
}
