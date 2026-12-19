"use client";

import { ImageUploadField } from "@/components/ImageUploadField";
import { useSponsorPrefill, useActingAddress } from "@/components/Session";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { fill, useI18n } from "@/components/I18n";
import { InstallFreighter } from "@/components/InstallFreighter";
import { StepsCompact } from "@/components/StepsCompact";
import { SigningStatus, SigningSummary, type SigningState } from "@/components/SigningPanel";
import { XlmEquivalent } from "@/components/XlmEquivalent";
import { SuccessCheck } from "@/components/SuccessCheck";
import { useToast } from "@/components/Toast";
import { connectFreighter } from "@/components/wallet";
import { postJson, signStep, type CodedError, type NetworkProps } from "@/components/escrow-client";
import type { CampaignView } from "@/lib/domain/queries";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";

function previewClosed(error: { code?: string; message: string }) {
  return error.code === "ESCROW_NOT_CONFIGURED" || error.message === SPONSORING_PREVIEW_NOTE;
}

/**
 * Sidebar entry point for sponsoring. While nothing is sponsored, the sponsor chooses between one milestone
 * (single-release, the existing desk passed as children) and the whole campaign (one multi-release escrow).
 */
export function FundChoice({
  campaign,
  network,
  escrowConfigured,
  children,
}: {
  campaign: CampaignView;
  network: NetworkProps;
  escrowConfigured: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const f = t.fund;
  const full = campaign.fullFunding;
  const pendingFull = full?.status === "pending";
  const [mode, setMode] = useState<"one" | "all">(pendingFull ? "all" : "one");
  const available = campaign.canFundAll || pendingFull;

  if (!available) {
    return (
      <>
        {full && full.status !== "pending" ? <p className="info fc-note">{f.fundedBy}</p> : null}
        {children}
      </>
    );
  }

  return (
    <div className="stack">
      <section className="box fc-choice" aria-labelledby="fc-title">
        <h3 id="fc-title">{f.chooseTitle}</h3>
        <div className="fc-opts" role="radiogroup" aria-labelledby="fc-title">
          {(
            [
              ["one", f.one, f.oneSub],
              ["all", f.all, f.allSub],
            ] as const
          ).map(([key, title, sub]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={mode === key}
              title={sub}
              className={`fc-opt${mode === key ? " on" : ""}`}
              onClick={() => setMode(key)}
            >
              <b>{title}</b>
              <span>{sub}</span>
            </button>
          ))}
        </div>
      </section>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
        >
          {mode === "one" ? children : <FundAllDesk campaign={campaign} network={network} escrowConfigured={escrowConfigured} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function FundAllDesk({
  campaign,
  network,
  escrowConfigured,
}: {
  campaign: CampaignView;
  network: NetworkProps;
  escrowConfigured: boolean;
}) {
  const router = useRouter();
  const { t, err } = useI18n();
  const f = t.fund;
  const d = t.desk;
  const toast = useToast();
  const full = campaign.fullFunding;
  const [address, setAddress] = useActingAddress();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [signing, setSigning] = useState<SigningState>(null);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sponsorName, setSponsorName] = useState("");
  const [sponsorUrl, setSponsorUrl] = useState("");
  const [sponsorLogoUrl, setSponsorLogoUrl] = useState("");
  const [recognitionNote, setRecognitionNote] = useState("");
  const prefilled = useSponsorPrefill(address, { name: sponsorName, url: sponsorUrl, logo: sponsorLogoUrl }, { name: setSponsorName, url: setSponsorUrl, logo: setSponsorLogoUrl });

  const pending = full?.status === "pending";
  const mine = Boolean(address && pending && full?.sponsorAddress === address);
  const total = campaign.totalUsdc;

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
      const coded = caught as CodedError;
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
      let anchorId = mine ? full?.anchorSponsorshipId : undefined;
      if (!anchorId) {
        const reserved = await postJson(`/api/campaigns/${campaign.slug}/fund`, {
          sponsorAddress: address,
          sponsorName: sponsorName.trim() || undefined,
          sponsorUrl: sponsorUrl.trim() || undefined,
          sponsorLogoUrl: sponsorLogoUrl.trim() || undefined,
          recognitionNote: recognitionNote.trim() || undefined,
        });
        anchorId = String(reserved.sponsorshipId);
      }
      const cancelledMessage = (action: string) => (action === "deploy" ? d.cancelledDeploy : d.cancelledOther);
      const sign = async (action: "deploy" | "fund") => {
        setSigning({ action, phase: "pending" });
        const submitted = await signStep({ sponsorshipId: anchorId, action, signer: address, network, cancelledMessage });
        setSigning({ action, phase: "confirmed", hash: submitted.hash, explorerUrl: submitted.explorerUrl });
      };
      if (!(mine && full?.escrowContractId)) await sign("deploy");
      await sign("fund");
      setNotice(f.funded);
      toast.push("success", f.funded);
    });
  }

  const stepNow = address ? 2 : 1;

  return (
    <section className="box stack fc-all">
      <h3>{f.title}</h3>
      <p className="small muted" style={{ margin: 0 }}>{f.sub}</p>

      <div className="fc-total">
        <span>{f.total}</span>
        <b className="mono">${total} USDC</b>
        <span className="small muted">{fill(f.milestonesCount, { n: campaign.spots.length })}</span>
        <XlmEquivalent usdc={total} className="xlm-row" />
      </div>

      <div>
        <div className="eyebrow">{f.breakdown}</div>
        <ol className="fc-break">
          {campaign.spots.map((spot, index) => (
            <li key={spot.id}>
              <span className="n">{index + 1}</span>
              <span className="nm">{spot.name}</span>
              <span className="mono">${spot.priceUsdc}</span>
            </li>
          ))}
        </ol>
        <p className="fine">{f.breakdownNote}</p>
      </div>

      <StepsCompact
        aria={f.stepsAria}
        now={stepNow}
        steps={[
          [d.step1, fill(d.step1Sub, { network: network.name })],
          [d.step2, fill(d.step2Sub, { amount: `$${total}`, asset: `${network.name === "testnet" ? d.step2Test : ""}${network.usdcCode}` })],
          [d.step3, d.step3Sub],
        ]}
      />

      {!escrowConfigured ? <p className="info">{d.previewClosed}</p> : null}

      {!address ? (
        <div className="stack">
          <button type="button" className="btn primary lg block" onClick={connect}>{f.connect}</button>
          <InstallFreighter />
        </div>
      ) : (
        <p className="mono">{f.connected} {shortAddress(address)}</p>
      )}

      {address && pending && !mine ? <p className="info">{f.inProgressOther}</p> : null}
      {address && mine ? <p className="info">{f.inProgress}</p> : null}

      {address && !pending ? (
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

      {address && (!pending || mine) ? (
        <SigningSummary
          steps={mine && full?.escrowContractId ? ["fund"] : ["deploy", "fund"]}
          amount={total}
          asset={network.usdcCode}
          network={network.name}
          to={campaign.builderAddress}
          toLabel={d.destination}
          escrow={mine ? (full?.escrowContractId ?? null) : null}
        />
      ) : null}
      <SigningStatus state={signing} />

      {address && (!pending || mine) ? (
        <button type="button" className="btn primary lg block" disabled={busy || !escrowConfigured} aria-busy={busy} onClick={() => void pay()}>
          {busy ? f.working : mine ? f.resume : fill(f.cta, { amount: total })}
        </button>
      ) : null}

      {address && mine ? (
        <button
          type="button"
          className="btn secondary block"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              if (!full) return;
              const result = await postJson(`/api/sponsorships/${full.anchorSponsorshipId}/cancel`, {
                signer: address,
                step: full.escrowContractId ? "fund" : "deploy",
              });
              const message = result.releasedReservation ? f.cancelledAvailable : f.cancelledPending;
              setNotice(message);
              toast.push("info", message);
            })
          }
        >
          {f.cancel}
        </button>
      ) : null}

      {error && !(!escrowConfigured && previewClosed(error)) ? (
        <p className={previewClosed(error) ? "info" : "form-error"}>
          {error.code && !previewClosed(error) ? <strong className="mono">{error.code}. </strong> : null}
          {previewClosed(error) ? d.previewClosed : err(error.message)}
        </p>
      ) : null}
      {notice ? <p className="ok"><SuccessCheck size={22} /><span>{notice}</span></p> : null}
      {network.name === "testnet" ? <p className="fine">{f.testnetOnly}</p> : null}
    </section>
  );
}
