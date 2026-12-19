import type { AppDict } from "@/lib/i18n-app";
import type { RegistryReputation } from "@/lib/stellar/waytern-registry";

type Copy = AppDict["onchain"];

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

function detail(badge: RegistryReputation["badges"][number], data: RegistryReputation, t: Copy): string {
  const creator = data.creator;
  const sponsor = data.sponsor;
  switch (badge) {
    case "verified_creator":
    case "proven_track_record":
      return creator ? `${fill(t.proven, { n: creator.completedMilestones })} · ${fill(t.verifiedUsdc, { amount: creator.totalUsdc })}` : "";
    case "zero_disputes":
      return creator ? fill(t.noDisputes, { n: creator.completedMilestones }) : "";
    case "verified_sponsor":
    case "community_backer":
      return sponsor ? `${fill(t.sponsored, { n: sponsor.sponsoredMilestones })} · ${fill(t.verifiedUsdc, { amount: sponsor.totalUsdc })}` : "";
  }
}

/**
 * Badges earned from the on-chain waytern-registry counts. Shown only when earned. When the contract is live and the
 * address has no receipts yet, a compact chip says so. Not configured or unreachable: renders nothing.
 * Plain markup with no hooks, so server pages and client components can both use it.
 */
export function OnChainBadges({ data, t }: { data: RegistryReputation | null; t: Copy }) {
  if (!data || !data.configured || !data.available) return null;
  const link = data.explorerUrl ? (
    <a className="oc-link" href={data.explorerUrl} target="_blank" rel="noopener noreferrer">{t.contract}</a>
  ) : null;
  if (data.badges.length === 0) {
    return (
      <div className="oc" role="group" aria-label={t.title}>
        <span className="oc-chip" title={t.activeHint}>{t.active}</span>
        {link}
      </div>
    );
  }
  return (
    <div className="oc" role="group" aria-label={t.title}>
      {data.badges.map((badge) => (
        <span className="oc-badge" key={badge} tabIndex={0} aria-describedby={`oc-tip-${badge}`}>
          {t.badges[badge]}
          <span className="oc-tip" role="tooltip" id={`oc-tip-${badge}`}>{detail(badge, data, t)}</span>
        </span>
      ))}
      {link}
    </div>
  );
}
