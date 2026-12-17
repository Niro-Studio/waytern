"use client";

import { createContext, useContext, useMemo } from "react";
import type { AppDict } from "@/lib/i18n-app";
import { LOCALE, type Dict, type Lang } from "@/lib/i18n";
import { localizeError } from "@/lib/i18n-errors";

type Value = { lang: Lang; t: AppDict; common: Dict["common"] };
const Ctx = createContext<Value | null>(null);

export function I18nProvider({ lang, app, common, children }: { lang: Lang; app: AppDict; common: Dict["common"]; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: app, common }), [lang, app, common]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const value = useContext(Ctx);
  if (!value) throw new Error("I18nProvider is missing.");
  return { ...value, locale: LOCALE[value.lang], err: (message: string) => localizeError(message, value.lang) };
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}
