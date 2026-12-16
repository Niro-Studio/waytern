import { CreateCampaignForm } from "@/components/CreateCampaignForm";

export const dynamic = "force-dynamic";

export default function NewCampaignPage() {
  return (
    <main className="card">
      <h2>Create a campaign</h2>
      <p className="muted">The missing amount is the sum of the spots. Mark nothing here as a real result until someone pays.</p>
      <CreateCampaignForm />
    </main>
  );
}
