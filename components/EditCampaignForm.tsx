"use client";

import { CampaignMediaFields, mediaFromCampaign, mediaPayload, type CampaignMedia } from "@/components/CampaignMediaFields";
import { DatePicker } from "@/components/DatePicker";
import { ImageUploadField } from "@/components/ImageUploadField";
import { ProofTypePicker } from "@/components/ProofTypePicker";
import { SurfacePicker } from "@/components/SurfacePicker";
import type { Cell, SponsorSurface } from "@/lib/sponsor-surface";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/I18n";
import { useToast } from "@/components/Toast";
import { isTravel, type ProofType } from "@/lib/categories";
import { duplicateAt, duplicateSpotAt } from "@/lib/create-draft";
import type { CampaignView } from "@/lib/domain/queries";

type Row = { name: string; priceUsdc: string; covers: string; sponsorGets: string; releaseCondition: string; proofTypes: ProofType[] };

/** ISO instant to the value a datetime-local input expects, in the viewer's time zone. */
function localInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Edits a campaign. With no funded or reserved milestone every field is open and the same
 * fields as the creation form are shown prefilled. Once funded, only four fields remain.
 */
export function EditCampaignForm({ campaign }: { campaign: CampaignView }) {
  const router = useRouter();
  const { t: app, err } = useI18n();
  const t = app.create;
  const m = app.manage;
  const toast = useToast();
  const travel = isTravel(campaign.category);
  const locked = campaign.locked;
  const [builderName, setBuilderName] = useState(campaign.builderName);
  const [title, setTitle] = useState(campaign.title);
  const [purpose, setPurpose] = useState(campaign.purpose);
  const [location, setLocation] = useState(campaign.location ?? "");
  const [deadline, setDeadline] = useState(localInput(campaign.deadline));
  const [coverUrl, setCoverUrl] = useState(campaign.coverUrl ?? "");
  const [media, setMedia] = useState<CampaignMedia>(() => mediaFromCampaign(campaign));
  const [eventUrl, setEventUrl] = useState(campaign.eventUrl ?? "");
  const [evidenceUrl, setEvidenceUrl] = useState(campaign.evidenceUrl ?? "");
  const [releaseCondition, setReleaseCondition] = useState(campaign.releaseCondition ?? "");
  const [surface, setSurface] = useState<SponsorSurface | null>(campaign.sponsorSurface);
  const [layout, setLayout] = useState<Cell[] | null>(campaign.surfaceLayout);
  const [budgetUsdc, setBudgetUsdc] = useState(campaign.budgetUsdc);
  const [rows, setRows] = useState<Row[]>(
    campaign.spots.map((spot) => ({
      name: spot.name,
      priceUsdc: spot.priceUsdc,
      covers: spot.covers,
      sponsorGets: spot.sponsorGets,
      releaseCondition: spot.releaseCondition ?? "",
      proofTypes: spot.proofTypes.length > 0 ? spot.proofTypes : ["link"],
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const patchRow = (index: number, patch: Partial<Row>) => setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const limited = {
      purpose,
      coverUrl: coverUrl.trim() || null,
      ...mediaPayload(media),
      ...(travel ? { eventUrl: eventUrl.trim() || null, evidenceUrl: evidenceUrl.trim() || null } : {}),
    };
    const full = travel
      ? {
          builderName,
          sponsorSurface: surface,
          surfaceLayout: surface ? layout : null,
          eventName: title,
          ...mediaPayload(media),
          eventUrl,
          location,
          purpose,
          budgetUsdc,
          deadline: deadline ? new Date(deadline).toISOString() : undefined,
          // Keep the current cover unless it was removed: an empty value is an explicit removal.
          coverUrl: coverUrl.trim() || null,
          evidenceUrl,
          releaseCondition,
          spots: rows.map((row) => ({ name: row.name, priceUsdc: row.priceUsdc, covers: row.covers, sponsorGets: row.sponsorGets })),
        }
      : {
          campaignType: campaign.campaignType,
          category: campaign.category,
          sponsorSurface: surface,
          surfaceLayout: surface ? layout : null,
          builderName,
          title,
          ...mediaPayload(media),
          purpose,
          location: location.trim() || undefined,
          deadline: deadline ? new Date(deadline).toISOString() : undefined,
          // The current cover stays unless it was removed: an empty value is an explicit removal.
          coverUrl: coverUrl.trim() || null,
          spots: rows.map((row) => ({
            name: row.name,
            priceUsdc: row.priceUsdc,
            releaseCondition: row.releaseCondition,
            proofTypes: row.proofTypes,
          })),
        };
    try {
      const response = await fetch(`/api/campaigns/${campaign.slug}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(locked ? limited : full),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "The campaign was not saved.");
      toast.push("success", m.savedChanges);
      router.push(`/c/${campaign.slug}`);
      router.refresh();
    } catch (caught) {
      setError(err(caught instanceof Error ? caught.message : "The campaign was not saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-grid edit-form" onSubmit={submit} noValidate>
      <p className={locked ? "info" : "muted"}>{locked ? m.lockedLead : m.editLead}</p>
      {locked ? null : (
        <>
          <label>
            {t.yourName}
            <input value={builderName} maxLength={80} onChange={(event) => setBuilderName(event.target.value)} />
          </label>
          <label>
            {travel ? t.eventName : t.titleField}
            <input value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
          </label>
        </>
      )}
      <label>
        {m.purpose}
        <textarea value={purpose} maxLength={5000} rows={8} onChange={(event) => setPurpose(event.target.value)} />
        <span className="count">{purpose.length}/5000</span>
      </label>
      {locked ? null : (
        <>
          <label>
            {t.location}
            <input value={location} maxLength={80} onChange={(event) => setLocation(event.target.value)} />
          </label>
          <div className="dp-row">
            <span className="dp-label" id="ef-deadline">{t.deadline}</span>
            <DatePicker labelledBy="ef-deadline" value={deadline} onChange={setDeadline} />
          </div>
        </>
      )}
      {travel ? (
        <>
          <label>
            {m.eventUrl}
            <input value={eventUrl} inputMode="url" onChange={(event) => setEventUrl(event.target.value)} />
          </label>
          <label>
            {m.evidenceUrl}
            <input value={evidenceUrl} inputMode="url" onChange={(event) => setEvidenceUrl(event.target.value)} />
          </label>
        </>
      ) : null}
      {/* The current cover is previewed here for every campaign type and only changes if it is replaced or removed. */}
      <ImageUploadField kind="cover" banner label={m.coverUrl} value={coverUrl} onChange={setCoverUrl} />
      <CampaignMediaFields value={media} onChange={setMedia} />
      {locked ? null : <SurfacePicker type={campaign.campaignType} value={surface} onChange={setSurface} spots={rows.map((row) => ({ name: row.name, priceUsdc: row.priceUsdc }))} layout={layout} onLayoutChange={setLayout} editable />}
      {locked ? null : (
        <>
          {travel ? (
            <>
              <label>
                {t.budget}
                <input value={budgetUsdc} inputMode="decimal" onChange={(event) => setBudgetUsdc(event.target.value)} />
              </label>
              <label>
                {t.releaseCondition}
                <textarea value={releaseCondition} onChange={(event) => setReleaseCondition(event.target.value)} />
                <span className="fine rc-help">{t.releaseHelp}</span>
              </label>
            </>
          ) : null}
          <fieldset className="edit-rows">
            <legend>{t.goal}</legend>
            {rows.map((row, index) => (
              <div className="card edit-row" key={index}>
                <label>
                  {travel ? t.spotType : t.milestoneName}
                  <input value={row.name} maxLength={80} onChange={(event) => patchRow(index, { name: event.target.value })} />
                </label>
                <label>
                  {t.amount}
                  <input value={row.priceUsdc} inputMode="decimal" onChange={(event) => patchRow(index, { priceUsdc: event.target.value })} />
                </label>
                {travel ? (
                  <>
                    <label>
                      {t.covers}
                      <input value={row.covers} onChange={(event) => patchRow(index, { covers: event.target.value })} />
                    </label>
                    <label>
                      {t.sponsorGets}
                      <input value={row.sponsorGets} onChange={(event) => patchRow(index, { sponsorGets: event.target.value })} />
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      {t.releaseCondition}
                      <input value={row.releaseCondition} maxLength={500} onChange={(event) => patchRow(index, { releaseCondition: event.target.value })} />
                      <span className="fine rc-help">{t.releaseHelp}</span>
                    </label>
                    <ProofTypePicker value={row.proofTypes} onChange={(next) => patchRow(index, { proofTypes: next })} />
                  </>
                )}
                <div className="ms-tools">
                  {rows.length < (travel ? 12 : 10) ? (
                    <button type="button" className="btn secondary sm" onClick={() => { setRows((current) => (travel ? duplicateSpotAt(current, index, 12) : duplicateAt(current, index))); setLayout(null); }}>
                      {t.duplicateSpot}
                    </button>
                  ) : null}
                  {rows.length > 1 ? (
                    <button type="button" className="btn secondary sm" onClick={() => { setRows((current) => current.filter((_, i) => i !== index)); setLayout(null); }}>
                      {travel ? t.removeSpot : t.removeMilestone}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
            {rows.length < (travel ? 12 : 10) ? (
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => { setRows((current) => [...current, { name: "", priceUsdc: "", covers: "", sponsorGets: "", releaseCondition: "", proofTypes: ["link"] }]); setLayout(null); }}
              >
                {travel ? t.addSpot : t.addMilestone}
              </button>
            ) : null}
          </fieldset>
        </>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="row">
        <a className="btn secondary" href="/account">{m.back}</a>
        <button type="submit" className="btn primary" disabled={busy}>{m.saveChanges}</button>
      </div>
    </form>
  );
}
