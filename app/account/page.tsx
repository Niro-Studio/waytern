import type { Metadata } from "next";
import { AccountDesk } from "@/components/AccountDesk";
import { getNetworkName } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account",
  description: "Campaigns you published and spots you sponsored.",
  openGraph: {
    title: "Account · Waytern",
    description: "Campaigns you published and spots you sponsored.",
  },
};

export default function AccountPage() {
  return (
    <main className="form-shell">
      <p className="eyebrow">Account</p>
      <h1 className="campaign-title" style={{ fontSize: 40, marginTop: 12 }}>Your wallet</h1>
      <p className="muted">Connect the wallet that published a campaign, or the wallet that funded a spot. Pasting a public key is only for reading.</p>
      <AccountDesk networkName={getNetworkName()} />
    </main>
  );
}
