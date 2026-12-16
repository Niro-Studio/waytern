import { notFound } from "next/navigation";
import { SpotDesk } from "@/components/SpotDesk";
import { getNetwork, isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { liveProbe } from "@/lib/domain/live";
import { loadSpot } from "@/lib/domain/queries";

export const dynamic = "force-dynamic";

export default async function SpotPage({ params }: { params: Promise<{ slug: string; spotId: string }> }) {
  const { slug, spotId } = await params;
  const loaded = await loadSpot(getDb(), slug, spotId, liveProbe());
  if (!loaded) notFound();
  const network = getNetwork();
  return (
    <main>
      <p><a href={`/c/${loaded.campaign.slug}`}>← {loaded.campaign.eventName}</a></p>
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
