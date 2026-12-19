"use client";

import { SocialPills } from "@/components/Person";
import { socialLinks } from "@/lib/profile-links";
import { useCallback, useEffect, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { CategoryIcon } from "@/components/Icons2";
import { OnChainBadges } from "@/components/OnChainBadges";
import { ProfileForm } from "@/components/ProfileForm";
import { useSession } from "@/components/Session";
import { CountUp } from "@/components/landing/motion";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import type { Category } from "@/lib/categories";
import { milestoneTone, nextActionFor, type MilestoneStatus } from "@/lib/domain/milestones";
import { shortAddress } from "@/lib/stellar/addresses";
import type { RegistryReputation } from "@/lib/stellar/waytern-registry";

type AccountPayload = {
  campaigns: {
    slug: string;
    eventName: string;
    status: "active" | "cancelled";
    locked: boolean;
    isExample: boolean;
    network: string;
    category: Category;
    raised: string;
    total: string;
    percent: number;
    spots: { id: string; name: string; status: string; milestone: MilestoneStatus; priceUsdc: string }[];
  }[];
  resolving: {
    id: string;
    spotName: string;
    priceUsdc: string;
    campaignSlug: string;
    spotId: string;
    eventName: string;
    disputeReason: string | null;
  }[];
  totalSponsoredUsdc: string;
  disputes: {
    id: string;
    campaignSlug: string;
    spotId: string;
    eventName: string;
    spotName: string;
    priceUsdc: string;
    disputeReason: string | null;
    status: "open" | "refunded" | "released";
    role: "sponsor" | "creator";
    txUrl: string | null;
    disputedAt: string | null;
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
  const session = useSession();
  const [lookup, setLookup] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const [data, setData] = useState<AccountPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [cancelSlug, setCancelSlug] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const owner = session.address;
  const [reputation, setReputation] = useState<RegistryReputation | null>(null);

  useEffect(() => {
    if (!owner) {
      setReputation(null);
      return;
    }
    let live = true;
    fetch(`/api/registry/${encodeURIComponent(owner)}`)
      .then((response) => (response.ok ? (response.json() as Promise<RegistryReputation>) : null))
      .then((payload) => {
        if (live) setReputation(payload);
      })
      .catch(() => {
        if (live) setReputation(null);
      });
    return () => {
      live = false;
    };
  }, [owner]);
  const target = viewing ?? owner;
  const mine = Boolean(owner) && target === owner;

  const load = useCallback(
    async (nextAddress: string) => {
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
    },
    [a.loadError, err, toast],
  );

  useEffect(() => {
    if (target) void load(target);
    else setData(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  async function confirmCancel() {
    if (!cancelSlug) return;
    setCancelling(true);
    try {
      const response = await fetch(`/api/campaigns/${cancelSlug}/cancel`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? a.loadError);
      toast.push("success", t.manage.cancelled);
      setCancelSlug(null);
      if (target) await load(target);
    } catch (caught) {
      toast.push("error", caught instanceof Error ? err(caught.message) : a.loadError);
      setCancelSlug(null);
    } finally {
      setCancelling(false);
    }
  }

  const totalRaised = data ? data.campaigns.reduce((sum, campaign) => sum + Number(campaign.raised), 0) : 0;

  return (
    <section className="stack acc">
      {owner ? (
        <div className="row">
          <span className="acc-wallet"><span className="dot" aria-hidden="true" />{a.connectedAs} <span className="mono">{shortAddress(owner)}</span></span>
          {networkName === "testnet" ? <span className="chip testnet"><span className="dot" />{a.testnet}</span> : <span className="chip funded">{a.mainnet}</span>}
          <a className="btn secondary sm" href={`/u/${owner}`}>{t.profile.publicPage}</a>
          <button type="button" className="btn secondary sm" onClick={() => { setViewing(null); void session.signOut(); }}>{t.auth.signOut}</button>
        </div>
      ) : (
        <div className="card acc-signin">
          <h2 className="block-title">{t.accountNew.signInTitle}</h2>
          <p className="muted">{t.accountNew.signInLead}</p>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => void session.signIn()} disabled={session.busy}>
              {session.busy ? t.auth.connecting : t.auth.connect}
            </button>
          </div>
        </div>
      )}

      {owner && mine ? (
        <section className="card acc-profile" aria-labelledby="acc-profile">
          <div className="acc-profile-head">
            <span className="avatar">
              {session.profile?.avatarUrl ? <img src={session.profile.avatarUrl} alt="" /> : (session.profile?.displayName ?? owner).slice(0, 1).toUpperCase()}
            </span>
            <div>
              <h2 id="acc-profile" className="block-title">{session.profile?.displayName ?? t.profile.sectionTitle}</h2>
              {session.profile ? <span className="chip">{t.profile.roles[session.profile.role]}</span> : <p className="muted small">{t.profile.empty}</p>}
              {session.profile?.bio ? <p className="small acc-bio">{session.profile.bio}</p> : null}
              {session.profile ? <SocialPills links={socialLinks(session.profile)} hint={t.profile.visit} /> : null}
              <OnChainBadges data={reputation} t={t.onchain} />
              {session.profile ? <a className="small" href={`/u/${owner}`}>{t.profile.publicPage}</a> : null}
            </div>
            <button type="button" className="btn secondary sm" onClick={() => setEditingProfile((open) => !open)} aria-expanded={editingProfile}>{t.profile.edit}</button>
          </div>
          {editingProfile ? <ProfileForm onDone={() => setEditingProfile(false)} /> : null}
        </section>
      ) : null}

      <details className="acc-other">
        <summary>{t.accountNew.otherWallet}</summary>
        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            const value = lookup.trim();
            if (value) setViewing(value);
          }}
        >
          <label>
            {a.paste}
            <input className="mono" value={lookup} onChange={(event) => setLookup(event.target.value)} placeholder="G..." />
          </label>
          <button type="submit" className="btn secondary">{a.lookup}</button>
        </form>
        <p className="small muted">{t.accountNew.otherWalletNote}</p>
      </details>
      {viewing && viewing !== owner ? (
        <div className="row">
          <span className="chip example">{t.accountNew.viewingOther}: <span className="mono">{shortAddress(viewing)}</span></span>
          <button type="button" className="btn secondary sm" onClick={() => { setViewing(null); setLookup(""); }}>{t.accountNew.backToMine}</button>
        </div>
      ) : null}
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
            {data.sponsorships.length > 0 ? (
              <div>
                <dt>{a.summaryTotalSponsored}</dt>
                <dd><CountUp value={Number(data.totalSponsoredUsdc)} prefix="$" decimals={2} locale={locale} /> <small>USDC</small></dd>
              </div>
            ) : null}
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
                {data.campaigns.map((campaign) => {
                  const cancelled = campaign.status === "cancelled";
                  return (
                    <div className={`card acc-card${cancelled ? " is-cancelled" : ""}`} key={campaign.slug}>
                      <a className="acc-card-link" href={`/c/${campaign.slug}`}>
                        <div className="acc-card-head">
                          <span className="acc-ic"><CategoryIcon category={campaign.category} size={20} /></span>
                          <div>
                            <b>{campaign.eventName}</b>
                            <div className="small muted">{campaign.isExample ? `${a.exampleData} · ` : ""}{common.categories[campaign.category]} · {campaign.network}</div>
                          </div>
                          {cancelled ? <span className="chip muted">{t.manage.cancelledChip}</span> : null}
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
                      {mine && !cancelled ? (
                        <div className="acc-actions">
                          <a className="btn secondary sm" href={`/campaigns/${campaign.slug}/edit`}>{t.manage.edit}</a>
                          <span className="acc-tip" title={campaign.locked ? t.manage.lockedTip : undefined}>
                            <button
                              type="button"
                              className="btn secondary sm danger"
                              disabled={campaign.locked}
                              aria-describedby={campaign.locked ? `lock-${campaign.slug}` : undefined}
                              onClick={() => setCancelSlug(campaign.slug)}
                            >
                              {t.manage.cancel}
                            </button>
                            {campaign.locked ? <span id={`lock-${campaign.slug}`} className="sr-only">{t.manage.lockedTip}</span> : null}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {data.resolving?.length ? (
            <section className="acc-section" aria-labelledby="acc-resolve">
              <h2 id="acc-resolve">{a.resolveTitle}</h2>
              <div className="acc-list">
                {data.resolving.map((item) => (
                  <a className="card acc-card" key={item.id} href={`/c/${item.campaignSlug}/spots/${item.spotId}`}>
                    <b>{item.eventName}</b>
                    <div className="small">{item.spotName} · <span className="mono">${item.priceUsdc} USDC</span></div>
                    {item.disputeReason ? <div className="small muted">{item.disputeReason}</div> : null}
                    <div className="acc-badges">
                      <span className="chip funded acc-need-chip">{a.needsAction}: {a.actions.resolve}</span>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          {data.disputes?.length ? (
            <section className="acc-section" aria-labelledby="acc-disputes">
              <h2 id="acc-disputes">{a.disputesTitle}</h2>
              <p className="small muted">{a.disputesLead}</p>
              <div className="acc-list">
                {data.disputes.map((item) => (
                  <div className="card acc-card" key={item.id}>
                    <a className="acc-card-link" href={`/c/${item.campaignSlug}/spots/${item.spotId}`}>
                      <b>{item.eventName}</b>
                      <div className="small">{item.spotName} · <span className="mono">${item.priceUsdc} USDC</span></div>
                      <div className="small muted">{a.disputeReasonLabel}: {item.disputeReason ?? a.disputeNoReason}</div>
                      <div className="acc-badges">
                        <span className={`chip ${item.status === "open" ? "funded" : "muted"}`}>{a.disputeStatus[item.status]}</span>
                        <span className="chip example">{item.role === "sponsor" ? a.disputeAsSponsor : a.disputeAsCreator}</span>
                      </div>
                    </a>
                    {item.txUrl ? (
                      <div className="acc-actions">
                        <a className="small" href={item.txUrl} target="_blank" rel="noopener noreferrer">{a.disputeTx}</a>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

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

      <Modal
        open={Boolean(cancelSlug)}
        labelledBy="cancel-title"
        busy={cancelling}
        onClose={() => { if (!cancelling) setCancelSlug(null); }}
      >
        <h2 id="cancel-title" className="block-title">{t.manage.cancelTitle}</h2>
        <p className="muted">{t.manage.cancelBody}</p>
        <div className="dm-actions">
          <button type="button" className="btn secondary" onClick={() => setCancelSlug(null)} disabled={cancelling}>{t.manage.keep}</button>
          <button type="button" className="btn primary danger" onClick={() => void confirmCancel()} disabled={cancelling}>{t.manage.cancelConfirm}</button>
        </div>
      </Modal>
    </section>
  );
}
