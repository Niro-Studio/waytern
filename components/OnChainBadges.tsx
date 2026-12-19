import type { AppDict } from "@/lib/i18n-app";
import type { OnChainBadge, RegistryReputation } from "@/lib/stellar/waytern-registry";

type Copy = AppDict["onchain"];

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

const isOne = (value: string | number) => Number(value) === 1;

function provenCopy(n: number, t: Copy): string {
  return n === 1 ? t.provenOne : fill(t.proven, { n });
}

function sponsoredCopy(n: number, t: Copy): string {
  return n === 1 ? t.sponsoredOne : fill(t.sponsored, { n });
}

function noDisputesCopy(n: number, t: Copy): string {
  return n === 1 ? t.noDisputesOne : fill(t.noDisputes, { n });
}

function verifiedUsdcCopy(amount: string, t: Copy): string {
  return isOne(amount) ? fill(t.verifiedUsdcOne, { amount }) : fill(t.verifiedUsdc, { amount });
}

function detail(badge: OnChainBadge, data: RegistryReputation, t: Copy): string {
  const creator = data.creator;
  const sponsor = data.sponsor;
  switch (badge) {
    case "verified_creator":
    case "proven_track_record":
      return creator ? `${provenCopy(creator.completedMilestones, t)} · ${verifiedUsdcCopy(creator.totalUsdc, t)}` : "";
    case "zero_disputes":
      return creator ? noDisputesCopy(creator.completedMilestones, t) : "";
    case "verified_sponsor":
    case "community_backer":
      return sponsor ? `${sponsoredCopy(sponsor.sponsoredMilestones, t)} · ${verifiedUsdcCopy(sponsor.totalUsdc, t)}` : "";
  }
}

function BadgePill({ badge, data, t }: { badge: OnChainBadge; data: RegistryReputation; t: Copy }) {
  const tipId = `oc-tip-${badge}`;
  const label = t.badges[badge];
  const tip = (
    <span className="oc-tip" role="tooltip" id={tipId}>{detail(badge, data, t)}</span>
  );
  if (data.explorerUrl) {
    return (
      <a
        className="oc-badge"
        href={data.explorerUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-describedby={tipId}
        aria-label={`${label}. ${t.contract}`}
      >
        {label}
        {tip}
      </a>
    );
  }
  return (
    <span className="oc-badge" tabIndex={0} aria-describedby={tipId}>
      {label}
      {tip}
    </span>
  );
}

/**
 * Badges earned from the on-chain waytern-registry counts. Shown only when earned. When the contract is live and the
 * address has no receipts yet, a compact chip says so. Each pill opens the registry contract on Stellar Expert.
 * Not configured or unreachable: renders nothing.
 * Plain markup with no hooks, so server pages and client components can both use it.
 */
export function OnChainBadges({ data, t }: { data: RegistryReputation | null; t: Copy }) {
  if (!data || !data.configured || !data.available) return null;
  if (data.badges.length === 0) {
    const chip = data.explorerUrl ? (
      <a
        className="oc-chip"
        href={data.explorerUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={t.activeHint}
        aria-label={`${t.active}. ${t.contract}`}
      >
        {t.active}
      </a>
    ) : (
      <span className="oc-chip" title={t.activeHint}>{t.active}</span>
    );
    return (
      <div className="oc" role="group" aria-label={t.title}>
        {chip}
      </div>
    );
  }
  return (
    <div className="oc" role="group" aria-label={t.title}>
      {data.badges.map((badge) => (
        <BadgePill key={badge} badge={badge} data={data} t={t} />
      ))}
    </div>
  );
}
