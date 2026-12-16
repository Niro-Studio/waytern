"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CampaignCard } from "@/components/CampaignCard";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";

type SpotDraft = { name: string; priceUsdc: string; perk: string };
type NetworkName = "testnet" | "mainnet";

const emptySpot = (): SpotDraft => ({ name: "", priceUsdc: "", perk: "" });

export function CreateCampaignForm({ networkName, networkPassphrase }: { networkName: NetworkName; networkPassphrase: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [spots, setSpots] = useState<SpotDraft[]>([
    { name: "Flight", priceUsdc: "100", perk: "One flight to the event" },
    { name: "Lodging", priceUsdc: "100", perk: "Lodging for the trip" },
    { name: "Ticket", priceUsdc: "100", perk: "Event ticket" },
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
    "The sponsor releases the USDC after reviewing the event-acceptance link, before the trip.",
  );
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = useMemo(() => spots.reduce((sum, spot) => sum + (Number(spot.priceUsdc) || 0), 0), [spots]);

  async function connect() {
    setError(null);
    const connected = await connectFreighter(networkName);
    setAddress(connected);
    return connected;
  }

  function validate(through: number): string | null {
    if (through >= 1) {
      if (builderName.trim().length < 2) return "Enter your name.";
      if (eventName.trim().length < 2) return "Enter the event name.";
      if (eventName.trim().length > 80) return "Event name must be 80 characters or fewer.";
      if (eventUrl.trim().length < 8) return "Enter the event URL.";
      if (location.trim().length < 2) return "Enter the location.";
      if (purpose.trim().length < 10) return "Describe the trip in a sentence or two.";
      if (!deadline) return "Enter a deadline.";
    }
    if (through >= 2) {
      if (spots.length < 1) return "Add at least one spot.";
      if (spots.length > 12) return "A campaign can have at most 12 spots.";
      for (const spot of spots) {
        if (spot.name.trim().length < 2) return "Enter a spot name.";
        if (!spot.priceUsdc.trim()) return "Enter a spot price in USDC.";
        if (spot.perk.trim().length < 2) return "Enter what the sponsor receives.";
      }
      if (!budgetUsdc.trim()) return "Enter a budget in USDC.";
    }
    if (through >= 3) {
      if (evidenceUrl.trim().length < 8) return "Enter a public eligibility link.";
      if (releaseCondition.trim().length < 10) return "Describe when the sponsor should release the USDC.";
    }
    return null;
  }

  function go(next: number) {
    if (next > step) {
      const issue = validate(step);
      if (issue) {
        setError(issue);
        return;
      }
    }
    setError(null);
    setStep(next);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 3) {
      go(step + 1);
      return;
    }
    const issue = validate(3);
    if (issue) {
      setError(issue);
      if (issue.includes("spot") || issue.includes("budget") || issue.includes("USDC amount") || issue.includes("price")) setStep(2);
      else if (issue.includes("eligibility") || issue.includes("release")) setStep(3);
      else setStep(1);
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
      const payload = (await response.json()) as { slug?: string; error?: { message: string } };
      setBusy(false);
      if (!response.ok || !payload.slug) {
        setError(payload.error?.message ?? "The campaign was not created.");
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
      raised: "0",
      total: String(missing),
      percent: 0,
      available: spots.length,
      totalSpots: spots.length,
      fundedSpots: 0,
    },
    spots: spots.map((spot) => ({ name: spot.name || "Spot", status: "available" })),
  };

  return (
    <form onSubmit={onSubmit}>
      <div className="stepper" aria-label="Create a campaign">
        {["Trip", "Spots", "Review & publish"].map((label, index) => (
          <span key={label} className={step === index + 1 ? "on" : undefined}>{label}</span>
        ))}
      </div>

      <div className="form-grid" hidden={step !== 1}>
        <label>Your name<input name="builderName" required minLength={2} maxLength={80} value={builderName} onChange={(event) => setBuilderName(event.target.value)} /></label>
        <label>
          Event name
          <input name="eventName" required maxLength={80} value={eventName} onChange={(event) => setEventName(event.target.value)} />
          <span className="count">{eventName.length}/80</span>
        </label>
        <label>Event URL<input name="eventUrl" required type="url" placeholder="https://" value={eventUrl} onChange={(event) => setEventUrl(event.target.value)} /></label>
        <label>City<input name="location" required maxLength={80} placeholder="Cartago, or SJO → LIS" value={location} onChange={(event) => setLocation(event.target.value)} /></label>
        <label>Dates<input name="deadline" required type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>
        <label>
          Why this trip
          <textarea name="purpose" required minLength={10} maxLength={600} value={purpose} onChange={(event) => setPurpose(event.target.value)} />
          <span className="count">{purpose.length}/600</span>
        </label>
        <button type="button" className="btn primary" onClick={() => go(2)}>Continue</button>
      </div>

      <div className="form-grid" hidden={step !== 2}>
        <p className="mono" style={{ margin: 0 }}>Goal: ${Number.isFinite(missing) ? missing : 0} USDC</p>
        {spots.map((spot, index) => (
          <div className="spot-draft" key={index}>
            <label>
              Type
              <input aria-label={`Spot ${index + 1} name`} value={spot.name} onChange={(event) => update(index, { name: event.target.value })} placeholder="Flight" required maxLength={80} />
            </label>
            <label>
              Amount, USDC
              <input className="amount" aria-label={`Spot ${index + 1} price`} value={spot.priceUsdc} onChange={(event) => update(index, { priceUsdc: event.target.value })} placeholder="100" required />
            </label>
            <label>
              Short detail
              <input aria-label={`Spot ${index + 1} perk`} value={spot.perk} onChange={(event) => update(index, { perk: event.target.value })} placeholder="One flight to the event" required maxLength={280} />
            </label>
            {spots.length > 1 ? (
              <button type="button" className="btn secondary sm" onClick={() => setSpots((current) => current.filter((_, spotIndex) => spotIndex !== index))}>Remove spot</button>
            ) : null}
          </div>
        ))}
        {spots.length < 3 ? (
          <button type="button" className="btn secondary" onClick={() => setSpots((current) => [...current, emptySpot()])}>+ Add spot</button>
        ) : null}
        <label>Total trip budget, USDC<input className="amount" name="budgetUsdc" required value={budgetUsdc} onChange={(event) => setBudgetUsdc(event.target.value)} /></label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStep(1)}>Back</button>
          <button type="button" className="btn primary" onClick={() => go(3)}>Continue</button>
        </div>
      </div>

      <div className="form-grid" hidden={step !== 3}>
        <CampaignCard card={preview} tone={0} href={null} />
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--ink2)" }}>
          {networkName === "testnet" ? <li>This campaign is published on Stellar testnet. Amounts are test USDC.</li> : null}
          <li>Proof is required before any spot is released.</li>
          <li>Sponsoring does not include ads, logos or promotion.</li>
        </ul>
        <label>
          Public eligibility link
          <input name="evidenceUrl" required type="url" placeholder="https://" value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} />
        </label>
        <p className="small muted" style={{ margin: 0 }}>Do not upload a passport or a private document. Share a link the sponsor is allowed to see.</p>
        <label>
          Release condition
          <textarea name="releaseCondition" required value={releaseCondition} onChange={(event) => setReleaseCondition(event.target.value)} />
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
      {error ? <p className="form-error">{error}</p> : null}
    </form>
  );

  function update(index: number, patch: Partial<SpotDraft>) {
    setSpots((current) => current.map((spot, spotIndex) => (spotIndex === index ? { ...spot, ...patch } : spot)));
  }
}
