import type { CampaignType } from "@/lib/categories";

export const SURFACES = ["laptop", "suitcase", "tshirt", "jacket", "banner", "lanyard"] as const;
export type SponsorSurface = (typeof SURFACES)[number];

const BY_TYPE: Record<CampaignType, SponsorSurface[]> = {
  individual: ["laptop", "suitcase", "tshirt", "jacket"],
  community: ["banner", "lanyard", "tshirt", "laptop", "suitcase"],
};

/** The things a campaign of this type can offer to carry its sponsors on. */
export function surfacesFor(type: CampaignType): SponsorSurface[] {
  return BY_TYPE[type];
}

export function isSurface(value: unknown): value is SponsorSurface {
  return typeof value === "string" && (SURFACES as readonly string[]).includes(value);
}

/** A small fixed tilt between -2 and 2 degrees, the same on every render for the same spot. */
export function tiltFor(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ((hash % 401) - 200) / 100;
}

/** Rows and columns for laying spots out as stickers. Same rule for the studio mockup and the tests. */
export function gridFor(count: number, surface?: SponsorSurface): { cols: number; rows: number } {
  if (count <= 0) return { cols: 0, rows: 0 };
  if (surface === "lanyard") return { cols: 1, rows: count };
  const cols = count <= 2 ? count : count <= 4 ? 2 : 3;
  return { cols, rows: Math.ceil(count / cols) };
}

export type Cell = { x: number; y: number; w: number; h: number };

const PAD = 0.05;
const GAP = 0.04;

/** Normalised (0 to 1) rectangle of spot `index` inside a patch. A short last row is centred. */
export function cellRect(index: number, count: number, surface?: SponsorSurface): Cell {
  const { cols, rows } = gridFor(count, surface);
  const w = (1 - 2 * PAD - (cols - 1) * GAP) / cols;
  const h = (1 - 2 * PAD - (rows - 1) * GAP) / rows;
  const row = Math.floor(index / cols);
  const inRow = row === rows - 1 ? count - row * cols : cols;
  const col = index % cols;
  const offset = ((cols - inRow) * (w + GAP)) / 2;
  return { x: PAD + offset + col * (w + GAP), y: PAD + row * (h + GAP), w, h };
}

/** Which spot sits under the normalised point (u, v), with v = 0 at the top. Null when between stickers. */
export function cellAt(u: number, v: number, count: number, surface?: SponsorSurface): number | null {
  for (let i = 0; i < count; i += 1) {
    const c = cellRect(i, count, surface);
    if (u >= c.x && u <= c.x + c.w && v >= c.y && v <= c.y + c.h) return i;
  }
  return null;
}

export type SurfacePhoto = { src: string; fallback: string; width: number; height: number };

/** Studio photos on a pure white background. Laptop is 4:3; the rest are 3:4. */
export const SURFACE_PHOTO: Record<SponsorSurface, SurfacePhoto> = {
  laptop: { src: "/surfaces/laptop.webp", fallback: "/surfaces/laptop.jpg", width: 1152, height: 864 },
  suitcase: { src: "/surfaces/suitcase.webp", fallback: "/surfaces/suitcase.jpg", width: 864, height: 1152 },
  tshirt: { src: "/surfaces/tshirt.webp", fallback: "/surfaces/tshirt.jpg", width: 864, height: 1152 },
  jacket: { src: "/surfaces/jacket.webp", fallback: "/surfaces/jacket.jpg", width: 864, height: 1152 },
  banner: { src: "/surfaces/banner.webp", fallback: "/surfaces/banner.jpg", width: 864, height: 1152 },
  lanyard: { src: "/surfaces/lanyard.webp", fallback: "/surfaces/lanyard.jpg", width: 864, height: 1152 },
};

/**
 * Printable sticker area as a percentage of the photo box.
 * Measured on the studio shots so slots sit on the lid, suitcase panel, chest, jacket front, banner canvas and badge.
 */
export const SAFE_AREA: Record<SponsorSurface, { x: number; y: number; w: number; h: number }> = {
  laptop: { x: 23.6, y: 24.6, w: 53.4, h: 49.2 },
  suitcase: { x: 28.2, y: 33.8, w: 43.6, h: 44.4 },
  tshirt: { x: 32.0, y: 29.5, w: 36.0, h: 28.0 },
  jacket: { x: 24.8, y: 30.8, w: 50.4, h: 41.6 },
  banner: { x: 28.6, y: 13.0, w: 43.6, h: 66.8 },
  lanyard: { x: 38.4, y: 66.2, w: 27.2, h: 22.6 },
};

export const MIN_SLOT = 0.16;
export const MAX_SLOT = 1;
export const SNAP = 0.018;

const round4 = (value: number) => Math.round(value * 10000) / 10000;

/** Keep a slot inside the unit square of the printable area, with a usable minimum size. */
export function clampSlot(slot: Cell, minW = MIN_SLOT, minH = MIN_SLOT): Cell {
  const w = Math.min(MAX_SLOT, Math.max(minW, slot.w));
  const h = Math.min(MAX_SLOT, Math.max(minH, slot.h));
  const x = Math.min(1 - w, Math.max(0, slot.x));
  const y = Math.min(1 - h, Math.max(0, slot.y));
  return { x: round4(x), y: round4(y), w: round4(w), h: round4(h) };
}

export function defaultLayout(count: number, surface?: SponsorSurface): Cell[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => cellRect(index, count, surface));
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Reads a stored layout. Null when it is missing, the wrong length, or a slot is not a finite rectangle. */
export function parseSurfaceLayout(value: unknown, count: number): Cell[] | null {
  if (!Array.isArray(value) || value.length !== count || count <= 0) return null;
  const slots: Cell[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (![row.x, row.y, row.w, row.h].every(isFiniteNumber)) return null;
    const slot = { x: row.x as number, y: row.y as number, w: row.w as number, h: row.h as number };
    if (slot.w <= 0 || slot.h <= 0) return null;
    if (slot.x < -0.001 || slot.y < -0.001 || slot.x + slot.w > 1.001 || slot.y + slot.h > 1.001) return null;
    slots.push(clampSlot(slot));
  }
  return slots;
}

/** Custom layout when it matches the spot count; otherwise the automatic grid. */
export function resolveLayout(value: unknown, count: number, surface?: SponsorSurface): Cell[] {
  return parseSurfaceLayout(value, count) ?? defaultLayout(count, surface);
}

export type SnapGuide = { axis: "x" | "y"; at: number };

/** Soft snap to the printable-area centre and to neighbouring slot edges. */
export function snapSlot(slot: Cell, others: Cell[], threshold = SNAP): { slot: Cell; guides: SnapGuide[] } {
  const next = { ...slot };
  const guides: SnapGuide[] = [];
  const xTargets = [0, 0.5, 1, ...others.flatMap((other) => [other.x, other.x + other.w / 2, other.x + other.w])];
  const yTargets = [0, 0.5, 1, ...others.flatMap((other) => [other.y, other.y + other.h / 2, other.y + other.h])];
  const edgesX = [
    { key: "left" as const, value: next.x },
    { key: "mid" as const, value: next.x + next.w / 2 },
    { key: "right" as const, value: next.x + next.w },
  ];
  const edgesY = [
    { key: "top" as const, value: next.y },
    { key: "mid" as const, value: next.y + next.h / 2 },
    { key: "bottom" as const, value: next.y + next.h },
  ];

  let bestX: { delta: number; at: number; key: "left" | "mid" | "right" } | null = null;
  for (const edge of edgesX) {
    for (const at of xTargets) {
      const delta = at - edge.value;
      if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) bestX = { delta, at, key: edge.key };
    }
  }
  if (bestX) {
    if (bestX.key === "left") next.x += bestX.delta;
    else if (bestX.key === "right") next.x += bestX.delta;
    else next.x += bestX.delta;
    guides.push({ axis: "x", at: bestX.at });
  }

  let bestY: { delta: number; at: number; key: "top" | "mid" | "bottom" } | null = null;
  for (const edge of edgesY) {
    for (const at of yTargets) {
      const delta = at - edge.value;
      if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) bestY = { delta, at, key: edge.key };
    }
  }
  if (bestY) {
    next.y += bestY.delta;
    guides.push({ axis: "y", at: bestY.at });
  }

  return { slot: clampSlot(next), guides };
}

export function nudgeSlot(slot: Cell, dx: number, dy: number): Cell {
  return clampSlot({ ...slot, x: slot.x + dx, y: slot.y + dy });
}

export function resizeSlot(slot: Cell, dw: number, dh: number): Cell {
  return clampSlot({ ...slot, w: slot.w + dw, h: slot.h + dh });
}
