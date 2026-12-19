"use client";

import { ImageUploadField } from "@/components/ImageUploadField";
import { useSurfacePreviewSetter } from "@/components/SponsorSurface";
import { useSponsorPrefill, useActingAddress, useSession } from "@/components/Session";
import { Avatar } from "@/components/Person";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SpotIcon } from "@/components/icons";
import type { CampaignView, SpotView } from "@/lib/domain/queries";
import { fill, useI18n } from "@/components/I18n";
import { CategoryIcon } from "@/components/Icons2";
import { isTravel } from "@/lib/categories";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";
import { StepsCompact } from "@/components/StepsCompact";
import { InstallFreighter } from "@/components/InstallFreighter";
import { LocalDate } from "@/components/LocalDate";
import { XlmEquivalent } from "@/components/XlmEquivalent";
import { Price } from "@/components/CurrencyContext";
import { SuccessCheck } from "@/components/SuccessCheck";
import { useToast } from "@/components/Toast";
import { connectFreighter } from "@/components/wallet";
import { DisputeModal } from "@/components/DisputeModal";
import { SigningStatus, SigningSummary, type SigningState } from "@/components/SigningPanel";
import { postJson, signStep as runSignStep, type NetworkProps, type StepExtra } from "@/components/escrow-client";
import { EVIDENCE_NOTE_MAX, milestoneTone, nextActionFor } from "@/lib/domain/milestones";
import type { EscrowAction } from "@/lib/trustless/payloads";
import type { ProofType } from "@/lib/categories";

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
  const toast = useToast();
  const travel = isTravel(campaign.category);
  const conditionText = spot.releaseCondition ?? campaign.releaseCondition ?? "";
  const [address, setAddress] = useActingAddress();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [signing, setSigning] = useState<SigningState>(null);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeOk, setNoticeOk] = useState(false);
  const [evidenceUrl, setEvidenceUrl] = useState(spot.sponsorship?.evidenceUrl ?? campaign.evidenceUrl ?? "");
  const [sponsorName, setSponsorName] = useState("");
  const [sponsorUrl, setSponsorUrl] = useState("");
  const [sponsorLogoUrl, setSponsorLogoUrl] = useState("");
  const [recognitionNote, setRecognitionNote] = useState("");
  useSurfacePreviewSetter(spot.id, spot.status === "available" && Boolean(address), sponsorName, sponsorLogoUrl);
  const prefilled = useSponsorPrefill(address, { name: sponsorName, url: sponsorUrl, logo: sponsorLogoUrl }, { name: setSponsorName, url: setSponsorUrl, logo: setSponsorLogoUrl });
  const [evidenceNote, setEvidenceNote] = useState("");
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [hashes, setHashes] = useState<{ action: string; hash: string; explorerUrl: string }[]>([]);

  const sponsorship = spot.sponsorship;
  // Only an open spot is a sponsoring offer. Once funded, approved, released or disputed it shows its status instead.
  const open = spot.status === "available" || spot.status === "pending";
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

  function notify(message: string) {
    setNotice(message);
    setNoticeOk(true);
    toast.push("success", message);
  }

  function info(message: string) {
    setNotice(message);
    setNoticeOk(false);
    toast.push("info", message);
  }

  async function connect() {
    setError(null);
    try {
      setAddress(await connectFreighter(network.name));
      toast.push("success", t.toast.walletConnected);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : d.walletNoConnect;
      setError({ message });
      toast.push("error", err(message));
    }
  }

  async function run(work: () => Promise<void>) {
    // The ref closes the gap before React re-renders the disabled button, so a double click cannot sign twice.
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    setSigning(null);
    try {
      await work();
      router.refresh();
    } catch (caught) {
      setSigning(null);
      const coded = caught as Error & { code?: string };
      if (coded.code && previewClosed({ code: coded.code, message: coded.message })) console.info(coded.code);
      setError({ code: coded.code, message: coded.message });
      if (!previewClosed({ code: coded.code, message: coded.message })) toast.push("error", err(coded.message));
    } finally {
      lock.current = false;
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
          recognitionNote: recognitionNote.trim() || undefined,
        });
        sponsorshipId = String(reserved.sponsorshipId);
      }
      if (!sponsorshipId) throw new Error(d.notCreated);
      if (!sponsorship?.escrowContractId) {
        await signStep(sponsorshipId, "deploy", address);
      }
      await signStep(sponsorshipId, "fund", address);
      notify(d.funded);
    });
  }

  async function signStep(sponsorshipId: string, action: EscrowAction, signer: string, extra?: StepExtra) {
    setSigning({ action, phase: "pending" });
    const submitted = await runSignStep({
      sponsorshipId,
      action,
      signer,
      network,
      extra,
      cancelledMessage: (failed) => (failed === "deploy" ? d.cancelledDeploy : d.cancelledOther),
    });
    setHashes((current) => [{ action, hash: submitted.hash, explorerUrl: submitted.explorerUrl }, ...current]);
    setSigning({ action, phase: "confirmed", hash: submitted.hash, explorerUrl: submitted.explorerUrl });
  }

  async function approveAndRelease() {
    if (!address || !sponsorship) return;
    await run(async () => {
      if (spot.status === "funded") await signStep(sponsorship.id, "approve", address);
      await signStep(sponsorship.id, "release", address);
      notify(d.approvedAndReleased);
    });
  }

  async function openDispute(reason: string) {
    if (!address || !sponsorship) return;
    await run(async () => {
      await signStep(sponsorship.id, "dispute", address, { disputeReason: reason });
      setDisputeOpen(false);
      notify(d.disputeOpened);
    });
  }

  async function resolveDispute(resolution: "refund" | "release") {
    if (!address || !sponsorship) return;
    await run(async () => {
      await signStep(sponsorship.id, "resolve", address, { resolution });
      notify(resolution === "refund" ? d.resolvedRefund : d.resolvedRelease);
    });
  }

  const canResolve = Boolean(
    address && sponsorship && sponsorship.disputedAt && spot.milestone === "disputed" && address === sponsorship.disputeResolverAddress,
  );
  const tone = milestoneTone(spot.milestone);
  const proofKinds: ProofType[] = spot.proofTypes.length > 0 ? spot.proofTypes : ["link"];
  const proofKind = proofKinds[0]!;
  const proofNames = proofKinds.map((kind) => t.create.proofs[kind]).join(", ");
  const role = isSponsor ? "sponsor" : isBuilder ? "builder" : null;
  // People, not keys: a profile name wins, then the platform team, and only then a short key.
  const { profile: myProfile } = useSession();
  const people = campaign.people;
  const nameOf = (wallet: string): string | null =>
    people[wallet]?.displayName ?? (wallet === sponsorship?.platformAddress || wallet === sponsorship?.disputeResolverAddress ? d.waternTeam : null);
  const creator = campaign.builder?.displayName ?? campaign.builderName;
  const sponsorPerson = sponsorship ? (people[sponsorship.sponsorAddress]?.displayName ?? sponsorship.sponsorName) : null;
  const myName = address ? (people[address]?.displayName ?? (myProfile?.address === address ? myProfile.displayName : null)) : null;
  const Wallet = ({ label, wallet, fallback }: { label: string; wallet: string; fallback?: string | null }) => {
    const name = nameOf(wallet) ?? fallback ?? null;
    return (
      <>
        <dt>{label}</dt>
        <dd>
          {name ? (people[wallet] ? <a href={`/u/${wallet}`}>{name}</a> : <span>{name}</span>) : null}
          {name ? " " : null}
          <span className="mono">{wallet}</span>
        </dd>
      </>
    );
  };
  const nextAction = nextActionFor(spot.milestone, role);
  const inWholeCampaign = sponsorship?.escrowMode === "multi";
  // The one signing step this person can take now, so the wallet prompt never comes as a surprise.
  const fundingNow = !inWholeCampaign && (spot.status === "available" || (isSponsor && spot.status === "pending"));
  const signPlan: { steps: EscrowAction[]; amount: string | null; to: string | null; toLabel: string } | null = !address
    ? null
    : fundingNow
      ? { steps: sponsorship?.escrowContractId ? ["fund"] : ["deploy", "fund"], amount: spot.priceUsdc, to: campaign.builderAddress, toLabel: d.destination }
      : isSponsor && sponsorship && (nextAction === "review" || nextAction === "release")
        ? { steps: nextAction === "review" ? ["approve", "release"] : ["release"], amount: spot.priceUsdc, to: campaign.builderAddress, toLabel: d.destination }
        : canResolve && sponsorship
          ? { steps: ["resolve"], amount: spot.priceUsdc, to: null, toLabel: d.destination }
          : isBuilder && nextAction === "submit_proof"
            ? { steps: ["evidence"], amount: null, to: null, toLabel: d.destination }
            : null;
  // Where this spot is, so the stepper is right for anyone looking at it: wallet, funding, release.
  const stepNow = spot.status === "disbursed" ? 4 : spot.status === "funded" || spot.status === "approved" ? 3 : address ? 2 : 1;

  return (
    <section className="box stack">
      <h3>{open ? (travel ? d.title : d.titleMilestone) : travel ? d.statusTitle : d.statusTitleMilestone}</h3>
      {open ? <p className="small muted" style={{ margin: 0 }}>{travel ? d.sub : d.subOther}</p> : null}
      <div className="sp-people">
        <p className="sp-person">
          <Avatar name={creator} src={campaign.builder?.avatarUrl} size="sm" />
          <span>
            <span className="small muted">{d.createdBy}</span>{" "}
            {campaign.builderHasProfile ? <a href={`/u/${campaign.builderAddress}`}><b>{creator}</b></a> : <b>{creator}</b>}
          </span>
        </p>
        {sponsorship && !open && sponsorPerson ? (
          <p className="sp-person">
            <Avatar name={sponsorPerson} src={people[sponsorship.sponsorAddress]?.avatarUrl ?? sponsorship.sponsorLogoUrl} size="sm" />
            <span>
              <span className="small muted">{d.sponsoredBy}</span>{" "}
              {people[sponsorship.sponsorAddress] ? <a href={`/u/${sponsorship.sponsorAddress}`}><b>{sponsorPerson}</b></a> : <b>{sponsorPerson}</b>}
            </span>
          </p>
        ) : null}
      </div>
      <div className="pills">
        <span className={`chip ${tone}`}>{t.campaign.ms[spot.milestone] ?? spot.status}</span>
        {inWholeCampaign ? <span className="chip example">{t.campaign.fullCampaign}</span> : null}
        {campaign.isExample ? <span className="chip example">{d.example}</span> : network.name === "testnet" ? <span className="chip testnet"><span className="dot" />{d.testnet}</span> : null}
      </div>
      <div className="sel-spot">
        <span className="ic">{travel ? <SpotIcon name={spot.name} /> : <CategoryIcon category={campaign.category} size={20} />}</span>
        <div>
          <div className="eyebrow">{travel ? d.spot : d.milestone} {String(spot.sortOrder + 1).padStart(2, "0")}{travel ? ` · ${spot.name}` : ""}</div>
          <b>{travel ? spot.covers : spot.name}</b>
        </div>
        <span className="mono"><Price usdc={spot.priceUsdc} compact /></span>
      </div>
      <XlmEquivalent usdc={spot.priceUsdc} className="xlm-row" />
      {travel ? <p className="gets">{d.sponsorGets} {spot.sponsorGets}</p> : <p className="gets">{conditionText}</p>}
      {open ? <p className="sp-plain">{fill(d.plainFlow, { name: creator })}</p> : null}
      {open ? <p className="fine" style={{ marginTop: 0 }}>{travel ? d.recognition : d.recognitionOther}</p> : null}
      {!travel && spot.proofTypes.length > 0 ? <p className="small muted" style={{ margin: 0 }}>{d.proofAccepted}: {proofNames}</p> : null}
      {open ? (
        <StepsCompact
          aria={d.stepsAria}
          now={stepNow}
          steps={[
            [d.step1, fill(d.step1Sub, { network: network.name })],
            [d.step2, fill(d.step2Sub, { amount: `$${spot.priceUsdc}`, asset: `${network.name === "testnet" ? d.step2Test : ""}${network.usdcCode}` })],
            [d.step3, d.step3Sub],
          ]}
        />
      ) : null}

      {spot.pastResolutions.length > 0 ? (
        <div className="ms-history" role="note">
          <h4 className="block-title">{d.pastTitle}</h4>
          {spot.pastResolutions.map((past) => {
            const [before, after] = (past.resolution === "refund" ? d.pastRefund : d.pastRelease).split("{date}");
            return (
              <p className="small" key={`${past.resolvedAt}-${past.resolution}`}>
                {before}<LocalDate iso={past.resolvedAt} locale={locale} />{after}
                {past.disputeReason ? <> {d.pastReason}: <i>{past.disputeReason}</i>.</> : null}
                {past.txUrl ? <> <a href={past.txUrl} target="_blank" rel="noopener noreferrer">{d.pastTx}</a></> : null}
              </p>
            );
          })}
        </div>
      ) : null}

      {open && !escrowConfigured ? <p className="info">{d.previewClosed}</p> : null}

      {!address && open ? (
        <div className="stack">
          <button type="button" className="btn primary lg block" onClick={connect}>{d.connectSponsor}</button>
          <InstallFreighter />
        </div>
      ) : address ? <p className="mono">{d.connected} {myName ?? shortAddress(address)}</p> : null}

      {address && spot.status === "available" ? (
        <div className="form-grid">
          <label>
            {d.nameOn}
            {prefilled ? <span className="small muted">{t.profile.usePrefill}</span> : null}
            <input value={sponsorName} maxLength={80} placeholder={d.namePlaceholder} onChange={(event) => setSponsorName(event.target.value)} />
          </label>
          <label>
            {d.siteUrl}
            <input value={sponsorUrl} type="url" placeholder="https://" onChange={(event) => setSponsorUrl(event.target.value)} />
          </label>
          <ImageUploadField kind="logo" label={d.logoUrl} value={sponsorLogoUrl} onChange={setSponsorLogoUrl} />
          <label>
            {d.recognitionLabel}
            <input value={recognitionNote} maxLength={140} placeholder={d.recognitionPlaceholder} onChange={(event) => setRecognitionNote(event.target.value)} />
          </label>
        </div>
      ) : null}

      {address && inWholeCampaign && spot.status === "pending" ? <p className="info">{d.fullPending}</p> : null}

      {signPlan ? (
        <SigningSummary
          steps={signPlan.steps}
          amount={signPlan.amount}
          asset={network.usdcCode}
          network={network.name}
          to={signPlan.to}
          toLabel={signPlan.toLabel}
          escrow={sponsorship?.escrowContractId ?? null}
        />
      ) : null}
      <SigningStatus state={signing} />

      {address && !inWholeCampaign && (spot.status === "available" || (isSponsor && spot.status === "pending")) ? (
        <button type="button" className="btn primary lg block" disabled={busy} aria-busy={busy} onClick={pay}>
          {busy ? d.waiting : spot.status === "pending" ? d.continueSigning : fill(d.fund, { amount: spot.priceUsdc })}
        </button>
      ) : null}

      {address && (spot.status === "funded" || spot.status === "approved") ? (
        <p className="small">{d.held}{transactionRows[0] ? <> · <a className="hash" href={transactionRows[0].explorerUrl} target="_blank" rel="noopener noreferrer">{transactionRows[0].hash.slice(0, 4)}…{transactionRows[0].hash.slice(-4)}</a></> : null}</p>
      ) : null}

      {address && isSponsor && !inWholeCampaign && spot.status === "pending" ? (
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
              info(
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

      {inWholeCampaign && spot.status !== "pending" ? <p className="fine">{d.partOfFull}</p> : null}

      {sponsorship && ["funded", "approved", "disbursed"].includes(spot.status) ? (
        <div className="ms-proof">
          <div>
            <div className="eyebrow">{t.campaign.agreedCondition}</div>
            <p>{conditionText}</p>
          </div>
          {sponsorship.evidenceUrl ? (
            <div>
              <div className="eyebrow">{t.campaign.proofFrom}</div>
              <p>
                <a href={sponsorship.evidenceUrl} target="_blank" rel="noopener noreferrer">{t.campaign.openProof}</a>
                <span className="small muted mono"> {sponsorship.evidenceUrl.replace(/^https?:\/\//, "").slice(0, 48)}</span>
              </p>
              {sponsorship.evidenceNote ? <p className="small"><b>{t.campaign.builderNote}:</b> {sponsorship.evidenceNote}</p> : null}
            </div>
          ) : null}
          {sponsorship.disputedAt ? (
            <div className="ms-disputed" role="status">
              <b>{t.campaign.ms.disputed}</b>
              <p className="small">{d.disputedInfo}</p>
              {sponsorship.disputeReason ? <p className="small"><b>{t.campaign.disputeReasonShown}:</b> {sponsorship.disputeReason}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {address && isBuilder && spot.milestone === "funded" && sponsorship ? (
        <form
          className="form-grid ms-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await signStep(sponsorship.id, "evidence", address, { evidenceUrl, evidenceNote: evidenceNote.trim() || undefined });
              notify(d.evidenceSubmitted);
            });
          }}
        >
          <h4 className="block-title">{d.proofTitle}</h4>
          <label>
            {proofKinds.length > 1 ? d.evidenceUrl : (d.proofLabels[proofKind] ?? d.evidenceUrl)}
            <input value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} type="url" inputMode="url" placeholder="https://" required />
            <span className="fine">{proofKinds.map((kind) => d.proofHints[kind]).join(" ")}</span>
          </label>
          <label>
            {d.noteLabel}
            <textarea
              rows={3}
              value={evidenceNote}
              maxLength={EVIDENCE_NOTE_MAX}
              placeholder={d.notePlaceholder}
              onChange={(event) => setEvidenceNote(event.target.value)}
            />
            <span className="fine">{fill(d.noteCount, { n: evidenceNote.length, max: EVIDENCE_NOTE_MAX })}</span>
          </label>
          <button type="submit" className="btn primary" disabled={busy} aria-busy={busy}>{busy ? d.waiting : d.submitProof}</button>
        </form>
      ) : null}

      {address && isSponsor && spot.milestone === "funded" ? <p className="small muted">{d.waitProof}</p> : null}
      {address && isBuilder && spot.milestone === "proof" ? <p className="small muted">{d.waitSponsor}</p> : null}

      {address && isSponsor && sponsorship && (nextAction === "review" || nextAction === "release") ? (
        <div className="ms-actions">
          <button type="button" className="btn primary" disabled={busy} aria-busy={busy} onClick={() => void approveAndRelease()}>
            {busy ? d.waiting : nextAction === "release" ? d.release : d.approveRelease}
          </button>
          {nextAction === "review" ? <p className="fine">{d.approveReleaseHint}</p> : null}
        </div>
      ) : null}

      {canResolve ? (
        <div className="ms-actions ms-resolve" role="group" aria-label={d.resolveTitle}>
          <h4 className="block-title">{d.resolveTitle}</h4>
          <p className="fine">{d.resolveHint}</p>
          <div className="ms-resolve-buttons">
            <button type="button" className="btn secondary" disabled={busy} onClick={() => void resolveDispute("refund")}>
              {busy ? d.waiting : d.resolveRefund}
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void resolveDispute("release")}>
              {busy ? d.waiting : d.resolveRelease}
            </button>
          </div>
        </div>
      ) : null}

      {address && isSponsor && sponsorship && !sponsorship.disputedAt && (spot.status === "funded" || spot.status === "approved") ? (
        <button type="button" className="btn secondary" disabled={busy} onClick={() => setDisputeOpen(true)}>{d.openDispute}</button>
      ) : null}
      <DisputeModal open={disputeOpen} busy={busy} onClose={() => setDisputeOpen(false)} onConfirm={(reason) => void openDispute(reason)} />

      {network.name === "testnet" ? <p className="fine">{d.testnetOnly}</p> : null}
      {error && !( !escrowConfigured && previewClosed(error) ) ? (
        <p className={previewClosed(error) ? "info" : "form-error"}>
          {error.code && !previewClosed(error) ? <strong className="mono">{error.code}. </strong> : null}
          {previewClosed(error) ? d.previewClosed : err(error.message)}
        </p>
      ) : null}
      {notice ? <p className="ok">{noticeOk ? <SuccessCheck size={22} /> : null}<span>{notice}</span></p> : null}

      <details className="tech sp-more" open={transactionRows.length > 0 ? true : undefined}>
        <summary>
          {d.detailsMore}
          <span className="small muted"> · {d.detailsMoreHint}</span>
        </summary>
        <dl>
          <dt>{d.amount}</dt>
          <dd className="amount">{spot.priceUsdc} {network.usdcCode}</dd>
          <dt>{d.network}</dt>
          <dd>{network.name}</dd>
          <dt>{d.condition}</dt>
          <dd>{conditionText}</dd>
          {sponsorship ? (
            <>
              <dt>{d.reservedUntil}</dt>
              <dd><LocalDate iso={new Date(sponsorship.reservedUntil).toISOString()} locale={locale} time /></dd>
            </>
          ) : null}
          <dt>{d.passphrase}</dt>
          <dd className="mono">{network.passphrase}</dd>
          <dt>{d.issuer}</dt>
          <dd className="mono">{network.usdcIssuer}</dd>
          <Wallet label={d.destination} wallet={campaign.builderAddress} fallback={campaign.builderName} />
          {sponsorship ? <Wallet label={d.sponsorWallet} wallet={sponsorship.sponsorAddress} fallback={sponsorship.sponsorName} /> : null}
          {sponsorship ? (
            <>
              <Wallet label={d.approver} wallet={sponsorship.approverAddress} />
              <Wallet label={d.releaseSigner} wallet={sponsorship.releaseSignerAddress} />
              <Wallet label={d.resolver} wallet={sponsorship.disputeResolverAddress} />
            </>
          ) : (
            <>
              <dt>{d.approver}</dt>
              <dd>{d.approverDefault}</dd>
              <dt>{d.releaseSigner}</dt>
              <dd>{d.releaseSignerDefault}</dd>
              <dt>{d.resolver}</dt>
              <dd>{d.resolverDefault}</dd>
            </>
          )}
          <dt>{d.escrowLabel}</dt>
          <dd className="mono">{sponsorship?.escrowContractId ?? d.escrowDefault}</dd>
        </dl>

      <h4 className="block-title">{d.transactions}</h4>
      {transactionRows.length === 0 ? (
        <p className="muted">{d.noTransactions}</p>
      ) : (
        <ul className="activity">
          {transactionRows.map((tx) => (
            <li key={tx.hash}>
              <span>{tx.action}</span>{" "}
              <a className="hash" href={tx.explorerUrl} target="_blank" rel="noopener noreferrer" title={d.explorerTx}>{tx.hash.slice(0, 10)}…{tx.hash.slice(-6)}</a>
            </li>
          ))}
        </ul>
      )}
      </details>
    </section>
  );
}
