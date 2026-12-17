"use client";

import { useI18n } from "@/components/I18n";
import { useToast } from "@/components/Toast";

export function ShareLinks({ url, text }: { url: string; text: string }) {
  const { t } = useI18n();
  const toast = useToast();
  return (
    <div className="share">
      <button
        type="button"
        className="btn secondary sm"
        onClick={() => {
          navigator.clipboard.writeText(url).then(
            () => toast.push("success", t.toast.copied),
            () => toast.push("error", t.toast.copyFailed),
          );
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
