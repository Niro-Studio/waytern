"use client";

export function ShareLinks({ url, text }: { url: string; text: string }) {
  return (
    <div className="share">
      <button
        type="button"
        className="btn secondary sm"
        onClick={() => {
          void navigator.clipboard.writeText(url);
        }}
      >
        Copy link
      </button>
      <a
        className="btn secondary sm"
        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
      >
        Share on X
      </a>
    </div>
  );
}
