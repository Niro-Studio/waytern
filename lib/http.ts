import { AppError } from "@/lib/errors";

export function assertHttpUrl(value: string, label: string): string {
  const trimmed = value.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new AppError("INVALID_URL", `${label} must be an http(s) URL.`, 400);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new AppError("INVALID_URL", `${label} must start with http:// or https://.`, 400);
  }
  return trimmed;
}
