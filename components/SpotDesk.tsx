"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { CampaignView, SpotView } from "@/lib/domain/queries";
import { STATUS_LABEL, formatUtc } from "@/lib/format";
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

const ESCROW_NOT_CONFIGURED = "Escrow not configured yet.";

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
      setError({ code: coded.code, message: coded.message });
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!address) return;
    if (!escrowConfigured) {
      setError({ code: "ESCROW_NOT_CONFIGURED", message: ESCROW_NOT_CONFIGURED });
      return;
    }
    await run(async () => {
      let sponsorshipId = sponsorship?.id;
      if (!sponsorshipId || spot.status === "available") {
        const reserved = await postJson(`/api/spots/${spot.id}/reserve`, { sponsorAddress: address });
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

  return (
    <section className="card stack">
      <div className="pills">
        <span className="pill">{STATUS_LABEL[spot.status] ?? spot.status}</span>
        {campaign.isExample ? <span className="pill example">Example · testnet</span> : null}
        {network.name === "testnet" ? <span className="pill testnet">Testnet</span> : null}
      </div>
      <h2>{spot.name}</h2>
      <p className="amount">{spot.priceUsdc} {network.usdcCode}</p>
      <p>{spot.perk}</p>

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

      {!escrowConfigured ? <p className="error">{ESCROW_NOT_CONFIGURED}</p> : null}

      {!address ? (
        <div className="row">
          <button type="button" onClick={connect}>Connect Freighter</button>
          <InstallFreighter />
        </div>
      ) : <p className="mono">Connected {shortAddress(address)}</p>}

      {address && (spot.status === "available" || (isSponsor && spot.status === "pending")) ? (
        <button type="button" disabled={busy} onClick={pay}>
          {busy ? "Waiting for signatures…" : spot.status === "pending" ? "Continue signing" : "Reserve and fund"}
        </button>
      ) : null}

      {address && isSponsor && spot.status === "pending" ? (
        <button
          type="button"
          className="secondary"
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
          <button type="submit" disabled={busy}>Sign evidence</button>
        </form>
      ) : null}

      {address && isSponsor && spot.status === "funded" && sponsorship?.evidenceUrl ? (
        <button type="button" disabled={busy} onClick={() => run(async () => {
          await signStep(sponsorship.id, "approve", address);
          setNotice("Approved. Sign the release when you are ready.");
        })}>
          Approve evidence
        </button>
      ) : null}

      {address && isSponsor && spot.status === "approved" && sponsorship ? (
        <button type="button" disabled={busy} onClick={() => run(async () => {
          await signStep(sponsorship.id, "release", address);
          setNotice("Disbursed. The builder can use the USDC before the trip.");
        })}>
          Release funds
        </button>
      ) : null}

      {sponsorship?.evidenceUrl ? <p>Evidence: <a href={sponsorship.evidenceUrl}>{sponsorship.evidenceUrl}</a></p> : null}
      {error ? (
        <p className="error">
          {error.code ? <strong className="mono">{error.code}. </strong> : null}
          {error.message}
        </p>
      ) : null}
      {notice ? <p className="ok">{notice}</p> : null}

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
