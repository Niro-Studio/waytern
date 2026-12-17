export const STATUS_LABEL: Record<string, string> = {
  available: "Available",
  pending: "Pending",
  funded: "Funded",
  approved: "Approved",
  disbursed: "Disbursed",
  failed: "Failed",
  expired: "Expired",
  cancelled: "Cancelled",
};

export function formatUtc(value: Date | string, locale = "en-GB"): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date)} UTC`;
}
