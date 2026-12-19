import { isDisplayableImage } from "@/lib/image-url";
import { cellRect, tiltFor, type SponsorSurface } from "@/lib/sponsor-surface";

export type PatchSpot = {
  id: string;
  name: string;
  priceUsdc: string;
  status: string;
  sponsor: { name: string | null; logoUrl: string | null; address: string } | null;
};
export type PatchPreview = { spotId: string; name: string; logoUrl: string } | null;
export type PatchLabels = { reserved: string; preview: string };

const FUNDED = ["funded", "approved", "disbursed"];
const NAVY = "#0A1047";
const BLUE = "#303880";
const ORANGE = "#FD7118";
const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Surfaces that need a solid background behind the stickers (fabric, card). The others are decals on a model. */
const BACKGROUND: Partial<Record<SponsorSurface, string>> = { banner: "#FBF8F4", lanyard: "#F4F5F9" };

export type LogoCache = Map<string, { img: HTMLImageElement; ok: boolean; done: boolean }>;

/**
 * Loads a logo (an https link or an uploaded data image, never an SVG) with CORS.
 * If that fails the sticker falls back to the name, so the canvas is never tainted.
 */
export function loadLogo(cache: LogoCache, url: string, onDone: () => void) {
  if (!isDisplayableImage(url) || cache.has(url)) return;
  const img = new Image();
  const entry = { img, ok: false, done: false };
  cache.set(url, entry);
  img.crossOrigin = "anonymous";
  img.onload = () => {
    entry.ok = true;
    entry.done = true;
    onDone();
  };
  img.onerror = () => {
    entry.done = true;
    onDone();
  };
  img.src = url;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = 700) {
  let px = size;
  ctx.font = `${weight} ${px}px ${FONT}`;
  while (ctx.measureText(text).width > maxWidth && px > 12) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${FONT}`;
  }
  return px;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

/** Draws one sticker: white calcomania border, soft shadow, logo or name. */
function drawSticker(
  ctx: CanvasRenderingContext2D,
  c: { x: number; y: number; w: number; h: number },
  opts: { name: string; logo: { img: HTMLImageElement; ok: boolean } | null; tilt: number; tag?: string; lift?: boolean },
) {
  ctx.save();
  ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
  ctx.rotate((opts.tilt * Math.PI) / 180);
  const w = c.w * 0.96;
  const h = c.h * 0.96;
  ctx.shadowColor = "rgba(10,16,71,.35)";
  ctx.shadowBlur = opts.lift ? 34 : 22;
  ctx.shadowOffsetY = opts.lift ? 14 : 8;
  ctx.fillStyle = "#fff";
  roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.12);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(10,16,71,.10)";
  ctx.lineWidth = 2;
  ctx.stroke();
  const inset = Math.min(w, h) * 0.12;
  if (opts.logo?.ok) {
    const { img } = opts.logo;
    // The logo sits above the sponsor name. Without a name it takes the whole sticker.
    const caption = opts.name.trim();
    const bandH = caption ? h * 0.24 : 0;
    const areaW = w - inset * 2;
    const areaH = h - inset * 2 - bandH;
    const scale = Math.min(areaW / img.naturalWidth, areaH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const top = -h / 2 + inset;
    ctx.drawImage(img, -dw / 2, top + (areaH - dh) / 2, dw, dh);
    if (caption) {
      ctx.fillStyle = NAVY;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      fitText(ctx, caption, areaW, bandH * 0.62);
      ctx.fillText(caption, 0, h / 2 - inset - bandH / 2);
    }
  } else {
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const size = fitText(ctx, opts.name, w - inset * 2, Math.min(w, h) * 0.2);
    const lines = wrapLines(ctx, opts.name, w - inset * 2, 3);
    const lh = size * 1.15;
    lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lh));
  }
  if (opts.tag) {
    ctx.font = `800 ${Math.max(18, h * 0.09)}px ${FONT}`;
    const tw = ctx.measureText(opts.tag.toUpperCase()).width + 26;
    const th = Math.max(30, h * 0.12);
    ctx.fillStyle = ORANGE;
    roundRect(ctx, w / 2 - tw - 10, -h / 2 + 10, tw, th, th / 2);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.tag.toUpperCase(), w / 2 - tw / 2 - 10, -h / 2 + 10 + th / 2 + 1);
  }
  ctx.restore();
}

/** Paints every spot of a campaign on the patch canvas. Called again whenever anything changes. */
export function drawPatch(
  canvas: HTMLCanvasElement,
  input: {
    surface: SponsorSurface;
    spots: PatchSpot[];
    selectedId: string | null;
    hoverId: string | null;
    preview: PatchPreview;
    labels: PatchLabels;
    logos: LogoCache;
    onLogo: () => void;
  },
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bg = BACKGROUND[input.surface];
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }
  const count = input.spots.length;
  input.spots.forEach((spot, index) => {
    const n = cellRect(index, count);
    const c = { x: n.x * W, y: n.y * H, w: n.w * W, h: n.h * H };
    const funded = FUNDED.includes(spot.status);
    const isPreview = !funded && spot.status === "available" && input.preview?.spotId === spot.id && Boolean(input.preview.name || input.preview.logoUrl);

    if (funded || isPreview) {
      const name = isPreview ? input.preview!.name : spot.sponsor?.name?.trim() || (spot.sponsor ? `${spot.sponsor.address.slice(0, 4)}…${spot.sponsor.address.slice(-4)}` : spot.name);
      const url = isPreview ? input.preview!.logoUrl : spot.sponsor?.logoUrl ?? "";
      if (url) loadLogo(input.logos, url, input.onLogo);
      const entry = url ? input.logos.get(url) : undefined;
      drawSticker(ctx, c, {
        name: name || spot.name,
        logo: entry?.ok ? entry : null,
        tilt: tiltFor(spot.id),
        tag: isPreview ? input.labels.preview : undefined,
        lift: input.hoverId === spot.id,
      });
      return;
    }

    const pending = spot.status === "pending";
    const active = input.selectedId === spot.id || input.hoverId === spot.id;
    ctx.save();
    ctx.fillStyle = pending ? "rgba(253,113,24,.10)" : active ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.7)";
    roundRect(ctx, c.x, c.y, c.w, c.h, Math.min(c.w, c.h) * 0.12);
    ctx.fill();
    ctx.setLineDash([Math.min(c.w, c.h) * 0.07, Math.min(c.w, c.h) * 0.05]);
    ctx.lineWidth = active ? 7 : 5;
    ctx.strokeStyle = pending ? ORANGE : active ? NAVY : BLUE;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const inner = c.w * 0.8;
    const size = fitText(ctx, spot.name, inner, Math.min(c.w, c.h) * 0.2);
    ctx.fillText(spot.name, c.x + c.w / 2, c.y + c.h / 2 - size * 0.55);
    ctx.fillStyle = pending ? "#8a3208" : BLUE;
    ctx.font = `700 ${size * 0.9}px ${FONT}`;
    ctx.fillText(pending ? input.labels.reserved : `$${spot.priceUsdc.replace(/\.00$/, "")}`, c.x + c.w / 2, c.y + c.h / 2 + size * 0.7);
    ctx.restore();
  });
}
