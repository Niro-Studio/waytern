"use client";

import { useI18n } from "@/components/I18n";

export function ShareLinks({ url, text }: { url: string; text: string }) {
  const { t } = useI18n();
  return (
    <div className="share">
      <button
        type="button"
        className="btn secondary sm"
        onClick={() => {
          void navigator.clipboard.writeText(url);
        }}
      >
        {t.campaign.copyLink}
      </button>
      <a
        className="btn secondary sm"
        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
      >
        {t.campaign.shareX}
      </a>
    </div>
  );
}
