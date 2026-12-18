import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getDb } from "@/lib/db/client";
import { liveProbe } from "@/lib/domain/live";
import { loadCampaign } from "@/lib/domain/queries";
import { DICT } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { formatUsdc } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Waytern campaign";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PENN = "#0A1047";
const LINEN = "#F6E9E0";
const PUMPKIN = "#FD7118";

async function logoDataUrl(): Promise<string | null> {
  try {
    const svg = await readFile(path.join(process.cwd(), "public", "isotipo-v3.svg"));
    return `data:image/svg+xml;base64,${svg.toString("base64")}`;
  } catch {
    return null;
  }
}

/** The branded 1200x630 card shared by the Open Graph and X (twitter) images of a campaign. */
export async function renderCampaignCard(slug: string) {
  let lang: "en" | "es" = "en";
  try {
    lang = await getLang();
  } catch {
    lang = "en";
  }
  const dict = DICT[lang];
  const campaign = await loadCampaign(getDb(), slug, liveProbe()).catch(() => null);
  const logo = await logoDataUrl();

  const title = campaign?.title ?? "Waytern";
  const category = campaign ? dict.common.categories[campaign.category] : "";
  const kind = campaign ? dict.common.types[campaign.campaignType] : "";
  const goal = campaign ? formatUsdc(campaign.totalUsdc) : "";
  const percent = campaign ? Math.max(0, Math.min(100, Math.round(campaign.progress.percent))) : 0;
  const available = campaign?.progress.available ?? 0;
  const labels = lang === "es" ? { goal: "Meta", funded: "Financiado", spots: "Espacios disponibles" } : { goal: "Goal", funded: "Funded", spots: "Spots available" };
  const fontSize = title.length > 70 ? 52 : title.length > 40 ? 62 : 74;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: PENN, color: LINEN, padding: 64, position: "relative" }}>
        <div style={{ position: "absolute", right: -160, top: -160, width: 560, height: 560, borderRadius: 560, background: PUMPKIN, opacity: 0.22, display: "flex" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {logo ? <img src={logo} width={82} height={68} alt="" /> : null}
            <div style={{ display: "flex", fontSize: 48, fontWeight: 700, letterSpacing: -1 }}>waytern</div>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            {category ? <div style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: PUMPKIN, color: PENN, fontSize: 26, fontWeight: 700 }}>{category}</div> : null}
            {kind ? <div style={{ display: "flex", padding: "10px 22px", borderRadius: 999, border: `2px solid ${LINEN}`, fontSize: 26 }}>{kind}</div> : null}
          </div>
        </div>
        <div style={{ display: "flex", fontSize, lineHeight: 1.05, fontWeight: 700, letterSpacing: -2, maxWidth: 1000 }}>{title}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", width: "100%", height: 16, borderRadius: 16, background: "rgba(246,233,224,0.22)" }}>
            <div style={{ display: "flex", width: `${percent}%`, height: 16, borderRadius: 16, background: PUMPKIN }} />
          </div>
          <div style={{ display: "flex", gap: 56, alignItems: "flex-end" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 24, opacity: 0.75 }}>{labels.goal}</div>
              <div style={{ display: "flex", fontSize: 48, fontWeight: 700 }}>{`$${goal} USDC`}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 24, opacity: 0.75 }}>{labels.funded}</div>
              <div style={{ display: "flex", fontSize: 48, fontWeight: 700 }}>{`${percent}%`}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 24, opacity: 0.75 }}>{labels.spots}</div>
              <div style={{ display: "flex", fontSize: 48, fontWeight: 700 }}>{String(available)}</div>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return renderCampaignCard(slug);
}
