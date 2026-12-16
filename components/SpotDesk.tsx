"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SpotIcon } from "@/components/icons";
import type { CampaignView, SpotView } from "@/lib/domain/queries";
import { formatUtc } from "@/lib/format";
import { RECOGNITION_NOTE, SPONSORING_PREVIEW_NOTE, spotLabel, spotTone } from "@/lib/present";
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
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState(spot.sponsorship?.evidenceUrl ?? campaign.evidenceUrl);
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
      setError({ message: caught instanceof Error ? caught.message : "The wallet did not connect." });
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
      if (coded.code && previewClosed({ code: coded.code, message: coded.message })) console.error(coded.code);
      setError({ code: coded.code, message: coded.message });
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!address) return;
    if (!escrowConfigured) {
      console.error("ESCROW_NOT_CONFIGURED");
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
      if (!sponsorshipId) throw new Error("The reservation was not created.");
      if (!sponsorship?.escrowContractId) {
        await signStep(sponsorshipId, "deploy", address);
      }
      await signStep(sponsorshipId, "fund", address);
      setNotice("Funded. The builder can now submit the acceptance link.");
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
            ? "Signature cancelled. The spot was released and was not marked funded."
            : "Signature cancelled. Nothing was marked funded or disbursed.",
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
      <h3>Sponsor a spot</h3>
      <p className="small muted" style={{ margin: 0 }}>You pay for one specific part of the trip.</p>
      <div className="pills">
        <span className={`chip ${tone}`}>{spotLabel(spot.status)}</span>
        {campaign.isExample ? <span className="chip example">Example data</span> : network.name === "testnet" ? <span className="chip testnet"><span className="dot" />Testnet</span> : null}
      </div>
      <div className="sel-spot">
        <span className="ic"><SpotIcon name={spot.name} /></span>
        <div>
          <div className="eyebrow">Spot {String(spot.sortOrder + 1).padStart(2, "0")} · {spot.name}</div>
          <b>{spot.covers}</b>
        </div>
        <span className="mono">${spot.priceUsdc}</span>
      </div>
      <p className="gets">Sponsor gets: {spot.sponsorGets}</p>
      <p className="fine" style={{ marginTop: 0 }}>{RECOGNITION_NOTE}</p>
      <ol className="tl">
        <li className={step === 1 ? "on" : ""}>
          <span className="n">1</span>
          <div><b>Connect Freighter</b><span>Stellar {network.name} wallet</span></div>
        </li>
        <li className={step === 2 ? "on" : ""}>
          <span className="n">2</span>
          <div><b>Fund the escrow</b><span>${spot.priceUsdc} {network.name === "testnet" ? "test " : ""}{network.usdcCode} to the contract</span></div>
        </li>
        <li className={step === 3 ? "on" : ""}>
          <span className="n">3</span>
          <div><b>Released on proof</b><span>Follow it on Stellar Expert</span></div>
        </li>
      </ol>

      {!escrowConfigured ? <p className="info">{SPONSORING_PREVIEW_NOTE}</p> : null}

      {!address ? (
        <div className="stack">
          <button type="button" className="btn primary lg block" onClick={connect}>Connect wallet to sponsor</button>
          <InstallFreighter />
        </div>
      ) : <p className="mono">Connected {shortAddress(address)}</p>}

      {address && spot.status === "available" ? (
        <div className="form-grid">
          <label>
            Name on the campaign
            <input value={sponsorName} maxLength={80} placeholder="How you'll be listed" onChange={(event) => setSponsorName(event.target.value)} />
          </label>
          <label>
            Site URL
            <input value={sponsorUrl} type="url" placeholder="https://" onChange={(event) => setSponsorUrl(event.target.value)} />
          </label>
          <label>
            Logo URL
            <input value={sponsorLogoUrl} type="url" placeholder="https://" onChange={(event) => setSponsorLogoUrl(event.target.value)} />
          </label>
        </div>
      ) : null}

      {address && (spot.status === "available" || (isSponsor && spot.status === "pending")) ? (
        <button type="button" className="btn primary lg block" disabled={busy} onClick={pay}>
          {busy ? "Waiting for signatures…" : spot.status === "pending" ? "Continue signing" : `Fund $${spot.priceUsdc} USDC`}
        </button>
      ) : null}

      {address && (spot.status === "funded" || spot.status === "approved") ? (
        <p className="small">Held in escrow{transactionRows[0] ? <> · <a className="hash" href={transactionRows[0].explorerUrl}>{transactionRows[0].hash.slice(0, 4)}…{transactionRows[0].hash.slice(-4)}</a></> : null}</p>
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
                  ? "Signature cancelled. The spot is available again and was not marked funded."
                  : "Signature cancelled. The reservation stays pending and was not marked funded.",
              );
            })
          }
        >
          Cancel signature
        </button>
      ) : null}

      {address && isBuilder && spot.status === "funded" && sponsorship ? (
        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await signStep(sponsorship.id, "evidence", address, { evidenceUrl });
              setNotice("Evidence submitted. The sponsor can approve it.");
            });
          }}
        >
          <label>
            Acceptance evidence URL
            <input value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} type="url" required />
          </label>
          <button type="submit" className="btn primary" disabled={busy}>Sign evidence</button>
        </form>
      ) : null}

      {address && isSponsor && spot.status === "funded" && sponsorship?.evidenceUrl ? (
        <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => {
          await signStep(sponsorship.id, "approve", address);
          setNotice("Approved. Sign the release when you are ready.");
        })}>
          Approve evidence
        </button>
      ) : null}

      {address && isSponsor && spot.status === "approved" && sponsorship ? (
        <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => {
          await signStep(sponsorship.id, "release", address);
          setNotice("Disbursed. The builder can use the USDC before the trip.");
        })}>
          Release funds
        </button>
      ) : null}

      {sponsorship?.evidenceUrl ? <p>Evidence: <a href={sponsorship.evidenceUrl}>{sponsorship.evidenceUrl}</a></p> : null}
      {network.name === "testnet" ? <p className="fine">Testnet only: test USDC has no value.</p> : null}
      {error && !( !escrowConfigured && previewClosed(error) ) ? (
        <p className={previewClosed(error) ? "info" : "form-error"}>
          {error.code && !previewClosed(error) ? <strong className="mono">{error.code}. </strong> : null}
          {previewClosed(error) ? SPONSORING_PREVIEW_NOTE : error.message}
        </p>
      ) : null}
      {notice ? <p className="ok">{notice}</p> : null}

      <dl>
        <dt>Amount</dt>
        <dd className="amount">{spot.priceUsdc} {network.usdcCode}</dd>
        <dt>Network</dt>
        <dd>{network.name}</dd>
        <dt>Network passphrase</dt>
        <dd className="mono">{network.passphrase}</dd>
        <dt>Asset issuer</dt>
        <dd className="mono">{network.usdcIssuer}</dd>
        <dt>Condition</dt>
        <dd>{campaign.releaseCondition}</dd>
        <dt>Destination</dt>
        <dd className="mono">{campaign.builderName}<br />{campaign.builderAddress}</dd>
        <dt>Approver</dt>
        <dd>{sponsorship ? <span className="mono">{shortAddress(sponsorship.approverAddress)}</span> : "You, after you reserve. You also sign the release."}</dd>
        <dt>Release signer</dt>
        <dd>{sponsorship ? <span className="mono">{shortAddress(sponsorship.releaseSignerAddress)}</span> : "The same sponsor wallet."}</dd>
        <dt>Dispute resolver</dt>
        <dd className="mono">{sponsorship ? shortAddress(sponsorship.disputeResolverAddress) : "Set when the spot is reserved."}</dd>
        <dt>Escrow</dt>
        <dd className="mono">{sponsorship?.escrowContractId ?? "Created when you sign the deploy."}</dd>
        {sponsorship ? (
          <>
            <dt>Reserved until</dt>
            <dd>{formatUtc(sponsorship.reservedUntil)}</dd>
          </>
        ) : null}
      </dl>

      <h3>Transactions</h3>
      {transactionRows.length === 0 ? (
        <p className="muted">No transactions yet.</p>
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
