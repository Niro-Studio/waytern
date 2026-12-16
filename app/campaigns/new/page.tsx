import type { Metadata } from "next";
import { CreateCampaignForm } from "@/components/CreateCampaignForm";
import { getNetwork } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Start a campaign",
  description: "Name the trip, the spots, and publish with a wallet signature. Waytern never holds the USDC.",
  openGraph: {
    title: "Start a campaign · Waytern",
    description: "Name the trip, the spots, and publish with a wallet signature. Waytern never holds the USDC.",
  },
};

export default function NewCampaignPage() {
  const network = getNetwork();
  return (
    <main className="form-shell">
      <p className="eyebrow">Create</p>
      <h1 className="campaign-title" style={{ fontSize: 40, marginTop: 12 }}>Start a campaign</h1>
      <p className="lead">The missing amount is the sum of the spots. Nothing on this page is a result until a sponsor pays.</p>
      <CreateCampaignForm networkName={network.name} networkPassphrase={network.passphrase} />
    </main>
  );
}
