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

/** Rows and columns for laying spots out as stickers. Same rule for the 3D texture and the tests. */
export function gridFor(count: number): { cols: number; rows: number } {
  if (count <= 0) return { cols: 0, rows: 0 };
  const cols = count <= 2 ? count : count <= 4 ? 2 : 3;
  return { cols, rows: Math.ceil(count / cols) };
}

export type Cell = { x: number; y: number; w: number; h: number };

const PAD = 0.05;
const GAP = 0.04;

/** Normalised (0 to 1) rectangle of spot `index` inside a patch. A short last row is centred. */
export function cellRect(index: number, count: number): Cell {
  const { cols, rows } = gridFor(count);
  const w = (1 - 2 * PAD - (cols - 1) * GAP) / cols;
  const h = (1 - 2 * PAD - (rows - 1) * GAP) / rows;
  const row = Math.floor(index / cols);
  const inRow = row === rows - 1 ? count - row * cols : cols;
  const col = index % cols;
  const offset = ((cols - inRow) * (w + GAP)) / 2;
  return { x: PAD + offset + col * (w + GAP), y: PAD + row * (h + GAP), w, h };
}

/** Which spot sits under the normalised point (u, v), with v = 0 at the top. Null when between stickers. */
export function cellAt(u: number, v: number, count: number): number | null {
  for (let i = 0; i < count; i += 1) {
    const c = cellRect(i, count);
    if (u >= c.x && u <= c.x + c.w && v >= c.y && v <= c.y + c.h) return i;
  }
  return null;
}
