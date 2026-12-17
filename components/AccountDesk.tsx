"use client";

import { useState } from "react";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter } from "@/components/wallet";
import { useI18n } from "@/components/I18n";
import { spotTone } from "@/lib/present";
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
  const { t, err } = useI18n();
  const a = t.account;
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
      setError(err(payload.error?.message ?? a.loadError));
      return;
    }
    setData(payload);
  }

  return (
    <section className="stack">
      {address ? (
        <div className="row">
          <span className="mono">{shortAddress(address)}</span>
          {networkName === "testnet" ? <span className="chip testnet"><span className="dot" />{a.testnet}</span> : <span className="chip funded">{a.mainnet}</span>}
          <button type="button" className="btn secondary sm" onClick={() => { setAddress(""); setData(null); }}>{a.disconnect}</button>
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
              setError(caught instanceof Error ? err(caught.message) : a.walletNoConnect);
            }
          }}
        >
          {a.connect}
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
          {a.paste}
          <input className="mono" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="G..." />
        </label>
        <button type="submit" className="btn secondary">{a.lookup}</button>
      </form>
      {error ? <p className="form-error">{error}</p> : null}
      {data ? (
        <>
          <div className="tabs" role="tablist">
            <button type="button" className="btn sm" aria-selected={tab === "campaigns"} onClick={() => setTab("campaigns")}>{a.myCampaigns}</button>
            <button type="button" className="btn sm" aria-selected={tab === "sponsored"} onClick={() => setTab("sponsored")}>{a.mySpots}</button>
          </div>
          {tab === "campaigns" ? (
            data.campaigns.length === 0 ? (
              <div className="empty">
                <img src="/brand/isotipo-gradient.png" alt="" width={64} height={53} />
                <h3 className="block-title">{a.noCampaigns}</h3>
                <a className="btn primary" href="/campaigns/new">{a.start}</a>
              </div>
            ) : (
              <div className="stack">
                {data.campaigns.map((campaign) => (
                  <a className="card" key={campaign.slug} href={`/c/${campaign.slug}`} style={{ padding: 16 }}>
                    <b>{campaign.eventName}</b>
                    <div className="small muted">{campaign.isExample ? `${a.exampleData} · ` : ""}{campaign.network}</div>
                  </a>
                ))}
              </div>
            )
          ) : data.sponsorships.length === 0 ? (
            <div className="empty">
              <img src="/brand/isotipo-gradient.png" alt="" width={64} height={53} />
              <h3 className="block-title">{a.noSpots}</h3>
              <a className="btn primary" href="/campaigns">{a.browse}</a>
            </div>
          ) : (
            <div className="stack">
              {data.sponsorships.map((item) => (
                <a className="card" key={item.id} href={`/c/${item.campaignSlug}/spots/${item.spotId}`} style={{ padding: 16 }}>
                  <b>{item.eventName}</b>
                  <div className="small">{item.spotName} · <span className="mono">${item.priceUsdc} USDC</span></div>
                  <span className={`chip ${spotTone(item.status)}`}>{t.campaign.status[item.status] ?? item.status}</span>
                </a>
              ))}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
