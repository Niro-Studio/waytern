"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type SpotDraft = { name: string; priceUsdc: string; perk: string };

const emptySpot = (): SpotDraft => ({ name: "", priceUsdc: "", perk: "" });

export function CreateCampaignForm() {
  const router = useRouter();
  const [spots, setSpots] = useState<SpotDraft[]>([
    { name: "Flight", priceUsdc: "100", perk: "Logo on the campaign page" },
    { name: "Lodging", priceUsdc: "100", perk: "Thank-you mention" },
    { name: "Ticket", priceUsdc: "100", perk: "Name listed as a sponsor" },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = useMemo(() => spots.reduce((sum, spot) => sum + (Number(spot.priceUsdc) || 0), 0), [spots]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const body = {
      builderName: String(form.get("builderName") ?? ""),
      builderAddress: String(form.get("builderAddress") ?? ""),
      eventName: String(form.get("eventName") ?? ""),
      eventUrl: String(form.get("eventUrl") ?? ""),
      location: String(form.get("location") ?? ""),
      purpose: String(form.get("purpose") ?? ""),
      budgetUsdc: String(form.get("budgetUsdc") ?? ""),
      deadline: new Date(String(form.get("deadline") ?? "")).toISOString(),
      evidenceUrl: String(form.get("evidenceUrl") ?? ""),
      releaseCondition: String(form.get("releaseCondition") ?? ""),
      spots,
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
  }

  return (
    <form className="form-grid" onSubmit={onSubmit}>
      <label>Your name<input name="builderName" required minLength={2} /></label>
      <label>Your Stellar address<input className="mono" name="builderAddress" required spellCheck={false} placeholder="G..." /></label>
      <label>Event<input name="eventName" required /></label>
      <label>Event URL<input name="eventUrl" required type="url" placeholder="https://" /></label>
      <label>Location<input name="location" required /></label>
      <label>Why you are going<textarea name="purpose" required minLength={10} /></label>
      <label>Total trip budget, USDC<input className="amount" name="budgetUsdc" required defaultValue="800" /></label>
      <label>Deadline<input name="deadline" required type="datetime-local" /></label>
      <label>
        Public eligibility link
        <input name="evidenceUrl" required type="url" placeholder="https://" />
      </label>
      <p className="muted">Do not upload a passport or a private document. Share a link the sponsor is allowed to see.</p>
      <label>
        Release condition
        <textarea
          name="releaseCondition"
          required
          defaultValue="The sponsor releases the USDC after reviewing the event-acceptance link, before the trip."
        />
      </label>
      <h3>Spots</h3>
      <p className="amount">Missing amount: {Number.isFinite(missing) ? missing : 0} USDC</p>
      {spots.map((spot, index) => (
        <div className="spot-fields" key={index}>
          <input
            aria-label={`Spot ${index + 1} name`}
            value={spot.name}
            onChange={(event) => update(index, { name: event.target.value })}
            placeholder="Flight"
            required
          />
          <input
            className="amount"
            aria-label={`Spot ${index + 1} price`}
            value={spot.priceUsdc}
            onChange={(event) => update(index, { priceUsdc: event.target.value })}
            placeholder="100"
            required
          />
          <input
            aria-label={`Spot ${index + 1} perk`}
            value={spot.perk}
            onChange={(event) => update(index, { perk: event.target.value })}
            placeholder="Logo on the page"
            required
          />
        </div>
      ))}
      <div className="row">
        <button type="button" className="secondary" onClick={() => setSpots((current) => [...current, emptySpot()])}>
          Add a spot
        </button>
        <button type="submit" disabled={busy}>{busy ? "Publishing…" : "Publish campaign"}</button>
      </div>
      {error ? <p className="error">{error}</p> : null}
    </form>
  );

  function update(index: number, patch: Partial<SpotDraft>) {
    setSpots((current) => current.map((spot, spotIndex) => (spotIndex === index ? { ...spot, ...patch } : spot)));
  }
}
