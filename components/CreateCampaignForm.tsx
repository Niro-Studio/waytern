"use client";

import { CampaignMediaFields, emptyMedia, mediaPayload, type CampaignMedia } from "@/components/CampaignMediaFields";
import { DatePicker } from "@/components/DatePicker";
import { ImageUploadField } from "@/components/ImageUploadField";
import { SurfacePicker } from "@/components/SurfacePicker";
import { SurfaceViewer } from "@/components/SponsorSurface";
import type { Cell, SponsorSurface } from "@/lib/sponsor-surface";
import { duplicateSpotAt, identicalFrom } from "@/lib/create-draft";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fill, useI18n } from "@/components/I18n";
import { CampaignTile } from "@/components/landing/CampaignTile";
import { StaggerList } from "@/components/landing/motion";
import { StepPanel, scrollToTop, useFocusField } from "@/components/StepPanel";
import { SuccessCheck } from "@/components/SuccessCheck";
import { useToast } from "@/components/Toast";
import { DICT, LOCALE } from "@/lib/i18n";
import { useActingAddress } from "@/components/Session";
import { InstallFreighter } from "@/components/InstallFreighter";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";
import { firstIssue, locatePublishError, type CampaignDraft, type FieldIssue, type SpotDraft } from "@/lib/create-draft";
import { formatCents, readCents } from "@/lib/money";
import { BUDGET_CURRENCIES, fiatToUsdc, type BudgetCurrency, type OraclePrices } from "@/lib/stellar/reflector-math";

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
  const toast = useToast();
  const [dir, setDir] = useState<1 | -1>(1);
  const [published, setPublished] = useState(false);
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
  // Local-currency budgeting. The form still submits a USDC amount per spot: this only helps fill it in.
  const [fx, setFx] = useState<{ currency: BudgetCurrency; local: string; note: string | null }[]>(() => spots.map(() => ({ currency: "USDC", local: "", note: null })));
  const [prices, setPrices] = useState<OraclePrices | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/oracle/prices")
      .then((response) => (response.ok ? (response.json() as Promise<OraclePrices>) : null))
      .catch(() => null)
      .then((value) => {
        if (live) setPrices(value);
      });
    return () => {
      live = false;
    };
  }, []);
  const [builderName, setBuilderName] = useState("");
  const [eventName, setEventName] = useState("");
  const [eventUrl, setEventUrl] = useState("");
  const [location, setLocation] = useState("");
  const [purpose, setPurpose] = useState("");
  const [budgetUsdc, setBudgetUsdc] = useState("800");
  const [deadline, setDeadline] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [media, setMedia] = useState<CampaignMedia>(emptyMedia);
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [surface, setSurface] = useState<SponsorSurface | null>(null);
  const [layout, setLayout] = useState<Cell[] | null>(null);
  const [releaseCondition, setReleaseCondition] = useState(t.releaseDefault);
  const [address, setAddress] = useActingAddress();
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
    setDir(issue.step > step ? 1 : -1);
    setStep(issue.step);
    setError(err(issue.message));
    setFocusField(issue.field);
    setFocusTick((current) => current + 1);
  }

  useFocusField(focusField, focusTick, step);

  function changeStep(next: number) {
    setDir(next > step ? 1 : -1);
    setStep(next);
    scrollToTop();
  }

  async function connect() {
    setError(null);
    const connected = await connectFreighter(networkName);
    setAddress(connected);
    toast.push("success", app.toast.walletConnected);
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
    changeStep(next);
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
        const failure = err(challenge.error?.message ?? t.walletFail);
        setError(failure);
        toast.push("error", failure);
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
        // The server re-reads the oracle and stores its own snapshot; this only says which currency the builder used.
        budgetCurrency: fx.find((item) => item.currency !== "USDC")?.currency,
        deadline: new Date(deadline).toISOString(),
        coverUrl: coverUrl.trim() || undefined,
        ...mediaPayload(media),
        evidenceUrl,
        releaseCondition,
        spots,
        sponsorSurface: surface ?? undefined,
        surfaceLayout: surface ? layout : undefined,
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
      setPublished(true);
      toast.push("success", app.toast.published);
      scrollToTop();
      window.setTimeout(() => router.push(`/c/${payload.slug}`), 1300);
    } catch (caught) {
      setBusy(false);
      const failure = err(caught instanceof Error ? caught.message : "The wallet did not sign.");
      setError(failure);
      toast.push("error", failure);
    }
  }

  const preview = {
    id: "preview",
    kind: "individual" as const,
    category: "travel_to_event" as const,
    title: eventName || t.previewEvent,
    owner: builderName || t.previewName,
    place: location || t.previewCity,
    coverUrl: coverUrl.trim() || null,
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

  if (published) {
    return (
      <div className="publish-ok" role="status">
        <SuccessCheck size={88} />
        <h2 className="cf-h">{t.publishedTitle}</h2>
        <p className="cf-sub">{t.publishedBody}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="stepper" aria-label={t.aria}>
        {prefix}
        {[t.stepTrip, t.stepSpots, t.stepReview].map((label, index) => (
          <span key={label} className={step === index + 1 ? "on" : undefined}>{label}</span>
        ))}
      </div>

      <StepPanel stepKey={step} dir={dir}>
      {step === 1 ? (
      <div className="form-grid">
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
<div className="dp-row">
          <span className="dp-label" id="cf-deadline">{t.dates}</span>
          <DatePicker fieldName="deadline" name="deadline" required labelledBy="cf-deadline" value={deadline} invalid={invalid("deadline")} onChange={setDeadline} />
          {fieldError("deadline")}
        </div>
        <ImageUploadField kind="cover" banner label={t.cover} fieldName="coverUrl" value={coverUrl} onChange={setCoverUrl} invalid={invalid("coverUrl")} error={fieldError("coverUrl")} />
        <label>
          {t.whyTrip}
          <textarea data-field="purpose" name="purpose" required minLength={10} maxLength={5000} rows={8} value={purpose} aria-invalid={invalid("purpose")} onChange={(event) => setPurpose(event.target.value)} />
          <span className="count">{purpose.length}/5000</span>
          {fieldError("purpose")}
        </label>
        <CampaignMediaFields value={media} onChange={setMedia} />
        <SurfacePicker type="individual" value={surface} onChange={setSurface} spots={spots.map((item) => ({ name: item.name, priceUsdc: item.priceUsdc }))} layout={layout} onLayoutChange={setLayout} editable />
        <button type="button" className="btn primary" onClick={() => go(2)}>{t.continue}</button>
      </div>
      ) : null}

      {step === 2 ? (
      <div className="form-grid">
        <p className="mono" style={{ margin: 0 }}>{t.goal}: ${goal} USDC</p>
        <div className="spot-bulk">
          <p><b>{t.quickFill}</b></p>
          <p className="small muted">{t.quickFillHint}</p>
          <div className="spot-bulk-row">
            {[2, 4, 6].map((count) => (
              <button
                key={count}
                type="button"
                className="btn secondary sm"
                disabled={count > 12}
                onClick={() => {
                  const template = spots.find((item) => item.name.trim() && item.priceUsdc.trim()) ?? spots[0] ?? emptySpot();
                  const next = identicalFrom(template, count, 12);
                  setSpots(next);
                  const fxTemplate = fx[spots.indexOf(template)] ?? { currency: "USDC" as const, local: "", note: null };
                  setFx(next.map(() => ({ ...fxTemplate })));
                  setLayout(null);
                }}
              >
                {fill(t.quickFillN, { n: count })}
              </button>
            ))}
          </div>
        </div>
        {spots.map((spot, index) => (
          <div className="spot-draft" key={index}>
            <label>
              {t.spotType}
              <input data-field={`spot-${index}-name`} aria-label={t.spotAria.replace("{n}", String(index + 1))} value={spot.name} aria-invalid={invalid(`spot-${index}-name`)} onChange={(event) => update(index, { name: event.target.value })} placeholder={t.spotTypePlaceholder} required maxLength={80} />
              {fieldError(`spot-${index}-name`)}
            </label>
            <label>
              {t.amount}
              <span className="fx-field">
                <input data-field={`spot-${index}-price`} className="amount" aria-label={`${t.spotAria.replace("{n}", String(index + 1))} ${fx[index]?.currency ?? "USDC"}`} value={fx[index]?.currency && fx[index]?.currency !== "USDC" ? fx[index]!.local : spot.priceUsdc} aria-invalid={invalid(`spot-${index}-price`)} onChange={(event) => changePrice(index, event.target.value)} placeholder="100" inputMode="decimal" required />
                <select className="fx-select" aria-label={fill(t.currencyAria, { n: index + 1 })} value={fx[index]?.currency ?? "USDC"} onChange={(event) => changeCurrency(index, event.target.value as BudgetCurrency)}>
                  {BUDGET_CURRENCIES.map((code) => (
                    <option key={code} value={code}>{code}</option>
                  ))}
                </select>
              </span>
              {fx[index] && fx[index]!.currency !== "USDC" && spot.priceUsdc ? (
                <span className="fine fx-line">
                  <span className="mono">{fill(t.fxApprox, { amount: spot.priceUsdc })}</span> · <a href={prices?.fxExplorerUrl} target="_blank" rel="noopener noreferrer">{t.fxSource}</a>
                </span>
              ) : null}
              {fx[index]?.note ? <span className="fine fx-line" role="status">{fill(t.fxUnavailable, { currency: fx[index]!.note! })}</span> : null}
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
            <div className="ms-tools">
              {spots.length < 12 ? (
                <button type="button" className="btn secondary sm" onClick={() => {
                  setSpots((current) => duplicateSpotAt(current, index, 12));
                  setFx((list) => {
                    const copy = list[index] ?? { currency: "USDC" as const, local: "", note: null };
                    return [...list.slice(0, index + 1), { ...copy }, ...list.slice(index + 1)];
                  });
                  setLayout(null);
                }}>{t.duplicateSpot}</button>
              ) : null}
              {spots.length > 1 ? (
                <button type="button" className="btn secondary sm" onClick={() => { setSpots((current) => current.filter((_, spotIndex) => spotIndex !== index)); setFx((list) => list.filter((_, i) => i !== index)); setLayout(null); }}>{t.removeSpot}</button>
              ) : null}
            </div>
          </div>
        ))}
        {spots.length < 12 ? (
          <button type="button" className="btn secondary" onClick={() => { setSpots((current) => [...current, emptySpot()]); setFx((list) => [...list, { currency: "USDC", local: "", note: null }]); setLayout(null); }}>{t.addSpot}</button>
        ) : null}
        <label>
          {t.budget}
          <input data-field="budgetUsdc" className="amount" name="budgetUsdc" required value={budgetUsdc} aria-invalid={invalid("budgetUsdc")} onChange={(event) => setBudgetUsdc(event.target.value)} />
          {fieldError("budgetUsdc")}
        </label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => changeStep(1)}>{t.back}</button>
          <button type="button" className="btn primary" onClick={() => go(3)}>{t.continue}</button>
        </div>
      </div>
      ) : null}

      {step === 3 ? (
      <div className="form-grid">
        <StaggerList className="lp2-grid cl-preview"><CampaignTile card={preview} text={{ common, featured: DICT[lang].featured, locale: LOCALE[lang], goal: fill(t.goalLine, { amount: goal }) }} /></StaggerList>
        {surface !== null ? <SurfaceViewer surface={surface} spots={spots.map((item) => ({ name: item.name.trim() || t.previewSpot, priceUsdc: formatCents(readCents(item.priceUsdc) ?? 0n) }))} layout={layout} onLayoutChange={setLayout} editable /> : null}
        <section className="rv-break" aria-label={t.breakdownTitle}>
          <h3>{t.breakdownTitle}</h3>
          <ul>
            {spots.map((item, index) => (
              <li key={index}>
                <span>{item.name.trim() || t.previewSpot}</span>
                <b>${formatCents(readCents(item.priceUsdc) ?? 0n)} USDC</b>
              </li>
            ))}
          </ul>
          <div className="rv-total"><span>{t.totalGoal}</span><b>${goal} USDC</b></div>
        </section>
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
          <span className="fine rc-help">{t.releaseHelp}</span>
          {fieldError("releaseCondition")}
        </label>
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => void connect().catch((caught: unknown) => { const failure = err(caught instanceof Error ? caught.message : "The wallet did not connect."); setError(failure); toast.push("error", failure); })}>
            {address ? t.connected : t.connect}
          </button>
          <InstallFreighter />
        </div>
        {address ? <p className="mono">{address}</p> : <p className="small muted">{t.connectHint}</p>}
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => changeStep(2)}>{t.back}</button>
          <button type="submit" className="btn primary lg" disabled={busy}>{busy ? t.publishing : t.publish}</button>
        </div>
      </div>
      ) : null}
      </StepPanel>
      {error && !focusField ? <p className="form-error" role="alert">{error}</p> : null}
    </form>
  );

  function usdcFrom(local: string, currency: BudgetCurrency): string {
    const value = prices ? fiatToUsdc(Number(local), currency, prices) : null;
    return local.trim() !== "" && value !== null ? value.toFixed(2) : "";
  }

  function changeCurrency(index: number, currency: BudgetCurrency) {
    const current = fx[index];
    if (!current) return;
    if (currency === "USDC") {
      setFx((list) => list.map((item, i) => (i === index ? { currency: "USDC", local: "", note: null } : item)));
      return;
    }
    if (!prices || fiatToUsdc(1, currency, prices) === null) {
      // No rate for this currency: stay on USDC so creating the campaign is never blocked.
      setFx((list) => list.map((item, i) => (i === index ? { currency: "USDC", local: "", note: currency } : item)));
      return;
    }
    const local = current.currency === "USDC" ? spots[index]?.priceUsdc ?? "" : current.local;
    setFx((list) => list.map((item, i) => (i === index ? { currency, local, note: null } : item)));
    update(index, { priceUsdc: usdcFrom(local, currency) });
  }

  function changePrice(index: number, value: string) {
    const current = fx[index];
    if (current && current.currency !== "USDC") {
      setFx((list) => list.map((item, i) => (i === index ? { ...item, local: value } : item)));
      update(index, { priceUsdc: usdcFrom(value, current.currency) });
      return;
    }
    update(index, { priceUsdc: value });
  }

  function update(index: number, patch: Partial<SpotDraft>) {
    setSpots((current) => current.map((spot, spotIndex) => (spotIndex === index ? { ...spot, ...patch } : spot)));
  }
}
