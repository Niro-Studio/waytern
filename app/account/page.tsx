import { AccountDesk } from "@/components/AccountDesk";
import { getNetworkName } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function AccountPage() {
  return (
    <main>
      <h1>Builder and sponsor</h1>
      <p className="muted">Connect the wallet that published a campaign, or the wallet that funded a spot.</p>
      <AccountDesk networkName={getNetworkName()} />
    </main>
  );
}
