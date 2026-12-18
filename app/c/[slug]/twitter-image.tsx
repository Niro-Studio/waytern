import { renderCampaignCard } from "./opengraph-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Waytern campaign";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function TwitterImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return renderCampaignCard(slug);
}
