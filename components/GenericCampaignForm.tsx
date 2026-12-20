"use client";

import { CampaignMediaFields, emptyMedia, mediaPayload, type CampaignMedia } from "@/components/CampaignMediaFields";
import { DatePicker } from "@/components/DatePicker";
import { ImageUploadField } from "@/components/ImageUploadField";
import { ProofTypePicker } from "@/components/ProofTypePicker";
import { SurfacePicker } from "@/components/SurfacePicker";
import { SurfaceViewer } from "@/components/SponsorSurface";
import type { Cell, SponsorSurface } from "@/lib/sponsor-surface";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fill, useI18n } from "@/components/I18n";
import { useActingAddress } from "@/components/Session";
import { InstallFreighter } from "@/components/InstallFreighter";
import { CampaignTile } from "@/components/landing/CampaignTile";
import { StaggerList } from "@/components/landing/motion";
import { StepPanel, scrollToTop, useFocusField } from "@/components/StepPanel";
import { SuccessCheck } from "@/components/SuccessCheck";
import { useToast } from "@/components/Toast";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";
import { typeOfCategory, type Category } from "@/lib/categories";
import { duplicateAt, firstGenericIssue, identicalFrom, locateGenericError, type GenericDraft, type GenericIssue, type MilestoneDraft } from "@/lib/create-draft";
import { DICT, LOCALE } from "@/lib/i18n";
import { formatCents, readCents } from "@/lib/money";

type NetworkName = "testnet" | "mainnet";

/** Same flow as the trip form (details, milestones, review and sign), with the fields adapted to the category. */
export function GenericCampaignForm({
  category,
  networkName,
  networkPassphrase,
  prefix,
}: {
  category: Category;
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
  const [builderName, setBuilderName] = useState("");
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [location, setLocation] = useState("");
  const [deadline, setDeadline] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [media, setMedia] = useState<CampaignMedia>(emptyMedia);
  const [surface, setSurface] = useState<SponsorSurface | null>(null);
  const [layout, setLayout] = useState<Cell[] | null>(null);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>(() =>
    app.presets[category].map((preset) => ({ name: preset.name, priceUsdc: preset.amount, releaseCondition: preset.condition, proofTypes: [preset.proof] })),
  );
  const [address, setAddress] = useActingAddress();
  const [error, setError] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const total = useMemo(() => formatCents(milestones.reduce((sum, item) => sum + (readCents(item.priceUsdc) ?? 0n), 0n)), [milestones]);

  const draft = (): GenericDraft => ({ builderName, title, purpose, location, deadline, coverUrl, milestones });

  function showIssue(issue: GenericIssue) {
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
      const issue = firstGenericIssue(draft(), step as 1 | 2);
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
    const issue = firstGenericIssue(draft(), 2);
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
        campaignType: typeOfCategory(category),
        category,
        builderName,
        builderAddress: signer,
        title,
        purpose,
        location: location.trim() || undefined,
        deadline: deadline ? new Date(deadline).toISOString() : undefined,
        coverUrl: coverUrl.trim() || undefined,
        ...mediaPayload(media),
        sponsorSurface: surface ?? undefined,
        surfaceLayout: surface ? layout : undefined,
        spots: milestones.map((item) => ({
          name: item.name,
          priceUsdc: item.priceUsdc,
          releaseCondition: item.releaseCondition,
          proofTypes: item.proofTypes,
        })),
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
        const located = locateGenericError(message, payload.error?.field);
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

  const invalid = (field: string) => focusField === field;
  const fieldError = (field: string) =>
    focusField === field && error ? <p id="field-error" className="form-error" role="alert">{error}</p> : null;
  const update = (index: number, patch: Partial<MilestoneDraft>) =>
    setMilestones((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const preview = {
    id: "preview",
    kind: typeOfCategory(category),
    category,
    title: title || t.previewEvent,
    owner: builderName || t.previewName,
    place: location || null,
    coverUrl: coverUrl.trim() || null,
    deadline: deadline ? new Date(deadline).toISOString() : null,
    createdAt: new Date().toISOString(),
    isExample: false,
    href: null,
    raised: 0,
    total: Number(total) || 0,
    milestones: milestones.map((item) => ({ name: item.name || t.previewSpot, priceUsdc: 0 })),
    closes: deadline ? new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "2-digit", timeZone: "UTC" }).format(new Date(deadline)) : null,
  };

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
        {[t.stepDetails, t.stepMilestones, t.stepReview].map((label, index) => (
          <span key={label} className={step === index + 1 ? "on" : undefined}>{label}</span>
        ))}
      </div>

      <StepPanel stepKey={step} dir={dir}>
      {step === 1 ? (
      <div className="form-grid">
        <label>
          {t.titleField}
          <input data-field="title" name="title" required maxLength={80} value={title} aria-invalid={invalid("title")} onChange={(event) => setTitle(event.target.value)} />
          <span className="count">{title.length}/80</span>
          {fieldError("title")}
        </label>
        <label>
          {t.description}
          <textarea data-field="purpose" name="purpose" required minLength={10} maxLength={5000} rows={8} value={purpose} aria-invalid={invalid("purpose")} onChange={(event) => setPurpose(event.target.value)} />
          <span className="count">{purpose.length}/5000</span>
          {fieldError("purpose")}
        </label>
        <label>
          {t.nameOrg}
          <input data-field="builderName" name="builderName" required minLength={2} maxLength={80} value={builderName} aria-invalid={invalid("builderName")} onChange={(event) => setBuilderName(event.target.value)} />
          {fieldError("builderName")}
        </label>
        <label>
          {t.location}
          <input data-field="location" name="location" maxLength={80} placeholder={t.cityPlaceholder} value={location} aria-invalid={invalid("location")} onChange={(event) => setLocation(event.target.value)} />
          {fieldError("location")}
        </label>
<div className="dp-row">
          <span className="dp-label" id="gf-deadline">{t.deadlineOptional}</span>
          <DatePicker fieldName="deadline" name="deadline" labelledBy="gf-deadline" value={deadline} invalid={invalid("deadline")} onChange={setDeadline} />
          {fieldError("deadline")}
        </div>
        <ImageUploadField kind="cover" banner label={t.cover} fieldName="coverUrl" value={coverUrl} onChange={setCoverUrl} invalid={invalid("coverUrl")} error={fieldError("coverUrl")} />
        <CampaignMediaFields value={media} onChange={setMedia} />
        <SurfacePicker type={typeOfCategory(category)} value={surface} onChange={setSurface} spots={milestones.map((item) => ({ name: item.name, priceUsdc: item.priceUsdc }))} layout={layout} onLayoutChange={setLayout} editable />
        <button type="button" className="btn primary" onClick={() => go(2)}>{t.continue}</button>
      </div>
      ) : null}

      {step === 2 ? (
      <div className="form-grid">
        <p className="mono" style={{ margin: 0 }}>{t.total}: ${total} USDC</p>
        <p className="small muted" style={{ margin: 0 }}>{t.suggested} {t.milestoneRange}</p>
        <div className="spot-bulk">
          <p><b>{t.quickFill}</b></p>
          <p className="small muted">{t.quickFillHint}</p>
          <div className="spot-bulk-row">
            {[2, 4, 6].map((count) => (
              <button
                key={count}
                type="button"
                className="btn secondary sm"
                disabled={count > 10}
                onClick={() => {
                  const template = milestones.find((item) => item.name.trim() && item.priceUsdc.trim()) ?? milestones[0]!;
                  setMilestones(identicalFrom(template, count, 10));
                  setLayout(null);
                }}
              >
                {fill(t.quickFillN, { n: count })}
              </button>
            ))}
          </div>
        </div>
        {milestones.map((item, index) => (
          <div className="spot-draft ms-draft" key={index}>
            <b className="ms-n">{t.milestone.replace("{n}", String(index + 1))}</b>
            <label>
              {t.milestoneName}
              <input data-field={`ms-${index}-name`} value={item.name} maxLength={80} required aria-invalid={invalid(`ms-${index}-name`)} onChange={(event) => update(index, { name: event.target.value })} />
              {fieldError(`ms-${index}-name`)}
            </label>
            <label>
              {t.amount}
              <input data-field={`ms-${index}-price`} className="amount" value={item.priceUsdc} required aria-invalid={invalid(`ms-${index}-price`)} onChange={(event) => update(index, { priceUsdc: event.target.value })} />
              {fieldError(`ms-${index}-price`)}
            </label>
            <label>
              {t.releaseCondition}
              <input data-field={`ms-${index}-condition`} value={item.releaseCondition} maxLength={500} required placeholder={t.releasePlaceholder} aria-invalid={invalid(`ms-${index}-condition`)} onChange={(event) => update(index, { releaseCondition: event.target.value })} />
              <span className="fine rc-help">{t.releaseHelp}</span>
              {fieldError(`ms-${index}-condition`)}
            </label>
            <ProofTypePicker value={item.proofTypes} fieldName={`ms-${index}-proof`} onChange={(next) => update(index, { proofTypes: next })} error={fieldError(`ms-${index}-proof`)} />
            <div className="ms-tools">
              {milestones.length < 10 ? (
                <button type="button" className="btn secondary sm" onClick={() => { setMilestones((current) => duplicateAt(current, index)); setLayout(null); }}>{t.duplicateSpot}</button>
              ) : null}
              {milestones.length > 1 ? (
                <button type="button" className="btn secondary sm" onClick={() => { setMilestones((current) => current.filter((_, i) => i !== index)); setLayout(null); }}>{t.removeMilestone}</button>
              ) : null}
            </div>
          </div>
        ))}
        {milestones.length < 10 ? (
          <button type="button" className="btn secondary" onClick={() => { setMilestones((current) => [...current, { name: "", priceUsdc: "", releaseCondition: "", proofTypes: ["link"] }]); setLayout(null); }}>{t.addMilestone}</button>
        ) : null}
        {fieldError("milestones")}
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => changeStep(1)}>{t.back}</button>
          <button type="button" className="btn primary" onClick={() => go(3)}>{t.continue}</button>
        </div>
      </div>
      ) : null}

      {step === 3 ? (
      <div className="form-grid">
        <StaggerList className="lp2-grid cl-preview"><CampaignTile card={preview} text={{ common, featured: DICT[lang].featured, locale: LOCALE[lang], goal: fill(t.goalLine, { amount: total }) }} /></StaggerList>
        {surface !== null ? <SurfaceViewer surface={surface} spots={milestones.map((item) => ({ name: item.name.trim() || t.previewSpot, priceUsdc: formatCents(readCents(item.priceUsdc) ?? 0n) }))} layout={layout} onLayoutChange={setLayout} editable /> : null}
        <section className="rv-break" aria-label={t.breakdownTitle}>
          <h3>{t.breakdownTitle}</h3>
          <ul>
            {milestones.map((item, index) => (
              <li key={index}>
                <span>{item.name.trim() || t.previewSpot}</span>
                <b>${formatCents(readCents(item.priceUsdc) ?? 0n)} USDC</b>
              </li>
            ))}
          </ul>
          <div className="rv-total"><span>{t.totalGoal}</span><b>${total} USDC</b></div>
        </section>
        <ul className="preview-spots">
          {milestones.map((item, index) => (
            <li key={index}>
              <b>{item.name.trim() || t.previewSpot} · ${formatCents(readCents(item.priceUsdc) ?? 0n)}</b>
              <span>{t.releaseLabel}: {item.releaseCondition.trim() || "-"}{item.proofTypes.length > 0 ? ` · ${item.proofTypes.map((proof) => t.proofs[proof]).join(", ")}` : ""}</span>
            </li>
          ))}
        </ul>
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--ink2)" }}>
          {networkName === "testnet" ? <li>{t.notes.testnet}</li> : null}
          <li>{t.notes.proofOther}</li>
        </ul>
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
}
