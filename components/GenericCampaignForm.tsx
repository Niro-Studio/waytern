"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/I18n";
import { InstallFreighter } from "@/components/InstallFreighter";
import { CampaignTile } from "@/components/landing/CampaignTile";
import { StaggerList } from "@/components/landing/motion";
import { ProofIcon } from "@/components/Icons2";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";
import { PROOF_TYPES, typeOfCategory, type Category } from "@/lib/categories";
import { firstGenericIssue, locateGenericError, type GenericDraft, type GenericIssue, type MilestoneDraft } from "@/lib/create-draft";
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
  const [step, setStep] = useState(1);
  const [builderName, setBuilderName] = useState("");
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [location, setLocation] = useState("");
  const [deadline, setDeadline] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [milestones, setMilestones] = useState<MilestoneDraft[]>(() =>
    app.presets[category].map((preset) => ({ name: preset.name, priceUsdc: preset.amount, releaseCondition: preset.condition, proofType: preset.proof })),
  );
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const total = useMemo(() => formatCents(milestones.reduce((sum, item) => sum + (readCents(item.priceUsdc) ?? 0n), 0n)), [milestones]);

  const draft = (): GenericDraft => ({ builderName, title, purpose, location, deadline, coverUrl, milestones });

  function showIssue(issue: GenericIssue) {
    setStep(issue.step);
    setError(err(issue.message));
    setFocusField(issue.field);
    setFocusTick((current) => current + 1);
  }

  useEffect(() => {
    if (!focusField) return;
    const node = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(focusField)}"]`);
    node?.focus({ preventScroll: true });
    (document.getElementById("field-error") ?? node)?.scrollIntoView({ block: "center" });
  }, [focusField, focusTick, step]);

  async function connect() {
    setError(null);
    const connected = await connectFreighter(networkName);
    setAddress(connected);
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
    setStep(next);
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
        setError(err(challenge.error?.message ?? t.walletFail));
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
        spots: milestones.map((item) => ({
          name: item.name,
          priceUsdc: item.priceUsdc,
          releaseCondition: item.releaseCondition,
          proofType: item.proofType || undefined,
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
      router.push(`/c/${payload.slug}`);
    } catch (caught) {
      setBusy(false);
      setError(err(caught instanceof Error ? caught.message : "The wallet did not sign."));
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

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="stepper" aria-label={t.aria}>
        {prefix}
        {[t.stepDetails, t.stepMilestones, t.stepReview].map((label, index) => (
          <span key={label} className={step === index + 1 ? "on" : undefined}>{label}</span>
        ))}
      </div>

      <div className="form-grid" hidden={step !== 1}>
        <label>
          {t.titleField}
          <input data-field="title" name="title" required maxLength={80} value={title} aria-invalid={invalid("title")} onChange={(event) => setTitle(event.target.value)} />
          <span className="count">{title.length}/80</span>
          {fieldError("title")}
        </label>
        <label>
          {t.description}
          <textarea data-field="purpose" name="purpose" required minLength={10} maxLength={600} value={purpose} aria-invalid={invalid("purpose")} onChange={(event) => setPurpose(event.target.value)} />
          <span className="count">{purpose.length}/600</span>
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
        <label>
          {t.deadlineOptional}
          <input data-field="deadline" name="deadline" type="datetime-local" value={deadline} aria-invalid={invalid("deadline")} onChange={(event) => setDeadline(event.target.value)} />
          {fieldError("deadline")}
        </label>
        <label>
          {t.cover}
          <input data-field="coverUrl" name="coverUrl" type="url" placeholder="https://" value={coverUrl} aria-invalid={invalid("coverUrl")} onChange={(event) => setCoverUrl(event.target.value)} />
          {fieldError("coverUrl")}
        </label>
        <button type="button" className="btn primary" onClick={() => go(2)}>{t.continue}</button>
      </div>

      <div className="form-grid" hidden={step !== 2}>
        <p className="mono" style={{ margin: 0 }}>{t.total}: ${total} USDC</p>
        <p className="small muted" style={{ margin: 0 }}>{t.suggested} {t.milestoneRange}</p>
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
              {fieldError(`ms-${index}-condition`)}
            </label>
            <fieldset className="proof-set">
              <legend>{t.proofType}</legend>
              <div className="proof-opts" role="radiogroup" aria-label={t.proofType}>
                {PROOF_TYPES.map((proof) => (
                  <button
                    key={proof}
                    type="button"
                    role="radio"
                    aria-checked={item.proofType === proof}
                    data-field={proof === (item.proofType || "link") ? `ms-${index}-proof` : undefined}
                    onClick={() => update(index, { proofType: proof })}
                  >
                    <ProofIcon proof={proof} size={16} /> {t.proofs[proof]}
                  </button>
                ))}
              </div>
              {fieldError(`ms-${index}-proof`)}
            </fieldset>
            {milestones.length > 1 ? (
              <button type="button" className="btn secondary sm" onClick={() => setMilestones((current) => current.filter((_, i) => i !== index))}>{t.removeMilestone}</button>
            ) : null}
          </div>
        ))}
        {milestones.length < 10 ? (
          <button type="button" className="btn secondary" onClick={() => setMilestones((current) => [...current, { name: "", priceUsdc: "", releaseCondition: "", proofType: "" }])}>{t.addMilestone}</button>
        ) : null}
        {fieldError("milestones")}
        <div className="row">
          <button type="button" className="btn secondary" onClick={() => setStep(1)}>{t.back}</button>
          <button type="button" className="btn primary" onClick={() => go(3)}>{t.continue}</button>
        </div>
      </div>

      <div className="form-grid" hidden={step !== 3}>
        <StaggerList className="lp2-grid cl-preview"><CampaignTile card={preview} text={{ common, featured: DICT[lang].featured, locale: LOCALE[lang] }} /></StaggerList>
        <ul className="preview-spots">
          {milestones.map((item, index) => (
            <li key={index}>
              <b>{item.name.trim() || t.previewSpot} · ${formatCents(readCents(item.priceUsdc) ?? 0n)}</b>
              <span>{t.releaseLabel}: {item.releaseCondition.trim() || "-"}{item.proofType ? ` · ${t.proofs[item.proofType]}` : ""}</span>
            </li>
          ))}
        </ul>
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--ink2)" }}>
          {networkName === "testnet" ? <li>{t.notes.testnet}</li> : null}
          <li>{t.notes.proofOther}</li>
        </ul>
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
}
