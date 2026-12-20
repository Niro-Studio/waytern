"use client";

import { useEffect, useState } from "react";
import { CampaignBannerButton } from "@/components/CampaignBannerButton";
import { fill, useI18n } from "@/components/I18n";
import { useToast } from "@/components/Toast";

export function xIntentUrl(url: string, text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}

/**
 * The link to share. The page URL comes from the server (APP_URL); in the browser the current origin wins, so a link
 * shared from a Vercel preview opens that same preview.
 */
export function liveUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : parsed.origin;
    return `${origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/** Header share control: copies the link and shows the toast, with a second link that opens a prefilled X post. */
export function ShareButton({
  url,
  title,
  banner,
}: {
  url: string;
  title: string;
  banner?: { src: string; alt: string } | null;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const text = fill(t.campaign.shareText, { title });
  const [link, setLink] = useState(url);
  useEffect(() => setLink(liveUrl(url)), [url]);
  return (
    <div className="cp-share" role="group" aria-label={t.campaign.shareAria}>
      {banner ? <CampaignBannerButton src={banner.src} alt={banner.alt} /> : null}
      <button
        type="button"
        className="cp-share-btn"
        onClick={() => {
          navigator.clipboard.writeText(liveUrl(url)).then(
            () => toast.push("success", t.toast.copied),
            () => toast.push("error", t.toast.copyFailed),
          );
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6.5 9.5l3-3" />
          <path d="M9 4.2l.9-.9a2.4 2.4 0 013.4 3.4l-.9.9" />
          <path d="M7 11.8l-.9.9a2.4 2.4 0 01-3.4-3.4l.9-.9" />
        </svg>
        {t.campaign.share}
      </button>
      <a className="cp-share-x" href={xIntentUrl(link, text)} target="_blank" rel="noopener noreferrer">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M12.2 1.5h2.2L9.6 7l5.6 7.5h-4.4L7.4 10l-4 4.5H1.2l5.1-5.9L.9 1.5h4.5l3.1 4.1 3.7-4.1zm-.8 11.7h1.2L4.7 2.7H3.4l8 10.5z" />
        </svg>
        {t.campaign.postOnX}
      </a>
    </div>
  );
}
