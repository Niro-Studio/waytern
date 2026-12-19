"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/components/I18n";
import { liveUrl, xIntentUrl } from "@/components/ShareButton";
import { useToast } from "@/components/Toast";

export function ShareLinks({ url, text }: { url: string; text: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const [link, setLink] = useState(url);
  useEffect(() => setLink(liveUrl(url)), [url]);
  return (
    <div className="share">
      <button
        type="button"
        className="btn secondary sm"
        onClick={() => {
          navigator.clipboard.writeText(liveUrl(url)).then(
            () => toast.push("success", t.toast.copied),
            () => toast.push("error", t.toast.copyFailed),
          );
        }}
      >
        {t.campaign.copyLink}
      </button>
      <a
        className="btn secondary sm"
        href={xIntentUrl(link, text)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t.campaign.shareX}
      </a>
    </div>
  );
}
