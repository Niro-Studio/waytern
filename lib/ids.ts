import { randomBytes } from "node:crypto";

export function campaignSlug(eventName: string): string {
  const base = eventName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "campaign"}-${randomBytes(3).toString("hex")}`;
}

export function engagementId(): string {
  return `wt-${randomBytes(8).toString("hex")}`;
}
