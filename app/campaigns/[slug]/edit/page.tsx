import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { EditCampaignForm } from "@/components/EditCampaignForm";
import { getDb } from "@/lib/db/client";
import { liveProbe } from "@/lib/domain/live";
import { loadCampaign } from "@/lib/domain/queries";
import { readSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: APP[await getLang()].manage.editTitle };
}

export default async function EditCampaignPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = APP[await getLang()].manage;
  const campaign = await loadCampaign(getDb(), slug, liveProbe());
  if (!campaign) notFound();
  const address = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  const message = !address ? m.signInToEdit : address !== campaign.builderAddress ? m.notOwner : campaign.status === "cancelled" ? m.cancelledBody : null;
  return (
    <main className="ap form-shell">
      <p className="lp2-mono">[ {m.edit} ]</p>
      <h1 className="ap-title">{m.editTitle}</h1>
      <p className="ap-lead">{campaign.title}</p>
      {message ? (
        <div className="card">
          <p>{message}</p>
          <a className="btn secondary" href="/account">{m.back}</a>
        </div>
      ) : (
        <EditCampaignForm campaign={campaign} />
      )}
    </main>
  );
}
