import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { SpotDesk } from "@/components/SpotDesk";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { campaigns, spots } from "@/lib/db/schema";
import { liveProbe } from "@/lib/domain/live";
import { loadSpot } from "@/lib/domain/queries";
import { getLang } from "@/lib/i18n-server";
import { APP } from "@/lib/i18n-app";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; spotId: string }> }): Promise<Metadata> {
  const { slug, spotId } = await params;
  const t = APP[await getLang()].campaign;
  const [row] = await getDb()
    .select({ name: spots.name, title: campaigns.title })
    .from(spots)
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(eq(campaigns.slug, slug), eq(spots.id, spotId)))
    .limit(1);
  if (!row) return { title: t.notFoundTitle };
  const title = `${row.name} · ${row.title}`;
  const description = t.sponsorSpotMeta.replace("{name}", row.name).replace("{event}", row.title);
  return { title, description, openGraph: { title: `${title} · Waytern`, description } };
}

export default async function SpotPage({ params }: { params: Promise<{ slug: string; spotId: string }> }) {
  const { slug, spotId } = await params;
  const t = APP[await getLang()].campaign;
  const loaded = await loadSpot(getDb(), slug, spotId, liveProbe());
  if (!loaded) notFound();
  const network = getNetwork();
  if (loaded.campaign.status === "cancelled") {
    const m = APP[await getLang()].manage;
    return (
      <main className="ap spot-page">
        <p><a className="back" href={`/c/${loaded.campaign.slug}`}>{t.backToCampaign}</a></p>
        <div className="cancel-banner" role="status"><b>{m.cancelledBanner}</b><span>{m.cancelledBody}</span></div>
      </main>
    );
  }
  return (
    <main className="ap spot-page">
      <p><a className="back" href={`/c/${loaded.campaign.slug}`}>{t.backToCampaign}</a></p>
      <p className="small muted">{loaded.campaign.title}{loaded.campaign.location ? ` · ${loaded.campaign.location}` : ""}</p>
      <SpotDesk
        campaign={loaded.campaign}
        spot={loaded.spot}
        escrowConfigured={isEscrowConfigured()}
        network={{ name: network.name, passphrase: network.passphrase, usdcCode: network.usdcCode, usdcIssuer: network.usdcIssuer }}
      />
    </main>
  );
}
