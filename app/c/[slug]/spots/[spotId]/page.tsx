import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { SpotDesk } from "@/components/SpotDesk";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { campaigns, spots } from "@/lib/db/schema";
import { liveProbe } from "@/lib/domain/live";
import { loadSpot } from "@/lib/domain/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; spotId: string }> }): Promise<Metadata> {
  const { slug, spotId } = await params;
  const [row] = await getDb()
    .select({ name: spots.name, eventName: campaigns.eventName })
    .from(spots)
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(eq(campaigns.slug, slug), eq(spots.id, spotId)))
    .limit(1);
  if (!row) return { title: "This trip doesn't exist." };
  const title = `${row.name} · ${row.eventName}`;
  return {
    title,
    description: `Sponsor the ${row.name} spot on ${row.eventName}.`,
    openGraph: { title: `${title} · Waytern`, description: `Sponsor the ${row.name} spot on ${row.eventName}.` },
  };
}

export default async function SpotPage({ params }: { params: Promise<{ slug: string; spotId: string }> }) {
  const { slug, spotId } = await params;
  const loaded = await loadSpot(getDb(), slug, spotId, liveProbe());
  if (!loaded) notFound();
  const network = getNetwork();
  return (
    <main className="spot-page">
      <p><a className="back" href={`/c/${loaded.campaign.slug}`}>← Back to campaign</a></p>
      <p className="small muted">{loaded.campaign.eventName} · {loaded.campaign.location}</p>
      <SpotDesk
        campaign={loaded.campaign}
        spot={loaded.spot}
        escrowConfigured={isEscrowConfigured()}
        network={{
          name: network.name,
          passphrase: network.passphrase,
          usdcCode: network.usdcCode,
          usdcIssuer: network.usdcIssuer,
        }}
      />
    </main>
  );
}
