"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CampaignCard } from "@/components/CampaignCard";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";
import { firstIssue, locatePublishError, type CampaignDraft, type FieldIssue, type SpotDraft } from "@/lib/create-draft";
import { formatCents, readCents } from "@/lib/money";
import { RECOGNITION_NOTE } from "@/lib/present";

type NetworkName = "testnet" | "mainnet";

const emptySpot = (): SpotDraft => ({ name: "", priceUsdc: "", covers: "", sponsorGets: "" });

export function CreateCampaignForm({ networkName, networkPassphrase }: { networkName: NetworkName; networkPassphrase: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [spots, setSpots] = useState<SpotDraft[]>([
    {
      name: "Flight",
      priceUsdc: "100",
      covers: "Round-trip flight",
      sponsorGets: "Your logo on the campaign page with a link to your site",
    },
    {
      name: "Lodging",
      priceUsdc: "100",
      covers: "4 nights near the venue",
      sponsorGets: "Thank-you post after the trip",
    },
    {
      name: "Ticket",
      priceUsdc: "100",
      covers: "Event pass",
      sponsorGets: "Your name listed with the other sponsors",
    },
  ]);
  const [builderName, setBuilderName] = useState("");
  const [eventName, setEventName] = useState("");
  const [eventUrl, setEventUrl] = useState("");
  const [location, setLocation] = useState("");
  const [purpose, setPurpose] = useState("");
  const [budgetUsdc, setBudgetUsdc] = useState("800");
  const [deadline, setDeadline] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [releaseCondition, setReleaseCondition] = useState(
    "The sponsor releases the USDC after reviewing the proof of the trip (a booking, ticket or event acceptance), before the trip.",
  );
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const goal = useMemo(
    () => formatCents(spots.reduce((sum, spot) => sum + (readCents(spot.priceUsdc) ?? 0n), 0n)),
    [spots],
  );

  const draft = (): CampaignDraft => ({
    builderName,
    eventName,
    eventUrl,
    location,
    purpose,
    deadline,
    spots,
    budgetUsdc,
    evidenceUrl,
    releaseCondition,
  });

  function showIssue(issue: FieldIssue) {
    setStep(issue.step);
    setError(issue.message);
    setFocusField(issue.field);
    setFocusTick((current) => current + 1);
  }

  useEffect(() => {
    if (!focusField) return;
    const node = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(focusField)}"]`);
    node?.focus({ preventScroll: true });
    const message = document.getElementById("field-error");
    (message ?? node)?.scrollIntoView({ block: "center" });
  }, [focusField, focusTick, step]);

  async function connect() {
    setError(null);
    const connected = await connectFreighter(networkName);
    setAddress(connected);
    return connected;
  }

  function go(next: number) {
    if (next > step) {
      const issue = firstIssue(draft(), step as 1 | 2 | 3);
      if (issue) {
        showIssue(issue);
        return;
      }
    }
    setError(null);
    setFocusField(null);
    setStep(next);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 3) {
      go(step + 1);
      return;
    }
    const issue = firstIssue(draft(), 3);
    if (issue) {
      showIssue(issue);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const signer = address ?? (await connect());
      const challengeResponse = await fetch("/api/campaigns/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ builderAddress: signer }),
      });
      const challenge = (await challengeResponse.json()) as { message?: string; token?: string; error?: { message: string } };
      if (!challengeResponse.ok || !challenge.message || !challenge.token) {
        setError(challenge.error?.message ?? "The wallet check failed.");
        setBusy(false);
        return;
      }
      const signature = await signOwnershipMessage(challenge.message, signer, networkPassphrase, networkName);
      const body = {
        builderName,
        builderAddress: signer,
        eventName,
        eventUrl,
        location,
        purpose,
        budgetUsdc,
        deadline: new Date(deadline).toISOString(),
        evidenceUrl,
        releaseCondition,
        spots,
        ownership: { message: challenge.message, signature, token: challenge.token },
      };
      const response = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { slug?: string; error?: { message: string; field?: string } };
      setBusy(false);
      if (!response.ok || !payload.slug) {
        const message = payload.error?.message ?? "The campaign was not created.";
        const located = locatePublishError(message, payload.error?.field);
        setStep(located.step);
        setError(message);
        setFocusField(located.field);
        setFocusTick((current) => current + 1);
        return;
      }
      router.push(`/c/${payload.slug}`);
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : "The wallet did not sign.");
    }
  }

  const preview = {
    id: "preview",
    slug: "preview",
    eventName: eventName || "Your event",
    builderName: builderName || "Your name",
    location: location || "City",
    isExample: false,
    deadline: deadline ? new Date(deadline).toISOString() : new Date(Date.now() + 86_400_000).toISOString(),
    progress: {
      raised: "0.00",
      total: goal,
      percent: 0,
      available: spots.length,
      totalSpots: spots.length,
      fundedSpots: 0,
    },
    spots: spots.map((spot) => ({ name: spot.name || "Spot", status: "available" })),
  };

  const invalid = (field: string) => focusField === field;
  const fieldError = (field: string) =>
    focusField === field && error ? (
      <p id="field-error" className="form-error" role="alert">{error}</p>
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="stepper" aria-label="Create a campaign">
        {["Trip", "Spots", "Review & publish"].map((label, index) => (
          <span key={label} className={step === index + 1 ? "on" : undefined}>{label}</span>
        ))}
      </div>

      <div className="form-grid" hidden={step !== 1}>
        <label>
          Your name
          <input data-field="builderName" name="builderName" required minLength={2} maxLength={80} value={builderName} aria-invalid={invalid("builderName")} onChange={(event) => setBuilderName(event.target.value)} />
          {fieldError("builderName")}
        </label>
        <label>
          Event name
          <input data-field="eventName" name="eventName" required maxLength={80} value={eventName} aria-invalid={invalid("eventName")} onChange={(event) => setEventName(event.target.value)} />
          <span className="count">{eventName.length}/80</span>
          {fieldError("eventName")}
        </label>
        <label>
          Event URL
          <input data-field="eventUrl" name="eventUrl" required type="url" placeholder="https://" value={eventUrl} aria-invalid={invalid("eventUrl")} onChange={(event) => setEventUrl(event.target.value)} />
          {fieldError("eventUrl")}
        </label>
        <label>
          City
          <input data-field="location" name="location" required maxLength={80} placeholder="Cartago, or SJO → LIS" value={location} aria-invalid={invalid("location")} onChange={(event) => setLocation(event.target.value)} />
          {fieldError("location")}
        </label>
        <label>
          Dates
          <input data-field="deadline" name="deadline" required type="datetime-local" value={deadline} aria-invalid={invalid("deadline")} onChange={(event) => setDeadline(event.target.value)} />
          {fieldError("deadline")}
        </label>
        <label>
          Why this trip
          <textarea data-field="purpose" name="purpose" required minLength={10} maxLength={600} value={purpose} aria-invalid={invalid("purpose")} onChange={(event) => setPurpose(event.target.value)} />
          <span className="count">{purpose.length}/600</span>
          {fieldError("purpose")}
        </label>
        <button type="button" className="btn primary" onClick={() => go(2)}>Continue</button>
      </div>

      <div className="form-grid" hidden={step !== 2}>
        <p className="mono" style={{ margin: 0 }}>Goal: ${goal} USDC</p>
        {spots.map((spot, index) => (
          <div className="spot-draft" key={index}>
            <label>
              Type
              <input data-field={`spot-${index}-name`} aria-label={`Spot ${index + 1} name`} value={spot.name} aria-invalid={invalid(`spot-${index}-name`)} onChange={(event) => update(index, { name: event.target.value })} placeholder="Flight" required maxLength={80} />
              {fieldError(`spot-${index}-name`)}
            </label>
            <label>
              Amount, USDC
              <input data-field={`spot-${index}-price`} className="amount" aria-label={`Spot ${index + 1} price`} value={spot.priceUsdc} aria-invalid={invalid(`spot-${index}-price`)} onChange={(event) => update(index, { priceUsdc: event.target.value })} placeholder="100" required />
              {fieldError(`spot-${index}-price`)}
            </label>
            <label>
              What it covers
              <input data-field={`spot-${index}-covers`} aria-label={`Spot ${index + 1} covers`} value={spot.covers} aria-invalid={invalid(`spot-${index}-covers`)} onChange={(event) => update(index, { covers: event.target.value })} placeholder="Round-trip flight" required maxLength={280} />
              {fieldError(`spot-${index}-covers`)}
            </label>
            <label>
              Sponsor gets
              <input data-field={`spot-${index}-sponsor`} aria-label={`Spot ${index + 1} sponsor gets`} value={spot.sponsorGets} aria-invalid={invalid(`spot-${index}-sponsor`)} onChange={(event) => update(index, { sponsorGets: event.target.value })} placeholder="Your logo on the campaign page with a link to your site" required maxLength={280} />
              {fieldError(`spot-${index}-sponsor`)}
            </label>
            {spots.length > 1 ? (
              <button type="button" className="btn secondary sm" onClick={() => setSpots((current) => current.filter((_, spotIndex) => spotIndex !== index))}>Remove spot</button>
            ) : null}
          </div>
        ))}
        {spots.length < 3 ? (
          <button type="button" className="btn secondary" onClick={() => setSpots((current) => [...current, emptySpot()])}>+ Add spot</button>
        ) : null}
        <label>
          Total trip budget, USDC
          <input data-field="budgetUsdc" className="amount" name="budgetUsdc" required value={budgetUsdc} aria-invalid={invalid("budgetUsdc")} onChange={(event) => setBudgetUsdc(event.target.value)} />
          {fieldError("budgetUsdc")}
        </label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStep(1)}>Back</button>
          <button type="button" className="btn primary" onClick={() => go(3)}>Continue</button>
        </div>
      </div>

      <div className="form-grid" hidden={step !== 3}>
        <CampaignCard card={preview} tone={0} href={null} />
        <ul className="preview-spots">
          {spots.map((spot, index) => (
            <li key={index}>
              <b>{spot.covers.trim() || "What this spot covers"}</b>
              <span>Sponsor gets: {spot.sponsorGets.trim() || "What the sponsor gets"}</span>
            </li>
          ))}
        </ul>
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--ink2)" }}>
          {networkName === "testnet" ? <li>This campaign is published on Stellar testnet. Amounts are test USDC.</li> : null}
          <li>Proof of the trip is a booking, ticket or event acceptance.</li>
          <li>{RECOGNITION_NOTE}</li>
        </ul>
        <label>
          Public eligibility link
          <input data-field="evidenceUrl" name="evidenceUrl" required type="url" placeholder="https://" value={evidenceUrl} aria-invalid={invalid("evidenceUrl")} onChange={(event) => setEvidenceUrl(event.target.value)} />
          {fieldError("evidenceUrl")}
        </label>
        <p className="small muted" style={{ margin: 0 }}>Do not upload a passport or a private document. Share a link the sponsor is allowed to see.</p>
        <label>
          Release condition
          <textarea data-field="releaseCondition" name="releaseCondition" required value={releaseCondition} aria-invalid={invalid("releaseCondition")} onChange={(event) => setReleaseCondition(event.target.value)} />
          {fieldError("releaseCondition")}
        </label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => void connect().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "The wallet did not connect."))}>
            {address ? "Wallet connected" : "Connect Freighter"}
          </button>
          <InstallFreighter />
        </div>
        {address ? <p className="mono">{address}</p> : <p className="small muted">Connect the wallet that owns this campaign. Publishing asks it to sign a message. That signature is not submitted as a transaction.</p>}
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStep(2)}>Back</button>
          <button type="submit" className="btn primary lg" disabled={busy}>{busy ? "Publishing…" : "Connect wallet & publish"}</button>
        </div>
      </div>
      {error && !focusField ? <p className="form-error" role="alert">{error}</p> : null}
    </form>
  );

  function update(index: number, patch: Partial<SpotDraft>) {
    setSpots((current) => current.map((spot, spotIndex) => (spotIndex === index ? { ...spot, ...patch } : spot)));
  }
}
