import { campaignCoverSrc } from "@/lib/campaign-banner";

/** Full campaign banner. Hidden when there is no safe cover, so the gradient header stays the fallback. */
export function CampaignBanner({ src, alt }: { src: string | null | undefined; alt: string }) {
  const cover = campaignCoverSrc(src);
  if (!cover) return null;
  return (
    <figure className="cp-banner">
      <img src={cover} alt={alt} />
    </figure>
  );
}
