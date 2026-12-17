import { isCampaignType, isCategory, typeOfCategory, type CampaignType, type Category } from "@/lib/categories";
import type { LandingCampaign } from "@/lib/landing-examples";

export type SortKey = "closing" | "funded" | "newest";
export const PAGE_SIZE = 12;

export type ListQuery = {
  type: CampaignType | null;
  category: Category | null;
  q: string;
  sort: SortKey;
  limit: number;
};

type Raw = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** Reads the URL query. Anything unknown falls back to a safe default. */
export function parseListQuery(raw: Raw): ListQuery {
  const typeRaw = one(raw.type);
  const categoryRaw = one(raw.category);
  const category = isCategory(categoryRaw) ? categoryRaw : null;
  const type = isCampaignType(typeRaw) ? typeRaw : null;
  const sortRaw = one(raw.sort);
  const limit = Number.parseInt(one(raw.limit), 10);
  return {
    type: category && type && typeOfCategory(category) !== type ? type : type,
    category: category && type && typeOfCategory(category) !== type ? null : category,
    q: one(raw.q).trim().slice(0, 80),
    sort: sortRaw === "funded" || sortRaw === "newest" ? sortRaw : "closing",
    limit: Number.isFinite(limit) && limit >= PAGE_SIZE ? Math.min(limit, 240) : PAGE_SIZE,
  };
}

export function listToSearch(query: Partial<ListQuery>): string {
  const params = new URLSearchParams();
  if (query.type) params.set("type", query.type);
  if (query.category) params.set("category", query.category);
  if (query.q) params.set("q", query.q);
  if (query.sort && query.sort !== "closing") params.set("sort", query.sort);
  if (query.limit && query.limit > PAGE_SIZE) params.set("limit", String(query.limit));
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function queryCampaigns(cards: LandingCampaign[], query: ListQuery, now = Date.now()) {
  const needle = query.q.toLowerCase();
  const filtered = cards.filter(
    (card) =>
      (!query.type || card.kind === query.type) &&
      (!query.category || card.category === query.category) &&
      (!needle || card.title.toLowerCase().includes(needle)),
  );
  const ratio = (card: LandingCampaign) => (card.total > 0 ? card.raised / card.total : 0);
  const time = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.POSITIVE_INFINITY);
  const sorted = [...filtered].sort((a, b) => {
    if (query.sort === "funded") return ratio(b) - ratio(a) || b.raised - a.raised;
    if (query.sort === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    // Closing soon: open campaigns by nearest deadline first, no deadline and past ones last.
    const aOpen = time(a.deadline) >= now;
    const bOpen = time(b.deadline) >= now;
    if (aOpen !== bOpen) return aOpen ? -1 : 1;
    return time(a.deadline) - time(b.deadline);
  });
  return { items: sorted.slice(0, query.limit), total: sorted.length, hasMore: sorted.length > query.limit };
}
