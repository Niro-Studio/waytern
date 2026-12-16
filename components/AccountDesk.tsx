"use client";

import { useState } from "react";
import { STATUS_LABEL } from "@/lib/format";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter } from "@/components/wallet";

type AccountPayload = {
  campaigns: { slug: string; eventName: string; isExample: boolean; network: string }[];
  sponsorships: {
    id: string;
    status: string;
    spotName: string;
    priceUsdc: string;
    campaignSlug: string;
    spotId: string;
    eventName: string;
  }[];
};

export function AccountDesk({ networkName }: { networkName: "testnet" | "mainnet" }) {
  const [address, setAddress] = useState("");
  const [data, setData] = useState<AccountPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(nextAddress: string) {
    setError(null);
    const response = await fetch(`/api/account?address=${encodeURIComponent(nextAddress)}`);
    const payload = (await response.json()) as AccountPayload & { error?: { message: string } };
    if (!response.ok) {
      setData(null);
      setError(payload.error?.message ?? "That address could not be loaded.");
      return;
    }
    setData(payload);
  }

  return (
    <section className="card stack">
      <div className="row">
        <button
          type="button"
          onClick={async () => {
            try {
              const connected = await connectFreighter(networkName);
              setAddress(connected);
              await load(connected);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "The wallet did not connect.");
            }
          }}
        >
          Connect Freighter
        </button>
        <InstallFreighter />
      </div>
      <form
        className="form-grid"
        onSubmit={(event) => {
          event.preventDefault();
          void load(address.trim());
        }}
      >
        <label>
          Or paste a public key
          <input className="mono" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="G..." />
        </label>
        <button type="submit" className="secondary">Look up</button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      {data ? (
        <>
          <h3>Campaigns you published</h3>
          {data.campaigns.length === 0 ? <p className="muted">None for this address.</p> : null}
          <ul className="activity">
            {data.campaigns.map((campaign) => (
              <li key={campaign.slug}>
                <a href={`/c/${campaign.slug}`}>{campaign.eventName}</a>
                {campaign.isExample ? " · Example · testnet" : ""} · {campaign.network}
              </li>
            ))}
          </ul>
          <h3>Spots you sponsored</h3>
          {data.sponsorships.length === 0 ? <p className="muted">None for this address.</p> : null}
          <ul className="activity">
            {data.sponsorships.map((item) => (
              <li key={item.id}>
                <a href={`/c/${item.campaignSlug}/spots/${item.spotId}`}>{item.eventName} · {item.spotName}</a>
                {" · "}
                <span className="amount">{item.priceUsdc} USDC</span>
                {" · "}
                {STATUS_LABEL[item.status] ?? item.status}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
