"use client";

import { useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { CategoryIcon } from "@/components/Icons2";
import { InstallFreighter } from "@/components/InstallFreighter";
import { CountUp } from "@/components/landing/motion";
import { useToast } from "@/components/Toast";
import { connectFreighter } from "@/components/wallet";
import type { Category } from "@/lib/categories";
import { milestoneTone, nextActionFor, type MilestoneStatus } from "@/lib/domain/milestones";
import { shortAddress } from "@/lib/stellar/addresses";

type AccountPayload = {
  campaigns: {
    slug: string;
    eventName: string;
    isExample: boolean;
    network: string;
    category: Category;
    raised: string;
    total: string;
    percent: number;
    spots: { id: string; name: string; status: string; milestone: MilestoneStatus; priceUsdc: string }[];
  }[];
  sponsorships: {
    id: string;
    status: string;
    spotName: string;
    priceUsdc: string;
    campaignSlug: string;
    spotId: string;
    eventName: string;
    escrowMode: "single" | "multi";
    milestone: MilestoneStatus;
  }[];
};

export function AccountDesk({ networkName }: { networkName: "testnet" | "mainnet" }) {
  const { t, err, locale, common } = useI18n();
  const a = t.account;
  const toast = useToast();
  const [address, setAddress] = useState("");
  const [data, setData] = useState<AccountPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(nextAddress: string) {
    setError(null);
    const response = await fetch(`/api/account?address=${encodeURIComponent(nextAddress)}`);
    const payload = (await response.json()) as AccountPayload & { error?: { message: string } };
    if (!response.ok) {
      setData(null);
      const message = err(payload.error?.message ?? a.loadError);
      setError(message);
      toast.push("error", message);
      return;
    }
    setData(payload);
  }

  const totalRaised = data ? data.campaigns.reduce((sum, campaign) => sum + Number(campaign.raised), 0) : 0;

  return (
    <section className="stack acc">
      {address ? (
        <div className="row">
          <span className="acc-wallet"><span className="dot" aria-hidden="true" />{a.connectedAs} <span className="mono">{shortAddress(address)}</span></span>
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
              toast.push("success", t.toast.walletConnected);
              await load(connected);
            } catch (caught) {
              const message = caught instanceof Error ? err(caught.message) : a.walletNoConnect;
              setError(message);
              toast.push("error", message);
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
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {data ? (
        <>
          <dl className="acc-summary" aria-label={a.summary}>
            <div>
              <dt>{a.summaryCampaigns}</dt>
              <dd><CountUp value={data.campaigns.length} locale={locale} /></dd>
            </div>
            <div>
              <dt>{a.summaryRaised}</dt>
              <dd><CountUp value={totalRaised} prefix="$" decimals={2} locale={locale} /> <small>USDC</small></dd>
            </div>
            <div>
              <dt>{a.summarySponsored}</dt>
              <dd><CountUp value={data.sponsorships.length} locale={locale} /></dd>
            </div>
          </dl>

          <section className="acc-section" aria-labelledby="acc-campaigns">
            <h2 id="acc-campaigns">{a.myCampaigns}</h2>
            {data.campaigns.length === 0 ? (
              <div className="empty">
                <img src="/brand/isotipo-gradient.png" alt="" width={64} height={53} />
                <h3 className="block-title">{a.noCampaigns}</h3>
                <p className="muted">{a.emptyCampaignsBody}</p>
                <a className="btn primary" href="/campaigns/new">{a.start}</a>
              </div>
            ) : (
              <div className="acc-list">
                {data.campaigns.map((campaign) => (
                  <a className="card acc-card" key={campaign.slug} href={`/c/${campaign.slug}`}>
                    <div className="acc-card-head">
                      <span className="acc-ic"><CategoryIcon category={campaign.category} size={20} /></span>
                      <div>
                        <b>{campaign.eventName}</b>
                        <div className="small muted">{campaign.isExample ? `${a.exampleData} · ` : ""}{common.categories[campaign.category]} · {campaign.network}</div>
                      </div>
                    </div>
                    <div className="small">{fill(a.raisedOf, { raised: `$${campaign.raised}`, total: `$${campaign.total}` })}</div>
                    <div className="bar" role="img" aria-label={fill(a.raisedOf, { raised: campaign.raised, total: campaign.total })}>
                      <i style={{ width: `${Math.min(campaign.percent, 100)}%` }} />
                    </div>
                    <ul className="acc-badges" aria-label={a.milestones}>
                      {campaign.spots.map((spot) => {
                        const action = nextActionFor(spot.milestone, "builder");
                        return (
                          <li key={spot.id} className={`chip ${milestoneTone(spot.milestone)}`}>
                            {spot.name} · {t.campaign.ms[spot.milestone] ?? spot.status}
                            {action ? <b className="acc-need"> · {a.actions[action]}</b> : null}
                          </li>
                        );
                      })}
                    </ul>
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="acc-section" aria-labelledby="acc-spots">
            <h2 id="acc-spots">{a.mySpots}</h2>
            {data.sponsorships.length === 0 ? (
              <div className="empty">
                <img src="/brand/isotipo-gradient.png" alt="" width={64} height={53} />
                <h3 className="block-title">{a.noSpots}</h3>
                <p className="muted">{a.emptySpotsBody}</p>
                <a className="btn primary" href="/campaigns">{a.browse}</a>
              </div>
            ) : (
              <div className="acc-list">
                {data.sponsorships.map((item) => {
                  const live = ["pending", "funded", "approved", "disbursed"].includes(item.status);
                  const action = live ? nextActionFor(item.milestone, "sponsor") : null;
                  return (
                    <a className="card acc-card" key={item.id} href={`/c/${item.campaignSlug}/spots/${item.spotId}`}>
                      <b>{item.eventName}</b>
                      <div className="small">{item.spotName} · <span className="mono">${item.priceUsdc} USDC</span></div>
                      <div className="acc-badges">
                        <span className={`chip ${live ? milestoneTone(item.milestone) : "muted"}`}>{live ? t.campaign.ms[item.milestone] ?? item.status : t.campaign.status[item.status] ?? item.status}</span>
                        {item.escrowMode === "multi" ? <span className="chip example">{a.fullTag}</span> : null}
                        {action ? <span className="chip funded acc-need-chip">{a.needsAction}: {a.actions[action]}</span> : null}
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}
