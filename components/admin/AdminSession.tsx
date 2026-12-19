"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Labels = {
  title: string;
  lead: string;
  secretLabel: string;
  signIn: string;
  signingIn: string;
  wrongSecret: string;
  tooMany: string;
  genericError: string;
};

/** Staff sign in. The secret goes in the POST body to the route handler and is never put in a URL. */
export function AdminSignIn({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!secret || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/disputes/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret }),
        credentials: "same-origin",
      });
      if (response.ok) {
        setSecret("");
        router.refresh();
        return;
      }
      setError(response.status === 401 ? labels.wrongSecret : response.status === 429 ? labels.tooMany : labels.genericError);
    } catch {
      setError(labels.genericError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card adm-signin" onSubmit={submit}>
      <h2>{labels.title}</h2>
      <p className="small muted">{labels.lead}</p>
      <label className="cl-field">
        <span>{labels.secretLabel}</span>
        <input
          type="password"
          name="secret"
          autoComplete="current-password"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          required
        />
      </label>
      {error ? (
        <p className="adm-error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="btn primary" type="submit" disabled={busy || !secret}>
        {busy ? labels.signingIn : labels.signIn}
      </button>
    </form>
  );
}

export function AdminSignOut({ label, busyLabel }: { label: string; busyLabel: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/admin/disputes/session", { method: "DELETE", credentials: "same-origin" });
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <button className="btn secondary sm" type="button" onClick={signOut} disabled={busy}>
      {busy ? busyLabel : label}
    </button>
  );
}
