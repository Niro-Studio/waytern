"use client";

import { useState } from "react";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter } from "@/components/wallet";
import { spotLabel, spotTone } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";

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
  const [tab, setTab] = useState<"campaigns" | "sponsored">("campaigns");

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
    <section className="stack">
      {address ? (
        <div className="row">
          <span className="mono">{shortAddress(address)}</span>
          {networkName === "testnet" ? <span className="chip testnet"><span className="dot" />Testnet</span> : <span className="chip funded">Mainnet</span>}
          <button type="button" className="btn secondary sm" onClick={() => { setAddress(""); setData(null); }}>Disconnect</button>
        </div>
      ) : null}
      <div className="row">
        <button
          type="button"
          className="btn primary"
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
        <button type="submit" className="btn secondary">Look up</button>
      </form>
      {error ? <p className="form-error">{error}</p> : null}
      {data ? (
        <>
          <div className="tabs" role="tablist">
            <button type="button" className="btn sm" aria-selected={tab === "campaigns"} onClick={() => setTab("campaigns")}>My campaigns</button>
            <button type="button" className="btn sm" aria-selected={tab === "sponsored"} onClick={() => setTab("sponsored")}>Spots I sponsored</button>
          </div>
          {tab === "campaigns" ? (
            data.campaigns.length === 0 ? (
              <div className="empty">
                <img src="/isotipo-v3.svg" alt="" width={64} height={53} />
                <h3 className="block-title">No campaigns yet</h3>
                <a className="btn primary" href="/campaigns/new">Start a campaign</a>
              </div>
            ) : (
              <div className="stack">
                {data.campaigns.map((campaign) => (
                  <a className="card" key={campaign.slug} href={`/c/${campaign.slug}`} style={{ padding: 16 }}>
                    <b>{campaign.eventName}</b>
                    <div className="small muted">{campaign.isExample ? "example data · " : ""}{campaign.network}</div>
                  </a>
                ))}
              </div>
            )
          ) : data.sponsorships.length === 0 ? (
            <div className="empty">
              <img src="/isotipo-v3.svg" alt="" width={64} height={53} />
              <h3 className="block-title">No spots yet</h3>
              <a className="btn primary" href="/#campaigns">Browse campaigns</a>
            </div>
          ) : (
            <div className="stack">
              {data.sponsorships.map((item) => (
                <a className="card" key={item.id} href={`/c/${item.campaignSlug}/spots/${item.spotId}`} style={{ padding: 16 }}>
                  <b>{item.eventName}</b>
                  <div className="small">{item.spotName} · <span className="mono">${item.priceUsdc} USDC</span></div>
                  <span className={`chip ${spotTone(item.status)}`}>{spotLabel(item.status)}</span>
                </a>
              ))}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
