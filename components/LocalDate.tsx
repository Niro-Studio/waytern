"use client";

import { useEffect, useState } from "react";

/**
 * Readable date without a timezone suffix. The server and the first client render use UTC so
 * hydration matches; right after mount it switches to the visitor's own timezone.
 */
export function LocalDate({ iso, locale, time = false }: { iso: string; locale: string; time?: boolean }) {
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(true), []);
  const text = new Intl.DateTimeFormat(locale, time ? { dateStyle: "medium", timeStyle: "short", timeZone: local ? undefined : "UTC" } : { dateStyle: "long", timeZone: local ? undefined : "UTC" }).format(new Date(iso));
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
