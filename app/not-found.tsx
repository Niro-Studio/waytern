import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "This trip doesn't exist.",
  description: "The link may be wrong or the campaign was removed.",
};

export default function NotFound() {
  return (
    <main className="not-found">
      <img src="/isotipo-v3.svg" alt="" width={64} height={53} />
      <p className="eyebrow">404 · Off route</p>
      <h1>This trip doesn&apos;t exist.</h1>
      <p className="small muted">The link may be wrong or the campaign was removed.</p>
      <div className="row">
        <a className="btn primary" href="/#campaigns">Browse campaigns</a>
        <a className="btn secondary" href="/">Go home</a>
      </div>
    </main>
  );
}
