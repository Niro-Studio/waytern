import { STATUS_LABEL } from "@/lib/format";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const text = parts.map((part) => part[0] ?? "").join("").toUpperCase();
  return text || "•";
}

export function routeParts(location: string): { from: string; to: string | null } {
  const parts = location
    .split(/\s*(?:→|->|✈)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const place = (value: string) => value.split(",")[0].trim().slice(0, 16).toUpperCase();
  if (parts.length >= 2) return { from: place(parts[0]), to: place(parts[1]) };
  return { from: place(location || "TRIP"), to: null };
}

export function deadlineMonth(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(iso))
    .toUpperCase();
}

export function closesOn(iso: string, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

export function spotTone(status: string): "available" | "reserved" | "funded" | "released" | "muted" {
  if (status === "available") return "available";
  if (status === "pending") return "reserved";
  if (status === "funded" || status === "approved") return "funded";
  if (status === "disbursed") return "released";
  return "muted";
}

export function spotLabel(status: string): string {
  if (status === "pending") return "Reserved";
  if (status === "disbursed") return "Released";
  return STATUS_LABEL[status] ?? status;
}

export function relativeTime(iso: string, now = Date.now()): string {
  const delta = Math.max(0, now - new Date(iso).getTime());
  const minutes = Math.round(delta / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export const SPONSORING_PREVIEW_NOTE =
  "Sponsoring isn't open on this preview yet. The testnet escrow isn't connected.";

export const RECOGNITION_NOTE =
  "The escrow releases on proof of the trip (booking, ticket or event acceptance); the recognition is delivered by the builder. Presence, not performance: no impressions or clicks are promised.";

export function purposeParagraphs(purpose: string): string[] {
  const chunks = purpose
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return (chunks.length > 0 ? chunks : [purpose]).slice(0, 3);
}
