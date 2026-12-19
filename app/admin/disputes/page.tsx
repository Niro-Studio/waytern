import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AdminSignIn, AdminSignOut } from "@/components/admin/AdminSession";
import { LocalDate } from "@/components/LocalDate";
import { getNetworkName } from "@/lib/config";
import { ADMIN_COOKIE, isAdminConfigured, readAdminToken } from "@/lib/admin/disputes-auth";
import { getDb } from "@/lib/db/client";
import { loadAdminDisputes, type AdminDispute } from "@/lib/domain/admin-disputes";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { shortAddress } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].admin;
  return { title: t.metaTitle, robots: { index: false, follow: false } };
}

function External({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function safeHttp(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default async function AdminDisputesPage() {
  // Switched off: behave as if the page does not exist.
  if (!isAdminConfigured()) notFound();
  const lang = await getLang();
  const t = APP[lang].admin;
  const locale = lang === "es" ? "es" : "en";
  const signedIn = readAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);

  if (!signedIn) {
    return (
      <main className="ap form-shell adm">
        <p className="lp2-mono">[ {t.eyebrow} ]</p>
        <h1 className="ap-title">{t.title}</h1>
        <AdminSignIn
          labels={{
            title: t.signInTitle,
            lead: t.signInLead,
            secretLabel: t.secretLabel,
            signIn: t.signIn,
            signingIn: t.signingIn,
            wrongSecret: t.wrongSecret,
            tooMany: t.tooMany,
            genericError: t.genericError,
          }}
        />
      </main>
    );
  }

  const data = await loadAdminDisputes(getDb(), getNetworkName());

  const Row = ({ item, resolved }: { item: AdminDispute; resolved: boolean }) => {
    const evidence = safeHttp(item.evidenceUrl);
    return (
      <li className={`card adm-item${resolved ? " is-resolved" : ""}`}>
        <div className="adm-item-head">
          <div>
            <b>{item.campaignTitle}</b>
            <div className="small muted">
              {t.spot}: {item.spotName}
            </div>
          </div>
          <span className="adm-amount mono">${item.priceUsdc} USDC</span>
        </div>
        <p className="small">
          <span className="muted">{t.reason}: </span>
          {item.disputeReason ?? t.noReason}
        </p>
        <dl className="adm-facts">
          <div>
            <dt>{t.evidence}</dt>
            <dd>{evidence ? <External href={evidence}>{evidence}</External> : <span className="muted">{t.noEvidence}</span>}</dd>
          </div>
          <div>
            <dt>{t.creator}</dt>
            <dd className="mono" title={item.creatorAddress}>
              {shortAddress(item.creatorAddress)}
            </dd>
          </div>
          <div>
            <dt>{t.sponsor}</dt>
            <dd className="mono" title={item.sponsorAddress}>
              {shortAddress(item.sponsorAddress)}
            </dd>
          </div>
          <div>
            <dt>{t.resolver}</dt>
            <dd className="mono" title={item.resolverAddress}>
              {shortAddress(item.resolverAddress)}
            </dd>
          </div>
          <div>
            <dt>{t.escrow}</dt>
            <dd className="mono">
              {item.escrowUrl && item.escrowContractId ? <External href={item.escrowUrl}>{shortAddress(item.escrowContractId)}</External> : <span className="muted">{t.notRecorded}</span>}
            </dd>
          </div>
          <div>
            <dt>{t.disputeTx}</dt>
            <dd className="mono">
              {item.disputeTxUrl && item.disputeTxHash ? <External href={item.disputeTxUrl}>{shortAddress(item.disputeTxHash)}</External> : <span className="muted">{t.notRecorded}</span>}
            </dd>
          </div>
          <div>
            <dt>{t.openedAt}</dt>
            <dd>
              <LocalDate iso={item.disputedAt} locale={locale} time />
            </dd>
          </div>
          {resolved ? (
            <>
              <div>
                <dt>{t.outcome}</dt>
                <dd>
                  <span className={`chip ${item.resolution === "refund" ? "muted" : "released"}`}>
                    {item.resolution === "refund" ? t.outcomeRefund : t.outcomeRelease}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{t.resolvedAt}</dt>
                <dd>{item.resolvedAt ? <LocalDate iso={item.resolvedAt} locale={locale} time /> : <span className="muted">{t.notRecorded}</span>}</dd>
              </div>
              <div>
                <dt>{t.resolveTx}</dt>
                <dd className="mono">
                  {item.resolveTxUrl && item.resolveTxHash ? <External href={item.resolveTxUrl}>{shortAddress(item.resolveTxHash)}</External> : <span className="muted">{t.notRecorded}</span>}
                </dd>
              </div>
            </>
          ) : null}
        </dl>
        <div className="adm-actions">
          <a
            className={resolved ? "btn secondary sm" : "btn primary sm"}
            href={`/c/${item.campaignSlug}?spot=${item.spotId}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {resolved ? t.viewSpot : t.openSpot}
          </a>
          {resolved ? null : <span className="small muted">{t.openSpotHint}</span>}
        </div>
      </li>
    );
  };

  return (
    <main className="ap form-shell adm">
      <div className="adm-top">
        <div>
          <p className="lp2-mono">[ {t.eyebrow} ]</p>
          <h1 className="ap-title">{t.title}</h1>
        </div>
        <div className="adm-session">
          <span className="chip example">
            {t.network}: {data.network}
          </span>
          <AdminSignOut label={t.signOut} busyLabel={t.signingOut} />
        </div>
      </div>
      <p className="ap-lead">{t.lead}</p>

      <dl className="acc-summary">
        <div>
          <dt>{t.kpiOpen}</dt>
          <dd>{data.openCount}</dd>
        </div>
        <div>
          <dt>{t.kpiInDispute}</dt>
          <dd>
            ${data.inDisputeUsdc} <small>USDC</small>
          </dd>
        </div>
        <div>
          <dt>{t.kpiResolved}</dt>
          <dd>{data.resolvedCount}</dd>
        </div>
      </dl>

      <section className="acc-section" aria-labelledby="adm-open">
        <h2 id="adm-open">{t.openTitle}</h2>
        <p className="small muted">{t.openLead}</p>
        {data.open.length === 0 ? (
          <p className="card adm-empty">{t.openEmpty}</p>
        ) : (
          <ul className="adm-list">
            {data.open.map((item) => (
              <Row key={item.id} item={item} resolved={false} />
            ))}
          </ul>
        )}
      </section>

      <section className="acc-section" aria-labelledby="adm-resolved">
        <h2 id="adm-resolved">{t.resolvedTitle}</h2>
        <p className="small muted">{t.resolvedLead}</p>
        {data.resolved.length === 0 ? (
          <p className="card adm-empty">{t.resolvedEmpty}</p>
        ) : (
          <ul className="adm-list">
            {data.resolved.map((item) => (
              <Row key={item.id} item={item} resolved />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
