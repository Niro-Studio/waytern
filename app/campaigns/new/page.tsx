import { CreateCampaignForm } from "@/components/CreateCampaignForm";
import { getNetwork } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function NewCampaignPage() {
  const network = getNetwork();
  return (
    <main>
      <h1>Create a campaign</h1>
      <p className="lede">The missing amount is the sum of the spots. Nothing on this page is a result until a sponsor pays.</p>
      <section className="card">
        <CreateCampaignForm networkName={network.name} networkPassphrase={network.passphrase} />
      </section>
    </main>
  );
}
