"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/I18n";
import { CampaignTile } from "@/components/landing/CampaignTile";
import { StaggerList } from "@/components/landing/motion";
import { DICT, LOCALE } from "@/lib/i18n";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";
import { firstIssue, locatePublishError, type CampaignDraft, type FieldIssue, type SpotDraft } from "@/lib/create-draft";
import { formatCents, readCents } from "@/lib/money";

type NetworkName = "testnet" | "mainnet";

const emptySpot = (): SpotDraft => ({ name: "", priceUsdc: "", covers: "", sponsorGets: "" });

export function CreateCampaignForm({
  networkName,
  networkPassphrase,
  prefix,
}: {
  networkName: NetworkName;
  networkPassphrase: string;
  prefix?: React.ReactNode;
}) {
  const router = useRouter();
  const { t: app, common, lang, err } = useI18n();
  const t = app.create;
  const [step, setStep] = useState(1);
  const [spots, setSpots] = useState<SpotDraft[]>(() =>
    lang === "es"
      ? [
          { name: "Vuelo", priceUsdc: "100", covers: "Vuelo de ida y vuelta", sponsorGets: "Tu logo en la página de la campaña con un enlace a tu sitio" },
          { name: "Alojamiento", priceUsdc: "100", covers: "4 noches cerca del evento", sponsorGets: "Una publicación de agradecimiento después del viaje" },
          { name: "Entrada", priceUsdc: "100", covers: "Pase al evento", sponsorGets: "Tu nombre en la lista junto a los demás patrocinadores" },
        ]
      : [
          { name: "Flight", priceUsdc: "100", covers: "Round-trip flight", sponsorGets: "Your logo on the campaign page with a link to your site" },
          { name: "Lodging", priceUsdc: "100", covers: "4 nights near the venue", sponsorGets: "Thank-you post after the trip" },
          { name: "Ticket", priceUsdc: "100", covers: "Event pass", sponsorGets: "Your name listed with the other sponsors" },
        ],
  );
  const [builderName, setBuilderName] = useState("");
  const [eventName, setEventName] = useState("");
  const [eventUrl, setEventUrl] = useState("");
  const [location, setLocation] = useState("");
  const [purpose, setPurpose] = useState("");
  const [budgetUsdc, setBudgetUsdc] = useState("800");
  const [deadline, setDeadline] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [releaseCondition, setReleaseCondition] = useState(t.releaseDefault);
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
    setError(err(issue.message));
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
        setError(err(challenge.error?.message ?? t.walletFail));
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
        setError(err(message));
        setFocusField(located.field);
        setFocusTick((current) => current + 1);
        return;
      }
      router.push(`/c/${payload.slug}`);
    } catch (caught) {
      setBusy(false);
      setError(err(caught instanceof Error ? caught.message : "The wallet did not sign."));
    }
  }

  const preview = {
    id: "preview",
    kind: "individual" as const,
    category: "travel_to_event" as const,
    title: eventName || t.previewEvent,
    owner: builderName || t.previewName,
    place: location || t.previewCity,
    coverUrl: null,
    deadline: deadline ? new Date(deadline).toISOString() : null,
    createdAt: new Date().toISOString(),
    isExample: false,
    href: null,
    raised: 0,
    total: Number(goal) || 0,
    milestones: spots.map((spot) => ({ name: spot.name || t.previewSpot, priceUsdc: 0 })),
    closes: deadline ? new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "2-digit", timeZone: "UTC" }).format(new Date(deadline)) : null,
  };

  const invalid = (field: string) => focusField === field;
  const fieldError = (field: string) =>
    focusField === field && error ? (
      <p id="field-error" className="form-error" role="alert">{error}</p>
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="stepper" aria-label={t.aria}>
        {prefix}
        {[t.stepTrip, t.stepSpots, t.stepReview].map((label, index) => (
          <span key={label} className={step === index + 1 ? "on" : undefined}>{label}</span>
        ))}
      </div>

      <div className="form-grid" hidden={step !== 1}>
        <label>
          {t.yourName}
          <input data-field="builderName" name="builderName" required minLength={2} maxLength={80} value={builderName} aria-invalid={invalid("builderName")} onChange={(event) => setBuilderName(event.target.value)} />
          {fieldError("builderName")}
        </label>
        <label>
          {t.eventName}
          <input data-field="eventName" name="eventName" required maxLength={80} value={eventName} aria-invalid={invalid("eventName")} onChange={(event) => setEventName(event.target.value)} />
          <span className="count">{eventName.length}/80</span>
          {fieldError("eventName")}
        </label>
        <label>
          {t.eventUrl}
          <input data-field="eventUrl" name="eventUrl" required type="url" placeholder="https://" value={eventUrl} aria-invalid={invalid("eventUrl")} onChange={(event) => setEventUrl(event.target.value)} />
          {fieldError("eventUrl")}
        </label>
        <label>
          {t.city}
          <input data-field="location" name="location" required maxLength={80} placeholder={t.cityPlaceholder} value={location} aria-invalid={invalid("location")} onChange={(event) => setLocation(event.target.value)} />
          {fieldError("location")}
        </label>
        <label>
          {t.dates}
          <input data-field="deadline" name="deadline" required type="datetime-local" value={deadline} aria-invalid={invalid("deadline")} onChange={(event) => setDeadline(event.target.value)} />
          {fieldError("deadline")}
        </label>
        <label>
          {t.whyTrip}
          <textarea data-field="purpose" name="purpose" required minLength={10} maxLength={600} value={purpose} aria-invalid={invalid("purpose")} onChange={(event) => setPurpose(event.target.value)} />
          <span className="count">{purpose.length}/600</span>
          {fieldError("purpose")}
        </label>
        <button type="button" className="btn primary" onClick={() => go(2)}>{t.continue}</button>
      </div>

      <div className="form-grid" hidden={step !== 2}>
        <p className="mono" style={{ margin: 0 }}>{t.goal}: ${goal} USDC</p>
        {spots.map((spot, index) => (
          <div className="spot-draft" key={index}>
            <label>
              {t.spotType}
              <input data-field={`spot-${index}-name`} aria-label={t.spotAria.replace("{n}", String(index + 1))} value={spot.name} aria-invalid={invalid(`spot-${index}-name`)} onChange={(event) => update(index, { name: event.target.value })} placeholder={t.spotTypePlaceholder} required maxLength={80} />
              {fieldError(`spot-${index}-name`)}
            </label>
            <label>
              {t.amount}
              <input data-field={`spot-${index}-price`} className="amount" aria-label={`${t.spotAria.replace("{n}", String(index + 1))} USDC`} value={spot.priceUsdc} aria-invalid={invalid(`spot-${index}-price`)} onChange={(event) => update(index, { priceUsdc: event.target.value })} placeholder="100" required />
              {fieldError(`spot-${index}-price`)}
            </label>
            <label>
              {t.covers}
              <input data-field={`spot-${index}-covers`} aria-label={`${t.spotAria.replace("{n}", String(index + 1))} ${t.covers}`} value={spot.covers} aria-invalid={invalid(`spot-${index}-covers`)} onChange={(event) => update(index, { covers: event.target.value })} placeholder={t.coversPlaceholder} required maxLength={280} />
              {fieldError(`spot-${index}-covers`)}
            </label>
            <label>
              {t.sponsorGets}
              <input data-field={`spot-${index}-sponsor`} aria-label={`${t.spotAria.replace("{n}", String(index + 1))} ${t.sponsorGets}`} value={spot.sponsorGets} aria-invalid={invalid(`spot-${index}-sponsor`)} onChange={(event) => update(index, { sponsorGets: event.target.value })} placeholder={t.sponsorGetsPlaceholder} required maxLength={280} />
              {fieldError(`spot-${index}-sponsor`)}
            </label>
            {spots.length > 1 ? (
              <button type="button" className="btn secondary sm" onClick={() => setSpots((current) => current.filter((_, spotIndex) => spotIndex !== index))}>{t.removeSpot}</button>
            ) : null}
          </div>
        ))}
        {spots.length < 3 ? (
          <button type="button" className="btn secondary" onClick={() => setSpots((current) => [...current, emptySpot()])}>{t.addSpot}</button>
        ) : null}
        <label>
          {t.budget}
          <input data-field="budgetUsdc" className="amount" name="budgetUsdc" required value={budgetUsdc} aria-invalid={invalid("budgetUsdc")} onChange={(event) => setBudgetUsdc(event.target.value)} />
          {fieldError("budgetUsdc")}
        </label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStep(1)}>{t.back}</button>
          <button type="button" className="btn primary" onClick={() => go(3)}>{t.continue}</button>
        </div>
      </div>

      <div className="form-grid" hidden={step !== 3}>
        <StaggerList className="lp2-grid cl-preview"><CampaignTile card={preview} text={{ common, featured: DICT[lang].featured, locale: LOCALE[lang] }} /></StaggerList>
        <ul className="preview-spots">
          {spots.map((spot, index) => (
            <li key={index}>
              <b>{spot.covers.trim() || t.spotCoversEmpty}</b>
              <span>{t.sponsorGetsLabel} {spot.sponsorGets.trim() || t.sponsorGetsEmpty}</span>
            </li>
          ))}
        </ul>
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--ink2)" }}>
          {networkName === "testnet" ? <li>{t.notes.testnet}</li> : null}
          <li>{t.notes.proofTrip}</li>
          <li>{t.notes.recognition}</li>
        </ul>
        <label>
          {t.evidenceLink}
          <input data-field="evidenceUrl" name="evidenceUrl" required type="url" placeholder="https://" value={evidenceUrl} aria-invalid={invalid("evidenceUrl")} onChange={(event) => setEvidenceUrl(event.target.value)} />
          {fieldError("evidenceUrl")}
        </label>
        <p className="small muted" style={{ margin: 0 }}>{t.evidenceHint}</p>
        <label>
          {t.releaseLabel}
          <textarea data-field="releaseCondition" name="releaseCondition" required value={releaseCondition} aria-invalid={invalid("releaseCondition")} onChange={(event) => setReleaseCondition(event.target.value)} />
          {fieldError("releaseCondition")}
        </label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => void connect().catch((caught: unknown) => setError(err(caught instanceof Error ? caught.message : "The wallet did not connect.")))}>
            {address ? t.connected : t.connect}
          </button>
          <InstallFreighter />
        </div>
        {address ? <p className="mono">{address}</p> : <p className="small muted">{t.connectHint}</p>}
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStep(2)}>{t.back}</button>
          <button type="submit" className="btn primary lg" disabled={busy}>{busy ? t.publishing : t.publish}</button>
        </div>
      </div>
      {error && !focusField ? <p className="form-error" role="alert">{error}</p> : null}
    </form>
  );

  function update(index: number, patch: Partial<SpotDraft>) {
    setSpots((current) => current.map((spot, spotIndex) => (spotIndex === index ? { ...spot, ...patch } : spot)));
  }
}
