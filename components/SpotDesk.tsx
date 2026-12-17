"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SpotIcon } from "@/components/icons";
import type { CampaignView, SpotView } from "@/lib/domain/queries";
import { useI18n, fill } from "@/components/I18n";
import { CategoryIcon } from "@/components/Icons2";
import { isTravel } from "@/lib/categories";
import { formatUtc } from "@/lib/format";
import { SPONSORING_PREVIEW_NOTE, spotTone } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter, signWithFreighter } from "@/components/wallet";

type NetworkProps = {
  name: "testnet" | "mainnet";
  passphrase: string;
  usdcCode: string;
  usdcIssuer: string;
};

type ActionName = "deploy" | "fund" | "evidence" | "approve" | "release";

function previewClosed(error: { code?: string; message: string }) {
  return error.code === "ESCROW_NOT_CONFIGURED" || error.message === SPONSORING_PREVIEW_NOTE;
}

export function SpotDesk({
  campaign,
  spot,
  network,
  escrowConfigured,
}: {
  campaign: CampaignView;
  spot: SpotView;
  network: NetworkProps;
  escrowConfigured: boolean;
}) {
  const router = useRouter();
  const { t, locale, err } = useI18n();
  const d = t.desk;
  const travel = isTravel(campaign.category);
  const conditionText = spot.releaseCondition ?? campaign.releaseCondition ?? "";
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState(spot.sponsorship?.evidenceUrl ?? campaign.evidenceUrl ?? "");
  const [sponsorName, setSponsorName] = useState("");
  const [sponsorUrl, setSponsorUrl] = useState("");
  const [sponsorLogoUrl, setSponsorLogoUrl] = useState("");
  const [hashes, setHashes] = useState<{ action: string; hash: string; explorerUrl: string }[]>([]);

  const sponsorship = spot.sponsorship;
  const transactionRows = useMemo(() => {
    const rows = [
      ...hashes,
      ...spot.transactions.map((tx) => ({ action: tx.operation, hash: tx.hash, explorerUrl: tx.explorerUrl })),
    ];
    const seen = new Set<string>();
    return rows.filter((row) => {
      if (seen.has(row.hash)) return false;
      seen.add(row.hash);
      return true;
    });
  }, [hashes, spot.transactions]);
  const isSponsor = Boolean(address && sponsorship && address === sponsorship.sponsorAddress);
  const isBuilder = Boolean(address && address === campaign.builderAddress);

  async function connect() {
    setError(null);
    try {
      setAddress(await connectFreighter(network.name));
    } catch (caught) {
      setError({ message: caught instanceof Error ? caught.message : d.walletNoConnect });
    }
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      router.refresh();
    } catch (caught) {
      const coded = caught as Error & { code?: string };
      if (coded.code && previewClosed({ code: coded.code, message: coded.message })) console.info(coded.code);
      setError({ code: coded.code, message: coded.message });
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!address) return;
    if (!escrowConfigured) {
      console.info("ESCROW_NOT_CONFIGURED");
      return;
    }
    await run(async () => {
      let sponsorshipId = sponsorship?.id;
      if (!sponsorshipId || spot.status === "available") {
        const reserved = await postJson(`/api/spots/${spot.id}/reserve`, {
          sponsorAddress: address,
          sponsorName: sponsorName.trim() || undefined,
          sponsorUrl: sponsorUrl.trim() || undefined,
          sponsorLogoUrl: sponsorLogoUrl.trim() || undefined,
        });
        sponsorshipId = String(reserved.sponsorshipId);
      }
      if (!sponsorshipId) throw new Error(d.notCreated);
      if (!sponsorship?.escrowContractId) {
        await signStep(sponsorshipId, "deploy", address);
      }
      await signStep(sponsorshipId, "fund", address);
      setNotice(d.funded);
    });
  }

  async function signStep(sponsorshipId: string, action: ActionName, signer: string, extra?: { evidenceUrl?: string }) {
    try {
      const prepared = await postJson(`/api/sponsorships/${sponsorshipId}/prepare`, {
        signer,
        action,
        evidenceUrl: extra?.evidenceUrl,
      });
      const signedXdr = await signWithFreighter(String(prepared.unsignedXdr), signer, network.passphrase, network.name);
      const submitted = await postJson(`/api/sponsorships/${sponsorshipId}/submit`, { signer, action, signedXdr });
      setHashes((current) => [
        { action, hash: String(submitted.hash), explorerUrl: String(submitted.explorerUrl) },
        ...current,
      ]);
    } catch (caught) {
      const coded = caught as Error & { code?: string };
      if (!coded.code) {
        await postJson(`/api/sponsorships/${sponsorshipId}/cancel`, { signer, step: action }).catch(() => undefined);
        throw new Error(
          action === "deploy"
            ? d.cancelledDeploy
            : d.cancelledOther,
        );
      }
      if ((coded.code === "ACCOUNT_NOT_FOUND" || coded.code === "INSUFFICIENT_XLM") && action === "deploy") {
        await postJson(`/api/sponsorships/${sponsorshipId}/cancel`, { signer, step: "deploy" }).catch(() => undefined);
      }
      throw caught;
    }
  }

  const tone = spotTone(spot.status);
  const step = !address ? 1 : spot.status === "disbursed" ? 3 : 2;

  return (
    <section className="box stack">
      <h3>{travel ? d.title : d.titleMilestone}</h3>
      <p className="small muted" style={{ margin: 0 }}>{travel ? d.sub : d.subOther}</p>
      <div className="pills">
        <span className={`chip ${tone}`}>{t.campaign.status[spot.status] ?? spot.status}</span>
        {campaign.isExample ? <span className="chip example">{d.example}</span> : network.name === "testnet" ? <span className="chip testnet"><span className="dot" />{d.testnet}</span> : null}
      </div>
      <div className="sel-spot">
        <span className="ic">{travel ? <SpotIcon name={spot.name} /> : <CategoryIcon category={campaign.category} size={20} />}</span>
        <div>
          <div className="eyebrow">{travel ? d.spot : d.milestone} {String(spot.sortOrder + 1).padStart(2, "0")}{travel ? ` · ${spot.name}` : ""}</div>
          <b>{travel ? spot.covers : spot.name}</b>
        </div>
        <span className="mono">${spot.priceUsdc}</span>
      </div>
      {travel ? <p className="gets">{d.sponsorGets} {spot.sponsorGets}</p> : <p className="gets">{conditionText}</p>}
      <p className="fine" style={{ marginTop: 0 }}>{travel ? d.recognition : d.recognitionOther}</p>
      <ol className="tl">
        <li className={step === 1 ? "on" : ""}>
          <span className="n">1</span>
          <div><b>{d.step1}</b><span>{fill(d.step1Sub, { network: network.name })}</span></div>
        </li>
        <li className={step === 2 ? "on" : ""}>
          <span className="n">2</span>
          <div><b>{d.step2}</b><span>{fill(d.step2Sub, { amount: `$${spot.priceUsdc}`, asset: `${network.name === "testnet" ? d.step2Test : ""}${network.usdcCode}` })}</span></div>
        </li>
        <li className={step === 3 ? "on" : ""}>
          <span className="n">3</span>
          <div><b>{d.step3}</b><span>{d.step3Sub}</span></div>
        </li>
      </ol>

      {!escrowConfigured ? <p className="info">{d.previewClosed}</p> : null}

      {!address ? (
        <div className="stack">
          <button type="button" className="btn primary lg block" onClick={connect}>{d.connectSponsor}</button>
          <InstallFreighter />
        </div>
      ) : <p className="mono">{d.connected} {shortAddress(address)}</p>}

      {address && spot.status === "available" ? (
        <div className="form-grid">
          <label>
            {d.nameOn}
            <input value={sponsorName} maxLength={80} placeholder={d.namePlaceholder} onChange={(event) => setSponsorName(event.target.value)} />
          </label>
          <label>
            {d.siteUrl}
            <input value={sponsorUrl} type="url" placeholder="https://" onChange={(event) => setSponsorUrl(event.target.value)} />
          </label>
          <label>
            {d.logoUrl}
            <input value={sponsorLogoUrl} type="url" placeholder="https://" onChange={(event) => setSponsorLogoUrl(event.target.value)} />
          </label>
        </div>
      ) : null}

      {address && (spot.status === "available" || (isSponsor && spot.status === "pending")) ? (
        <button type="button" className="btn primary lg block" disabled={busy} onClick={pay}>
          {busy ? d.waiting : spot.status === "pending" ? d.continueSigning : fill(d.fund, { amount: spot.priceUsdc })}
        </button>
      ) : null}

      {address && (spot.status === "funded" || spot.status === "approved") ? (
        <p className="small">{d.held}{transactionRows[0] ? <> · <a className="hash" href={transactionRows[0].explorerUrl}>{transactionRows[0].hash.slice(0, 4)}…{transactionRows[0].hash.slice(-4)}</a></> : null}</p>
      ) : null}

      {address && isSponsor && spot.status === "pending" ? (
        <button
          type="button"
          className="btn secondary block"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (!sponsorship) return;
              const result = await postJson(`/api/sponsorships/${sponsorship.id}/cancel`, {
                signer: address,
                step: sponsorship.escrowContractId ? "fund" : "deploy",
              });
              setNotice(
                result.releasedReservation
                  ? d.cancelledAvailable
                  : d.cancelledPending,
              );
            })
          }
        >
          {d.cancelSignature}
        </button>
      ) : null}

      {address && isBuilder && spot.status === "funded" && sponsorship ? (
        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await signStep(sponsorship.id, "evidence", address, { evidenceUrl });
              setNotice(d.evidenceSubmitted);
            });
          }}
        >
          <label>
            {d.evidenceUrl}
            <input value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} type="url" required />
          </label>
          <button type="submit" className="btn primary" disabled={busy}>{d.signEvidence}</button>
        </form>
      ) : null}

      {address && isSponsor && spot.status === "funded" && sponsorship?.evidenceUrl ? (
        <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => {
          await signStep(sponsorship.id, "approve", address);
          setNotice(d.approved);
        })}>
          {d.approve}
        </button>
      ) : null}

      {address && isSponsor && spot.status === "approved" && sponsorship ? (
        <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => {
          await signStep(sponsorship.id, "release", address);
          setNotice(d.disbursed);
        })}>
          {d.release}
        </button>
      ) : null}

      {sponsorship?.evidenceUrl ? <p>{d.evidence} <a href={sponsorship.evidenceUrl}>{sponsorship.evidenceUrl}</a></p> : null}
      {network.name === "testnet" ? <p className="fine">{d.testnetOnly}</p> : null}
      {error && !( !escrowConfigured && previewClosed(error) ) ? (
        <p className={previewClosed(error) ? "info" : "form-error"}>
          {error.code && !previewClosed(error) ? <strong className="mono">{error.code}. </strong> : null}
          {previewClosed(error) ? d.previewClosed : err(error.message)}
        </p>
      ) : null}
      {notice ? <p className="ok">{notice}</p> : null}

      <dl>
        <dt>{d.amount}</dt>
        <dd className="amount">{spot.priceUsdc} {network.usdcCode}</dd>
        <dt>{d.network}</dt>
        <dd>{network.name}</dd>
        <dt>{d.passphrase}</dt>
        <dd className="mono">{network.passphrase}</dd>
        <dt>{d.issuer}</dt>
        <dd className="mono">{network.usdcIssuer}</dd>
        <dt>{d.condition}</dt>
        <dd>{conditionText}</dd>
        <dt>{d.destination}</dt>
        <dd className="mono">{campaign.builderName}<br />{campaign.builderAddress}</dd>
        <dt>{d.approver}</dt>
        <dd>{sponsorship ? <span className="mono">{shortAddress(sponsorship.approverAddress)}</span> : d.approverDefault}</dd>
        <dt>{d.releaseSigner}</dt>
        <dd>{sponsorship ? <span className="mono">{shortAddress(sponsorship.releaseSignerAddress)}</span> : d.releaseSignerDefault}</dd>
        <dt>{d.resolver}</dt>
        <dd className="mono">{sponsorship ? shortAddress(sponsorship.disputeResolverAddress) : d.resolverDefault}</dd>
        <dt>{d.escrowLabel}</dt>
        <dd className="mono">{sponsorship?.escrowContractId ?? d.escrowDefault}</dd>
        {sponsorship ? (
          <>
            <dt>{d.reservedUntil}</dt>
            <dd>{formatUtc(sponsorship.reservedUntil, locale)}</dd>
          </>
        ) : null}
      </dl>

      <h3>{d.transactions}</h3>
      {transactionRows.length === 0 ? (
        <p className="muted">{d.noTransactions}</p>
      ) : (
        <ul className="activity">
          {transactionRows.map((tx) => (
            <li key={tx.hash}>
              <span>{tx.action}</span>{" "}
              <a className="hash" href={tx.explorerUrl}>{tx.hash.slice(0, 10)}…{tx.hash.slice(-6)}</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function postJson(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as { error?: { code?: string; message?: string } };
  if (!response.ok) {
    const error = new Error(payload.error?.message ?? "The request failed.") as Error & { code?: string };
    error.code = payload.error?.code;
    throw error;
  }
  return payload as Record<string, unknown>;
}
