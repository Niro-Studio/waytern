"use client";

import { useState } from "react";
import { useI18n } from "@/components/I18n";
import { useSession } from "@/components/Session";
import { useToast } from "@/components/Toast";
import { PROFILE_ROLES, type ProfileRole } from "@/lib/profile-roles";

/** Profile editor. `compact` is the short onboarding version: role and name only. */
export function ProfileForm({ compact = false, onDone, onSkip }: { compact?: boolean; onDone?: () => void; onSkip?: () => void }) {
  const { t, err } = useI18n();
  const p = t.profile;
  const toast = useToast();
  const { profile, setProfile } = useSession();
  const [role, setRole] = useState<ProfileRole>((profile?.role as ProfileRole) ?? "individual");
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? "");
  const [websiteUrl, setWebsiteUrl] = useState(profile?.websiteUrl ?? "");
  const [xHandle, setXHandle] = useState(profile?.xHandle ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/profiles/me", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(compact ? { role, displayName } : { role, displayName, bio, avatarUrl, websiteUrl, xHandle }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "The request failed.");
      setProfile(payload.profile);
      toast.push("success", p.saved);
      onDone?.();
    } catch (caught) {
      setError(err(caught instanceof Error ? caught.message : "The request failed."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="pf-form" onSubmit={submit} noValidate>
      <fieldset className="pf-roles">
        <legend>{p.role}</legend>
        {PROFILE_ROLES.map((item) => (
          <label key={item} className={`pf-role${role === item ? " on" : ""}`}>
            <input type="radio" name="role" value={item} checked={role === item} onChange={() => setRole(item)} />
            <b>{p.roles[item]}</b>
            <span className="small muted">{p.roleHint[item]}</span>
          </label>
        ))}
      </fieldset>
      <label>
        {p.name}
        <input value={displayName} maxLength={60} onChange={(event) => setDisplayName(event.target.value)} autoComplete="nickname" />
      </label>
      {compact ? null : (
        <>
          <label>
            {p.bio}
            <textarea value={bio} maxLength={280} onChange={(event) => setBio(event.target.value)} />
          </label>
          <label>
            {p.avatar}
            <input value={avatarUrl} inputMode="url" placeholder="https://" onChange={(event) => setAvatarUrl(event.target.value)} />
          </label>
          <label>
            {p.website}
            <input value={websiteUrl} inputMode="url" placeholder="https://" onChange={(event) => setWebsiteUrl(event.target.value)} />
          </label>
          <label>
            {p.xHandle}
            <input value={xHandle} maxLength={15} onChange={(event) => setXHandle(event.target.value.replace(/^@/, ""))} />
          </label>
        </>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="dm-actions">
        {onSkip ? <button type="button" className="btn secondary" onClick={onSkip}>{p.skip}</button> : null}
        <button type="submit" className="btn primary" disabled={saving}>{p.save}</button>
      </div>
    </form>
  );
}
