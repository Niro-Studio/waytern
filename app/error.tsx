"use client";

export default function ErrorPage({ error }: { error: Error }) {
  return (
    <main className="card">
      <h2>Something went wrong.</h2>
      <p>{error.message}</p>
      <a className="button" href="/">Back to Waytern</a>
    </main>
  );
}
